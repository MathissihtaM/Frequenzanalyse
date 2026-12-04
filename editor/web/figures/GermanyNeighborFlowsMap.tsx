"use client";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { geoCentroid, geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Polygon } from "geojson";

import { formatDecimal } from "@/lib/i18n/format";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { isPhysicalFlowNeighbor } from "@/lib/physical-flows-aggregate";
import regions from "./data/de_neighbors_110m.json";
import {
  type GermanyNeighborFlow,
  type GermanyNeighborFlowsMapProps,
  type NeighborIso3,
} from "./types";
import {
  ARROW_HEAD_SW,
  flowArrowHoverStroke,
  flowArrowVisualWidth,
  flowSumBarStroke,
  unifiedArrowPathD,
  lerp2,
  normPathD,
  orderedSharedBorderVertices,
  polylineMidOnBorderPx,
  sharedBorderMidpointLonLat,
  shouldShowFlowArrowMw,
  shouldShowCenterBarMw,
  centerSumBarHitPathD,
  strokeForValue,
  SVG_RND,
  SVG_RND_STROKE,
  svgRound,
  visibleIntersectionsCentroidInClip,
} from "./border-flow-geometry";

const NEIGHBOR_LABEL_KEYS: Record<NeighborIso3, TranslationKey> = {
  DNK: "map.neighborName_DNK",
  POL: "map.neighborName_POL",
  CZE: "map.neighborName_CZE",
  AUT: "map.neighborName_AUT",
  CHE: "map.neighborName_CHE",
  FRA: "map.neighborName_FRA",
  LUX: "map.neighborName_LUX",
  BEL: "map.neighborName_BEL",
  NLD: "map.neighborName_NLD",
};

const fc = regions as FeatureCollection;

const MAP_W = 800;
/** Quadratische Zeichenfläche (`viewBox`). */
const MAP_H = MAP_W;
/** Kleinerer Rand = mehr `innerW` für `fitWidth` → stärkere Skalierung innerhalb der Box. */
const MARGIN = 8;

/**
 * Sichtbares Kartenraster (viewBox) — gleiche Grenzen wie `clipPath` im SVG (ohne
 * doppelte Einrückung, nur `MARGIN`).
 */
const MAP_CLIP = {
  left: MARGIN,
  top: MARGIN,
  right: MAP_W - MARGIN,
  bottom: MAP_H - MARGIN,
} as const;

const FALLBACK_VIEW: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [6.0, 47.3],
      [15.05, 47.3],
      [15.05, 55.05],
      [6.0, 55.05],
      [6.0, 47.3],
    ],
  ],
};

/** Halbe Pfeillänge in SVG-Pixeln — für alle Nachbarn gleich (`viewBox`-Koordinaten). */
const SEGMENT_HALF_PX = 30;

function centroidLonLat(feature: Feature): [number, number] {
  const c = geoCentroid(feature);
  return [c[0], c[1]];
}

/** Pixel zwischen Clip-Rand (`MARGIN`) und den Ländern. */
const INNER_PAD_PX = 5;
const FRAME_PAD_PX = MARGIN + INNER_PAD_PX;
const innerW = MAP_W - 2 * FRAME_PAD_PX;

/**
 * Nach `fitWidth`: zusätzlicher Zoom um den DE-Schwerpunkt — höher = stärkere Vergrößerung
 * innerhalb derselben `viewBox` (Randteile eher vom `clipPath` weggeschnitten).
 */
const MAP_ZOOM = 1.72;

function zoomMercatorAroundPixel(
  proj: ReturnType<typeof geoMercator>,
  factor: number,
  cx: number,
  cy: number,
): void {
  const lonLat = proj.invert?.([cx, cy]);
  if (
    !lonLat ||
    !Number.isFinite(lonLat[0]) ||
    !Number.isFinite(lonLat[1])
  ) {
    return;
  }
  proj.scale(proj.scale() * factor);
  const pxy = proj(lonLat as [number, number]);
  if (!pxy) return;
  const [px, py] = pxy;
  const t = proj.translate();
  proj.translate([t[0] + cx - px, t[1] + cy - py]);
}

const germanyFeature = fc.features.find(
  (f) => (f.properties as { iso3: string }).iso3 === "DEU",
) as Feature | undefined;

const projectionObj = geoMercator();
const fitTarget: FeatureCollection | Polygon =
  fc.features.length > 0 ? fc : FALLBACK_VIEW;
projectionObj.fitWidth(innerW, fitTarget);
const t0 = projectionObj.translate();
projectionObj.translate([t0[0] + FRAME_PAD_PX, t0[1] + FRAME_PAD_PX]);

const pathBeforeZoom = geoPath(projectionObj);
const boundsPreZoom = pathBeforeZoom.bounds(fitTarget);
let zoomCx = FRAME_PAD_PX + innerW / 2;
let zoomCy = (boundsPreZoom[0][1] + boundsPreZoom[1][1]) / 2;
if (germanyFeature != null) {
  const [dlon, dlat] = centroidLonLat(germanyFeature);
  const dePx = projectionObj([dlon, dlat]);
  if (dePx) {
    zoomCx = dePx[0];
    zoomCy = dePx[1];
  }
}
zoomMercatorAroundPixel(projectionObj, MAP_ZOOM, zoomCx, zoomCy);

const projection = projectionObj;
const pathGen = geoPath(projection);

if (germanyFeature != null) {
  const [dlon, dlat] = centroidLonLat(germanyFeature);
  const deAfter = projectionObj([dlon, dlat]);
  if (deAfter) {
    const t1 = projectionObj.translate();
    projectionObj.translate([
      t1[0] + MAP_W / 2 - deAfter[0],
      t1[1] + MAP_H / 2 - deAfter[1],
    ]);
  }
}

const featuresByIso = new Map<string, Feature>();
for (const f of fc.features) {
  const iso = (f.properties as { iso3: string }).iso3;
  featuresByIso.set(iso, f);
}

const centroidProjected: Record<string, [number, number]> = {};
for (const [iso, feat] of featuresByIso) {
  const [lon, lat] = centroidLonLat(feat);
  const xy = projection([lon, lat]);
  centroidProjected[iso] = xy ?? [NaN, NaN];
}

/** Dänemark, Frankreich, Polen: Label in der Mitte der **im Clip sichtbaren** Landfläche, nicht im geografischen Länder-Schwerpunkt (oft außerhalb bzw. im abgeschnittenen Stock). */
const LABEL_ISOS_USE_VISIBLE_PIXEL_CENTROID = new Set<NeighborIso3>([
  "DNK",
  "FRA",
  "POL",
]);
for (const iso of LABEL_ISOS_USE_VISIBLE_PIXEL_CENTROID) {
  const f = featuresByIso.get(iso);
  if (!f) continue;
  const c = visibleIntersectionsCentroidInClip(f, pathGen, projection, MAP_CLIP);
  if (c) {
    centroidProjected[iso] = c;
  }
}

/** Projizierte Grenzmitte DE↔Nachbar (Bogenmitte auf gemeinsamer Grenze, sonst Schwerpunkt-Mittel). */
const borderMidProjected: Partial<Record<string, [number, number]>> = {};
const deFeatIso = featuresByIso.get("DEU");
if (deFeatIso) {
  for (const iso of featuresByIso.keys()) {
    if (iso === "DEU") continue;
    const nbFeat = featuresByIso.get(iso);
    if (!nbFeat) continue;

    const ordered = orderedSharedBorderVertices(deFeatIso, nbFeat);
    if (ordered.length >= 2) {
      const mid = polylineMidOnBorderPx(ordered, projection);
      if (mid) borderMidProjected[iso] = mid;
      continue;
    }
    if (ordered.length === 1) {
      const xy = projection(ordered[0]);
      if (xy && Number.isFinite(xy[0])) borderMidProjected[iso] = xy;
      continue;
    }
    const ll = sharedBorderMidpointLonLat(deFeatIso, nbFeat);
    if (ll) {
      const xy = projection(ll);
      if (xy && Number.isFinite(xy[0])) borderMidProjected[iso] = xy;
    }
  }
}

for (const k of Object.keys(centroidProjected)) {
  const p = centroidProjected[k]!;
  if (Number.isFinite(p[0]) && Number.isFinite(p[1])) {
    centroidProjected[k] = [svgRound(p[0]), svgRound(p[1])];
  }
}
for (const k of Object.keys(borderMidProjected) as (keyof typeof borderMidProjected)[]) {
  const p = borderMidProjected[k];
  if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
    borderMidProjected[k] = [svgRound(p[0]), svgRound(p[1])];
  }
}

const SHORT_LABEL: Record<string, string> = {
  DEU: "DE",
  DNK: "DK",
  POL: "PL",
  CZE: "CZ",
  AUT: "AT",
  CHE: "CH",
  FRA: "FR",
  LUX: "LU",
  BEL: "BE",
  NLD: "NL",
};


/** MW-Callout am Pfeil erst nach dieser Verweildauer (ms), nicht beim Länder-Hover. */
const ARROW_CALLOUT_DELAY_MS = 500;

/** Abstand der Karten-Stichworte vom Grenzpunkt (senkrecht zur Pfeilrichtung). */
const CALLOUT_PAD_PX = 26;

/** Zwei senkrechte „Gesamt“-Balken in der Kartenmitte (DEU-Schwerpunkt, viewBox). */
const CENTER_BAR_W = 28;
const CENTER_BAR_GAP = 12;
const CENTER_BAR_MAX_H = 100;
/**
 * Balken stehen oberhalb der Länderkennung: Unterkante der Säulen in SVG-`y` oberhalb des
 * DE-Textpunkts (kleinerer `y` = weiter oben im Bild).
 */
const CENTER_BAR_BASELINE_OFF_DE = 42;

/** Schriftgrößen (viewBox-Pixel) — einheitlich etwas größer für bessere Lesbarkeit. */
const MAP_COUNTRY_LABEL_FONT = 13;
const MAP_CENTER_TITLE_FONT = 13;
const MAP_CENTER_VALUE_FONT = 12.5;
const MAP_CENTER_AXIS_FONT = 12;

function formatMw(value: number): string {
  return `${formatDecimal(value, value % 1 === 0 ? 0 : 1)} MW`;
}

/** Anzeige in MW als ganze Zahlen (Karte, Balken, Pfeil-Details). */
function formatMwWhole(value: number): string {
  return formatMw(Math.round(value));
}

function straightLinePath(a: [number, number], b: [number, number]): string {
  return `M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`;
}

function edgeKey(
  e: Pick<PreparedEdge, "direction" | "neighbor">,
): string {
  return `${e.direction}-${e.neighbor}`;
}

/** Größter `value` pro Nachbarland (falls Einträge doppelt sind). */
function maxValueByNeighbor(
  flows: GermanyNeighborFlow[],
): Map<NeighborIso3, number> {
  const m = new Map<NeighborIso3, number>();
  for (const f of flows) {
    const prev = m.get(f.neighbor);
    m.set(
      f.neighbor,
      prev === undefined ? f.value : Math.max(prev, f.value),
    );
  }
  return m;
}

/** Demo mit Platzhalterwerten (Export + Import). */
export const DEMO_GERMANY_NEIGHBOR_PHYSICAL: Pick<
  GermanyNeighborFlowsMapProps,
  "exportFlows" | "importFlows"
> = {
  exportFlows: [
    { neighbor: "DNK", value: 38 },
    { neighbor: "POL", value: 72 },
    { neighbor: "CZE", value: 55 },
    { neighbor: "AUT", value: 64 },
    { neighbor: "CHE", value: 48 },
    { neighbor: "FRA", value: 90 },
    { neighbor: "NLD", value: 78 },
    { neighbor: "BEL", value: 51 },
  ],
  importFlows: [
    { neighbor: "DNK", value: 42 },
    { neighbor: "POL", value: 58 },
    { neighbor: "CZE", value: 49 },
    { neighbor: "AUT", value: 61 },
    { neighbor: "CHE", value: 52 },
    { neighbor: "FRA", value: 85 },
    { neighbor: "NLD", value: 70 },
    { neighbor: "BEL", value: 47 },
  ],
};

type PreparedEdge = {
  neighbor: NeighborIso3;
  direction: "export" | "import";
  value: number;
  /** Mittellinie für Klick- und Hilfslinie (volle Pfeil-Länge) */
  d: string;
  /** Pfeilenden (Mittellinie) — für Füllpath */
  tail: [number, number];
  tip: [number, number];
  strokeWidth: number;
  fillClass: string;
  /** Position des kompakten Karten-Labels (neben dem Pfeil, viewBox-Koordinaten) */
  calloutX: number;
  calloutY: number;
};

const LABEL_DE_LU_KEY = "map.deLuZone" as const;
const SHORT_DE_LU_KEY = "map.deLuShort" as const;

/** Verkürzte Richtung für Karten-Tooltip (Länderkurzcodes). */
function shortFlowArrowLine(
  edge: PreparedEdge,
  deLuShort: string,
): string {
  const nb = SHORT_LABEL[edge.neighbor] ?? edge.neighbor;
  return edge.direction === "export"
    ? `${deLuShort} → ${nb}`
    : `${nb} → ${deLuShort}`;
}

export function GermanyNeighborFlowsMap({
  exportFlows,
  importFlows,
  layout = "default",
  className,
  strokeRangePx = [2.75, 14],
  onNeighborClick,
  onCenterSumClick,
}: GermanyNeighborFlowsMapProps) {
  const t = useTranslations();
  const deLuLabel = t(LABEL_DE_LU_KEY);
  const deLuShort = t(SHORT_DE_LU_KEY);
  const neighborName = (iso: NeighborIso3) => t(NEIGHBOR_LABEL_KEYS[iso]);
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [minPx, maxPx] = strokeRangePx;
  const [detailEdge, setDetailEdge] = useState<PreparedEdge | null>(null);
  const [hoverPreviewEdge, setHoverPreviewEdge] = useState<PreparedEdge | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoveredCountryIso3, setHoveredCountryIso3] = useState<NeighborIso3 | null>(null);
  const [hoveredCenterSum, setHoveredCenterSum] = useState(false);
  const pointerOnArrowRef = useRef(false);
  /** Entspricht `hoveredCountryIso3`, aber synchron für Leave/Enter-Rennen zwischen Nachbar-Polygonen. */
  const hoveredCountryRef = useRef<NeighborIso3 | null>(null);
  const calloutDelayRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (calloutDelayRef.current != null) {
        window.clearTimeout(calloutDelayRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!detailEdge) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setDetailEdge(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailEdge]);

  const prepared = useMemo(() => {
    const exp = exportFlows.filter((f) => featuresByIso.has(f.neighbor));
    const imp = importFlows.filter((f) => featuresByIso.has(f.neighbor));
    const expMax = maxValueByNeighbor(exp);
    const impMax = maxValueByNeighbor(imp);
    const neighbors = new Set<NeighborIso3>([
      ...expMax.keys(),
      ...impMax.keys(),
    ]);

    type Chosen = {
      neighbor: NeighborIso3;
      direction: "export" | "import";
      value: number;
    };
    const chosen: Chosen[] = [];
    for (const nb of neighbors) {
      const ev = expMax.get(nb);
      const iv = impMax.get(nb);
      if (ev !== undefined && iv !== undefined) {
        if (ev > iv) {
          if (shouldShowFlowArrowMw(ev)) {
            chosen.push({ neighbor: nb, direction: "export", value: ev });
          }
        } else if (iv > ev) {
          if (shouldShowFlowArrowMw(iv)) {
            chosen.push({ neighbor: nb, direction: "import", value: iv });
          }
        } else if (shouldShowFlowArrowMw(ev)) {
          chosen.push({ neighbor: nb, direction: "export", value: ev });
        }
      } else if (ev !== undefined && shouldShowFlowArrowMw(ev)) {
        chosen.push({ neighbor: nb, direction: "export", value: ev });
      } else if (iv !== undefined && shouldShowFlowArrowMw(iv)) {
        chosen.push({ neighbor: nb, direction: "import", value: iv });
      }
    }

    const strokeVals = chosen.length ? chosen.map((c) => c.value) : [0];

    const de = centroidProjected["DEU"];
    const edges: PreparedEdge[] = [];

    let totalExport = 0;
    let totalImport = 0;
    for (const c of chosen) {
      if (c.direction === "export") totalExport += c.value;
      else totalImport += c.value;
    }

    for (const f of chosen) {
      const direction = f.direction;
      const fillClass =
        direction === "export"
          ? "fill-emerald-600 dark:fill-emerald-500"
          : "fill-amber-600 dark:fill-amber-500";

      const nb = centroidProjected[f.neighbor];
      if (
        !Number.isFinite(de[0]) ||
        !Number.isFinite(nb[0]) ||
        !Number.isFinite(nb[1])
      ) {
        continue;
      }

      const midPxRaw =
        borderMidProjected[f.neighbor] ?? lerp2(de, nb, 0.5);
      const midPx: [number, number] = [
        svgRound(midPxRaw[0]),
        svgRound(midPxRaw[1]),
      ];

      const ux = nb[0] - de[0];
      const uy = nb[1] - de[1];
      const chord = Math.hypot(ux, uy) || 1;
      const dir: [number, number] = [ux / chord, uy / chord];
      const halfLen = SEGMENT_HALF_PX;

      const perp: [number, number] = [-dir[1], dir[0]];
      const calloutX = svgRound(
        midPx[0] + perp[0] * CALLOUT_PAD_PX,
      );
      const calloutY = svgRound(
        midPx[1] + perp[1] * CALLOUT_PAD_PX,
      );

      const baseA: [number, number] = [
        svgRound(midPx[0] - dir[0] * halfLen),
        svgRound(midPx[1] - dir[1] * halfLen),
      ];
      const baseB: [number, number] = [
        svgRound(midPx[0] + dir[0] * halfLen),
        svgRound(midPx[1] + dir[1] * halfLen),
      ];

      let seg: [[number, number], [number, number]] = [baseA, baseB];

      if (direction === "import") {
        seg = [seg[1], seg[0]];
      }

      const dRaw = straightLinePath(seg[0], seg[1]);
      const d = normPathD(dRaw) ?? dRaw;
      const strokeWidth = svgRound(
        strokeForValue(f.value, strokeVals, minPx, maxPx),
        SVG_RND_STROKE,
      );
      const tail: [number, number] = [seg[0][0], seg[0][1]];
      const tipPt: [number, number] = [seg[1][0], seg[1][1]];

      edges.push({
        neighbor: f.neighbor,
        direction,
        value: f.value,
        d,
        tail,
        tip: tipPt,
        strokeWidth,
        fillClass,
        calloutX,
        calloutY,
      });
    }

    edges.sort((a, b) => a.strokeWidth - b.strokeWidth);
    return { edges, totalExport, totalImport };
  }, [exportFlows, importFlows, maxPx, minPx]);

  /** Gehoverter Pfeil zuletzt zeichnen, damit er nicht von dickeren Pfeilen verdeckt wird. */
  const edgesZOrder = useMemo(() => {
    const a = prepared.edges;
    if (!hoveredKey) return a;
    const i = a.findIndex((e) => edgeKey(e) === hoveredKey);
    if (i < 0) return a;
    const copy = [...a];
    const [h] = copy.splice(i, 1);
    return [...copy, h];
  }, [prepared.edges, hoveredKey]);

  const edgeByNeighbor = useMemo(() => {
    const m = new Map<NeighborIso3, PreparedEdge>();
    for (const e of prepared.edges) m.set(e.neighbor, e);
    return m;
  }, [prepared.edges]);

  const calloutEdge = detailEdge ?? hoverPreviewEdge;
  const hasArrowHoverFocus = hoveredKey != null;

  const clearCalloutDelay = useCallback(() => {
    if (calloutDelayRef.current != null) {
      window.clearTimeout(calloutDelayRef.current);
      calloutDelayRef.current = null;
    }
  }, []);

  const clearArrowHover = useCallback(() => {
    clearCalloutDelay();
    setHoveredKey(null);
    setHoverPreviewEdge(null);
  }, [clearCalloutDelay]);

  const highlightArrowEdge = useCallback((edge: PreparedEdge) => {
    setHoveredKey(edgeKey(edge));
  }, []);

  const scheduleArrowCallout = useCallback(
    (edge: PreparedEdge) => {
      clearCalloutDelay();
      calloutDelayRef.current = window.setTimeout(() => {
        calloutDelayRef.current = null;
        setHoverPreviewEdge(edge);
      }, ARROW_CALLOUT_DELAY_MS);
    },
    [clearCalloutDelay],
  );

  const handleCountryPointerEnter = useCallback(
    (iso3: NeighborIso3) => {
      clearCalloutDelay();
      setHoverPreviewEdge(null);
      hoveredCountryRef.current = iso3;
      setHoveredCountryIso3(iso3);
      const edge = edgeByNeighbor.get(iso3);
      if (edge) highlightArrowEdge(edge);
    },
    [clearCalloutDelay, edgeByNeighbor, highlightArrowEdge],
  );

  /**
   * Leave erst verzögert auswerten: Beim direkten Wechsel A→B feuert Leave(A) vor Enter(B).
   * Sofortiges Clearen würde den frisch gesetzten Hover von B wieder löschen.
   */
  const handleCountryPointerLeave = useCallback(
    (iso3: NeighborIso3) => {
      window.setTimeout(() => {
        if (hoveredCountryRef.current !== iso3) return;
        hoveredCountryRef.current = null;
        setHoveredCountryIso3(null);
        if (!pointerOnArrowRef.current) {
          clearArrowHover();
        }
      }, 0);
    },
    [clearArrowHover],
  );

  const handleArrowPointerEnter = useCallback(
    (edge: PreparedEdge) => {
      pointerOnArrowRef.current = true;
      highlightArrowEdge(edge);
      scheduleArrowCallout(edge);
    },
    [highlightArrowEdge, scheduleArrowCallout],
  );

  const handleArrowPointerLeave = useCallback((e: React.PointerEvent<SVGPathElement>) => {
    const { clientX, clientY, currentTarget, relatedTarget } = e;
    if (
      relatedTarget instanceof Element &&
      relatedTarget !== currentTarget &&
      relatedTarget.closest("[data-flow-arrow-hit]")
    ) {
      return;
    }
    pointerOnArrowRef.current = false;
    requestAnimationFrame(() => {
      const under = document.elementFromPoint(clientX, clientY);
      if (under instanceof Element && under.closest("[data-flow-arrow-hit]")) {
        pointerOnArrowRef.current = true;
        return;
      }
      if (hoveredCountryRef.current === null) {
        clearArrowHover();
      }
    });
  }, [clearArrowHover]);

  const handleSvgPointerLeave = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const related = e.relatedTarget;
      if (related instanceof Node && e.currentTarget.contains(related)) return;
      pointerOnArrowRef.current = false;
      hoveredCountryRef.current = null;
      setHoveredCountryIso3(null);
      clearArrowHover();
    },
    [clearArrowHover],
  );

  /** LUX: gleiche Füllfarbe wie DEU (ENTSO-E-Zone DE-LU), kein grauer Nachbar-Flächenton */
  const neighborFeatures = [...featuresByIso.entries()].filter(
    ([iso]) => iso !== "DEU" && iso !== "LUX",
  );
  const germany = featuresByIso.get("DEU");
  const luxembourg = featuresByIso.get("LUX");

  const clipW = MAP_W - 2 * MARGIN;
  const clipH = MAP_H - 2 * MARGIN;

  const fill = layout === "fill";

  const mapBackdropDimClass = hoveredCenterSum
    ? "opacity-35 transition-opacity duration-200 ease-out"
    : "opacity-100 transition-opacity duration-200 ease-out";

  return (
    <div
      className={
        [
          className,
          "overflow-hidden",
          fill ? "relative flex h-full min-h-0 flex-col rounded-none" : "rounded-md",
        ]
          .filter(Boolean)
          .join(" ")
      }
    >
      <div className={fill ? "relative min-h-0 flex-1" : "contents"}>
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          preserveAspectRatio="xMidYMid meet"
          className={
            fill
              ? "absolute inset-0 block h-full w-full overflow-hidden"
              : "block h-auto max-h-[min(72vh,640px)] w-full overflow-hidden"
          }
          role="img"
          aria-label={t("map.flowsMapAriaMain")}
          onPointerLeave={handleSvgPointerLeave}
        >
        <defs>
          <clipPath id={`map-inner-${clipId}`}>
            <rect x={MARGIN} y={MARGIN} width={clipW} height={clipH} />
          </clipPath>
        </defs>

        <g clipPath={`url(#map-inner-${clipId})`}>
          <g className={mapBackdropDimClass}>
          <g>
            {neighborFeatures.map(([iso, feat]) => {
              const iso3 = iso as NeighborIso3;
              const flowNeighbor = isPhysicalFlowNeighbor(iso3);
              const clickable = flowNeighbor && onNeighborClick;
              const isHover = hoveredCountryIso3 === iso3;
              return (
                <path
                  key={iso}
                  d={normPathD(pathGen(feat) ?? null)}
                  className={[
                    clickable
                      ? isHover
                        ? "fill-neutral-300 dark:fill-neutral-700"
                        : "fill-neutral-200 dark:fill-neutral-800"
                      : "fill-neutral-200 dark:fill-neutral-800",
                    clickable ? "cursor-pointer transition-[fill] duration-150 ease-out" : null,
                    clickable
                      ? "outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-0 dark:focus-visible:ring-neutral-500"
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  tabIndex={clickable ? 0 : undefined}
                  role={clickable ? "button" : undefined}
                  aria-label={
                    clickable
                      ? t("map.flowsCountryTimeseriesAria", { country: neighborName(iso3) })
                      : undefined
                  }
                  onPointerEnter={() => {
                    if (!clickable) return;
                    handleCountryPointerEnter(iso3);
                  }}
                  onPointerLeave={() => {
                    if (clickable) handleCountryPointerLeave(iso3);
                  }}
                  onClick={() => {
                    if (clickable) onNeighborClick?.(iso3);
                  }}
                  onKeyDown={(ev) => {
                    if (!clickable) return;
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      onNeighborClick?.(iso3);
                    }
                  }}
                />
              );
            })}
          </g>

          {germany && (
            <path
              d={normPathD(pathGen(germany) ?? null)}
              className="fill-neutral-300 dark:fill-neutral-700"
            />
          )}

          {luxembourg && (
            <path
              d={normPathD(pathGen(luxembourg) ?? null)}
              className="fill-neutral-300 dark:fill-neutral-700"
            />
          )}

          <g className="pointer-events-none stroke-neutral-400 dark:stroke-neutral-600 fill-none stroke-[0.75]">
            {fc.features.map((feat) => (
              <path
                key={(feat.properties as { iso3: string }).iso3}
                d={normPathD(pathGen(feat) ?? null)}
              />
            ))}
          </g>

          <g className="pointer-events-none stroke-none">
            {edgesZOrder.map((e) => {
              const key = edgeKey(e);
              const isActive = hoveredKey === key;
              const w = flowArrowVisualWidth(e.strokeWidth, isActive);
              const opacityClass = [
                "transition-[opacity] duration-150 ease-out",
                hasArrowHoverFocus && !isActive ? "opacity-55" : "opacity-95",
              ].join(" ");
              const dFill = unifiedArrowPathD(e.tail, e.tip, w, ARROW_HEAD_SW);
              const arrowOutline = flowArrowHoverStroke(isActive);
              return (
                <path
                  key={`arrow-${e.direction}-${e.neighbor}`}
                  d={dFill}
                  className={[e.fillClass, opacityClass].join(" ")}
                  stroke={arrowOutline.stroke}
                  strokeWidth={arrowOutline.strokeWidth}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  style={{
                    paintOrder: arrowOutline.paintOrder,
                    transition:
                      "stroke 160ms ease, stroke-width 160ms ease, opacity 150ms ease, fill 150ms ease",
                  }}
                >
                  <title>
                    {e.direction === "export"
                      ? t("map.flowsArrowExportTitle", {
                          from: SHORT_LABEL.DEU,
                          to: SHORT_LABEL[e.neighbor],
                          mw: Math.round(e.value),
                        })
                      : t("map.flowsArrowImportTitle", {
                          from: SHORT_LABEL[e.neighbor],
                          to: SHORT_LABEL.DEU,
                          mw: Math.round(e.value),
                        })}
                  </title>
                </path>
              );
            })}
          </g>

          <g>
            {prepared.edges.map((e) => {
              const hitW = flowArrowVisualWidth(e.strokeWidth, false);
              const pathD = unifiedArrowPathD(e.tail, e.tip, hitW, ARROW_HEAD_SW);
              if (!pathD) return null;
              const nbName = neighborName(e.neighbor);
              const aria =
                e.direction === "export"
                  ? t("map.flowsEdgeExportAria", { from: deLuLabel, to: nbName, mw: formatMwWhole(e.value) })
                  : t("map.flowsEdgeImportAria", { from: nbName, to: deLuLabel, mw: formatMwWhole(e.value) });
              return (
                <path
                  key={`hit-${e.direction}-${e.neighbor}`}
                  data-flow-arrow-hit=""
                  d={pathD}
                  fill="transparent"
                  pointerEvents="fill"
                  className="cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-2 dark:focus-visible:ring-neutral-500"
                  role="button"
                  tabIndex={0}
                  aria-label={aria}
                  onClick={() => setDetailEdge(e)}
                  onPointerEnter={() => handleArrowPointerEnter(e)}
                  onPointerLeave={(ev) => handleArrowPointerLeave(ev)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      setDetailEdge(e);
                    }
                  }}
                />
              );
            })}
          </g>

          <g
            className="pointer-events-none select-none fill-neutral-700 dark:fill-neutral-300 font-medium"
            style={{ fontFamily: "inherit", fontSize: MAP_COUNTRY_LABEL_FONT }}
          >
            {[...featuresByIso.keys()].map((iso) => {
              if (iso === "DEU") return null;
              const p = centroidProjected[iso];
              if (!Number.isFinite(p[0])) return null;
              return (
                <text
                  key={iso}
                  x={svgRound(p[0])}
                  y={svgRound(p[1])}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {SHORT_LABEL[iso] ?? iso}
                </text>
              );
            })}
          </g>
          </g>

          {germany &&
            (() => {
              const de = centroidProjected["DEU"];
              if (!Number.isFinite(de[0]) || !Number.isFinite(de[1])) return null;
              const tE = Math.max(0, prepared.totalExport);
              const tI = Math.max(0, prepared.totalImport);
              const showE = shouldShowCenterBarMw(tE);
              const showI = shouldShowCenterBarMw(tI);
              if (!showE && !showI) return null;
              const maxV = Math.max(showE ? tE : 0, showI ? tI : 0, 1e-9);
              const hE = showE ? svgRound((tE / maxV) * CENTER_BAR_MAX_H) : 0;
              const hI = showI ? svgRound((tI / maxV) * CENTER_BAR_MAX_H) : 0;
              const baselineY = svgRound(de[1] - CENTER_BAR_BASELINE_OFF_DE);
              const leftX = svgRound(de[0] - CENTER_BAR_W - CENTER_BAR_GAP / 2);
              const rightX = svgRound(de[0] + CENTER_BAR_GAP / 2);
              const centerHitPad = 8;
              const hitPathD = centerSumBarHitPathD({
                leftX,
                rightX,
                barW: CENTER_BAR_W,
                baselineY,
                hE,
                hI,
                showE,
                showI,
                pad: centerHitPad,
                labelExtent: 24,
              });
              const sumInteractive = onCenterSumClick;
              const exportCx = svgRound(leftX + CENTER_BAR_W / 2);
              const importCx = svgRound(rightX + CENTER_BAR_W / 2);
              return (
                <Fragment>
                <g
                  className="pointer-events-none"
                  role="img"
                  aria-label={t("map.flowsCenterSumAria", {
                    export: formatMwWhole(tE),
                    import: formatMwWhole(tI),
                    clickHint: sumInteractive ? t("map.flowsCenterSumClickHint") : "",
                  })}
                >
                  <title>
                    {t("map.flowsCenterSumTitle", {
                      export: formatMwWhole(tE),
                      import: formatMwWhole(tI),
                    })}
                  </title>
                  {showE ? (
                    <rect
                      x={leftX}
                      y={svgRound(baselineY - hE)}
                      width={svgRound(CENTER_BAR_W)}
                      height={svgRound(hE)}
                      rx={3.25}
                      {...flowSumBarStroke(hoveredCenterSum)}
                      className="fill-emerald-600 dark:fill-emerald-500"
                      style={{ transition: "stroke 160ms ease, stroke-width 160ms ease" }}
                    />
                  ) : null}
                  {showI ? (
                    <rect
                      x={rightX}
                      y={svgRound(baselineY - hI)}
                      width={svgRound(CENTER_BAR_W)}
                      height={svgRound(hI)}
                      rx={3.25}
                      {...flowSumBarStroke(hoveredCenterSum)}
                      className="fill-amber-600 dark:fill-amber-500"
                      style={{ transition: "stroke 160ms ease, stroke-width 160ms ease" }}
                    />
                  ) : null}
                  {showE ? (
                    <text
                      x={exportCx}
                      y={svgRound(baselineY + 15)}
                      textAnchor="middle"
                      className="fill-emerald-600 dark:fill-emerald-500"
                      style={{ fontSize: MAP_CENTER_AXIS_FONT, fontWeight: 500 }}
                    >
                      {t("map.export")}
                    </text>
                  ) : null}
                  {showI ? (
                    <text
                      x={importCx}
                      y={svgRound(baselineY + 15)}
                      textAnchor="middle"
                      className="fill-amber-600 dark:fill-amber-500"
                      style={{ fontSize: MAP_CENTER_AXIS_FONT, fontWeight: 500 }}
                    >
                      {t("map.import")}
                    </text>
                  ) : null}
                </g>
                {sumInteractive && hitPathD ? (
                  <path
                    d={hitPathD}
                    fill="white"
                    fillOpacity={0.001}
                    fillRule="nonzero"
                    className="cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-0 dark:focus-visible:ring-neutral-500"
                    role="button"
                    tabIndex={0}
                    aria-label={t("map.flowsCenterTimeseriesAria")}
                    onPointerEnter={() => setHoveredCenterSum(true)}
                    onPointerLeave={() => setHoveredCenterSum(false)}
                    onClick={() => onCenterSumClick?.()}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        onCenterSumClick?.();
                      }
                    }}
                  />
                ) : null}
                </Fragment>
              );
            })()}
        </g>

        {calloutEdge && (
          <g
            className="pointer-events-none"
            transform={`translate(${svgRound(calloutEdge.calloutX)}, ${svgRound(
              calloutEdge.calloutY,
            )})`}
          >
            <rect
              x={-105}
              y={-40}
              width={210}
              height={70}
              rx={8}
              className="fill-white/95 stroke-neutral-300 shadow-sm dark:fill-neutral-900/95 dark:stroke-neutral-600"
              strokeWidth={1}
            />
            <text
              x={0}
              y={-10}
              textAnchor="middle"
              className="fill-neutral-800 text-[15px] font-semibold dark:fill-neutral-100"
              style={{ fontFamily: "inherit" }}
            >
              {shortFlowArrowLine(calloutEdge, deLuShort)}
            </text>
            <text
              x={0}
              y={20}
              textAnchor="middle"
              className="fill-neutral-900 text-[20px] font-bold tabular-nums dark:fill-neutral-50"
              style={{ fontFamily: "inherit" }}
            >
              {formatMwWhole(calloutEdge.value)}
            </text>
          </g>
        )}

        <rect
          x={0}
          y={0}
          width={MAP_W}
          height={MAP_H}
          fill="none"
          className="pointer-events-none stroke-neutral-300 dark:stroke-neutral-600"
          strokeWidth={1}
        />
      </svg>
      </div>

      {detailEdge && (
        <div
          className={
            fill
              ? "pointer-events-auto absolute bottom-3 left-3 right-3 z-30 max-h-[38vh] overflow-y-auto rounded-md border border-neutral-200 bg-neutral-50/95 p-3 text-sm text-neutral-800 shadow-lg backdrop-blur-sm dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-100"
              : "mt-3 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-800 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/80 dark:text-neutral-100"
          }
          role="region"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium text-neutral-900 dark:text-neutral-50">
              {t("map.flowsPhysicalFlow")}
            </p>
            <button
              type="button"
              className="shrink-0 rounded px-1.5 py-0.5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-800 dark:hover:bg-neutral-700 dark:hover:text-neutral-100"
              aria-label={t("map.flowsDetailClose")}
              onClick={() => setDetailEdge(null)}
            >
              ×
            </button>
          </div>
          <p className="mt-2 text-neutral-700 dark:text-neutral-300">
            {detailEdge.direction === "export" ? (
              <>
                {t("map.flowsDetailFromTo", {
                  from: deLuLabel,
                  to: neighborName(detailEdge.neighbor),
                })}
              </>
            ) : (
              <>
                {t("map.flowsDetailToFrom", {
                  from: neighborName(detailEdge.neighbor),
                  to: deLuLabel,
                })}
              </>
            )}
          </p>
          <p className="mt-1 text-base font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
            {formatMwWhole(detailEdge.value)}
          </p>
        </div>
      )}
    </div>
  );
}
