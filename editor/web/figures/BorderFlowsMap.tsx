"use client";
import "@/lib/i18n/ns/map";
import "@/lib/i18n/ns/figures";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { geoArea, geoBounds, geoCentroid, geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection } from "geojson";

import Icon from "@/components/ui/Icon";
import type { BfmPaletteId } from "@/figures/border-flows-config";
import {
  colorForMetric,
  computeMetricDomain,
  formatMetricValue,
} from "@/lib/border-flows-choropleth";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { formatDecimal } from "@/lib/i18n/format";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { SyncZoneCode } from "@/lib/zone-labels";
import { formatZoneCode, zoneLabel } from "@/lib/zone-labels";
import { flowRectangleInsideZone } from "@/lib/border-flow-zone-anchor";
import generatedLandAnchors from "@/lib/border-flow-zone-anchors.json";
import { ZONE_POINTS } from "@/lib/zone-registry.generated";
import { useLocale } from "@/lib/i18n/locale-context";
import type {
  BorderFlow,
  EuropeBorderPair,
  EuropeZoneTotals,
} from "@/lib/physical-flows-aggregate";
import { europeBorderFlowEndpoints, neighborsForZone, netFlowABSigned, uniqueSyncBorderPairs } from "@/lib/physical-flows-aggregate";
import europeRegions from "./data/europe_zones_110m.json";
import countryOutlines from "./data/europe_countries_outline_110m.json";
import {
  bboxFeatureCollection,
  buildZoneFeatureMap,
  mercatorFitZoneFeatures,
  mercatorCenterLonLatAt,
  flowArrowPathD,
  normPathD,
  flowArrowVisualWidth,
  flowMiniBarStroke,
  flowSumBarStroke,
  orientFlowLink,
  shouldShowFlowArrowMw,
  shouldShowCenterBarMw,
  centerSumBarHitPathD,
  strokeForValue,
  svgRound,
  zoneFeatureForZone,
  pointInFeatureLonLat,
} from "./border-flow-geometry";
import { BorderFlowsChoroplethLegend } from "./BorderFlowsChoroplethLegend";
import {
  loadBorderFlowArrowLayout,
  pairKey,
  resolveFlowLinkWithOverride,
} from "@/lib/border-flow-arrow-layout";
import { PGM_MAP_UI } from "./map-ui-theme";
import motionStyles from "./BorderFlowMotion.module.css";
import { COMPACT_FLOW_HEAD, placeFlowArrows, routeAroundFixedBars, placeFixedBarCaptions, type LandFlowLink, type FlowKeepout } from "@/lib/border-flow-placement";

import observedPeaks from "@/lib/border-flow-observed-peaks.json";
type Peak = { mw: number; at: string; samples: number } | null;
const observedEdges = observedPeaks.edges as Record<string, { forward: Peak; reverse: Peak }>;
const observedZones = observedPeaks.zones as Record<string, { export: Peak; import: Peak }>;
function directionalPeak(a: string, b: string) {
  const sorted = a < b;
  const row = observedEdges[sorted ? `${a}|${b}` : `${b}|${a}`];
  return (sorted ? row?.forward : row?.reverse)?.mw ?? 0;
}
const observedBarDomain = Math.max(1, ...Object.values(observedZones).flatMap(v => [v.export?.mw ?? 0, v.import?.mw ?? 0]));

const fc = europeRegions as FeatureCollection;
const landAnchorLonLat = generatedLandAnchors as Record<SyncZoneCode, [number, number]>;
const countryOutlineFc = countryOutlines as FeatureCollection;

const MAP_W = 800;
const MAP_H = MAP_W;
const MARGIN = 8;
const MAP_CLIP = {
  left: MARGIN,
  top: MARGIN,
  right: MAP_W - MARGIN,
  bottom: MAP_H - MARGIN,
} as const;
const INNER_PAD_PX = 5;
const FRAME_PAD_PX = MARGIN + INNER_PAD_PX;
const innerW = MAP_W - 2 * FRAME_PAD_PX;
/** Arrow silhouette: `shaft` | `dart` | `chevron` | `double` — see border-flow-geometry FlowArrowStyle */
const FLOW_ARROW_STYLE = "shaft" as const;
const FLOW_ARROW_EXPORT_FILL = "fill-[#B08A2E]";
const FLOW_ARROW_IMPORT_FILL = "fill-[#C43F82]";
const EUROPE_ARROW_NEUTRAL_FILL = "fill-[#57534E]";
const CENTER_BAR_W = 28;
const CENTER_BAR_GAP = 12;
const CENTER_BAR_MAX_H = 100;
const CENTER_BAR_BASELINE_OFF = 42;
const MAP_CENTER_AXIS_FONT = 12;
const MINI_BAR_W = 6;
const MINI_BAR_MAX_H = 28;

// Resolve SVG colors through the same theme tokens as the surrounding dashboard.
// Metric colors stay on their data scale; only the map's neutral surfaces change.
const ZONE_MAP_COLORS = {
  default: { fill: "var(--neutral-200)" },
  hover: { fill: "var(--neutral-300)" },
  focus: { fill: "var(--neutral-300)" },
  focusHover: { fill: "color-mix(in srgb, var(--neutral-300) 75%, var(--neutral-400))" },
  neighbor: { fill: "var(--bg-pill)" },
  canvas: "var(--bg-canvas)",
  outline: "var(--border-strong)",
  outlineHover: "var(--fg-strong)",
} as const;

/** Länder ohne Darstellung auf der Grenzfluss-Karte. */
const EXCLUDED_MAP_ISO3 = new Set(["ISL", "TUN", "SYR"]);

type CountryOutlineProps = {
  iso?: string;
  zones?: SyncZoneCode[];
  role?: "core" | "neighbor";
};

function lonLatBboxesTouch(a: Feature, b: Feature, pad = 0.25): boolean {
  const [[ax0, ay0], [ax1, ay1]] = geoBounds(a);
  const [[bx0, by0], [bx1, by1]] = geoBounds(b);
  return !(ax1 + pad < bx0 || bx1 + pad < ax0 || ay1 + pad < by0 || by1 + pad < ay0);
}

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 10;
const PAN_CLICK_THRESHOLD_PX = 5;

type ViewTransform = { x: number; y: number; k: number };

const IDENTITY_TRANSFORM: ViewTransform = { x: 0, y: 0, k: 1 };

function clientToSvgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): [number, number] {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return [0, 0];
  const sp = pt.matrixTransform(ctm.inverse());
  return [sp.x, sp.y];
}

function zoomTransformAt(
  current: ViewTransform,
  mx: number,
  my: number,
  newK: number,
): ViewTransform {
  const ratio = newK / current.k;
  return {
    k: newK,
    x: mx - (mx - current.x) * ratio,
    y: my - (my - current.y) * ratio,
  };
}

export type BorderFlowsMetricConfig = {
  id: string;
  label: string;
  unit: string;
  palette: BfmPaletteId;
};

export type BorderFlowsMapProps = {
  mode: "europe" | "zone";
  focusZone?: SyncZoneCode;
  /** Restrict an embedded map's geometry and fit without changing Europe flow semantics. */
  visibleZones?: readonly SyncZoneCode[];
  /** Start close to the selected zone, with neighbors as clipped context. */
  fitToFocusZone?: boolean;
  /** Keep export/import colors relative to the selected zone, including during hover. */
  colorFlowsByFocusZone?: boolean;
  /** Compact dashboards can keep the price scale outside the map viewport. */
  legendPlacement?: "overlay" | "below" | "external";
  exportFlows?: BorderFlow[];
  importFlows?: BorderFlow[];
  europeBorders?: EuropeBorderPair[];
  zoneTotals?: Partial<Record<SyncZoneCode, EuropeZoneTotals>>;
  /** Independently aggregated center totals, including reproducible stress fixtures. */
  centerBarTotals?: EuropeZoneTotals;
  /** Initial dimensions for embedded/server-rendered maps; measured dimensions take over. */
  initialViewportSize?: { w: number; h: number };
  layout?: "default" | "fill";
  className?: string;
  /** Keep hover details below controls overlaid by the containing panel. */
  hoverLabelTopInset?: string;
  strokeRangePx?: readonly [number, number];
  showFlows?: boolean;
  /** Dashboard: keep quantities visible without requiring hover. */
  showFlowValues?: boolean;
  showCenterBars?: boolean;
  zoneMetricValues?: Partial<Record<SyncZoneCode, number>>;
  metricConfig?: BorderFlowsMetricConfig | null;
  onZoneClick?: (zone: SyncZoneCode) => void;
  onFlowClick?: (from: SyncZoneCode, to: SyncZoneCode) => void;
  onCenterSumClick?: () => void;
  onOpenSettings?: () => void;
};

type PreparedEdge = {
  key: string;
  zoneA: SyncZoneCode;
  zoneB: SyncZoneCode;
  direction: "export" | "import";
  value: number;
  spine: [number, number][];
  strokeWidth: number;
  fillClass: string;
  valueAt?: string;
  isStale?: boolean;
};

function filterMapCountries(features: Feature[]): Feature[] {
  return features.filter((f) => {
    const iso = (f.properties as CountryOutlineProps).iso;
    return !iso || !EXCLUDED_MAP_ISO3.has(iso);
  });
}

function zoneFillColor(
  zone: SyncZoneCode,
  mode: "europe" | "zone",
  focusZone: SyncZoneCode,
  isHover: boolean,
  metricDomain: { min: number; max: number } | null,
  metricPalette: BfmPaletteId | null,
  zoneMetricValues?: Partial<Record<SyncZoneCode, number>>,
): string {
  const metricValue = zoneMetricValues?.[zone];
  if (
    metricDomain &&
    metricPalette &&
    metricValue != null &&
    Number.isFinite(metricValue)
  ) {
    const base = colorForMetric(metricValue, metricDomain, metricPalette);
    return base;
  }

  if (mode === "zone" && zone === focusZone) {
    return isHover ? ZONE_MAP_COLORS.focusHover.fill : ZONE_MAP_COLORS.focus.fill;
  }
  return isHover ? ZONE_MAP_COLORS.hover.fill : ZONE_MAP_COLORS.default.fill;
}

function zoomMercatorAroundPixel(
  proj: ReturnType<typeof geoMercator>,
  factor: number,
  cx: number,
  cy: number,
): void {
  const lonLat = proj.invert?.([cx, cy]);
  if (!lonLat || !Number.isFinite(lonLat[0]) || !Number.isFinite(lonLat[1])) return;
  proj.scale(proj.scale() * factor);
  const pxy = proj(lonLat as [number, number]);
  if (!pxy) return;
  const t = proj.translate();
  proj.translate([t[0] + cx - pxy[0], t[1] + cy - pxy[1]]);
}

function formatMwWhole(value: number): string {
  return `${formatDecimal(Math.round(value), 0)} MW`;
}

function zoneBorderSignedNetMw(
  exportMw: number | undefined,
  importMw: number | undefined,
): number {
  return (exportMw ?? 0) - (importMw ?? 0);
}

function flowEdgeHoverPresentation(
  edge: PreparedEdge,
  mode: "europe" | "zone",
  focusZone: SyncZoneCode,
  exportByCounterpart: Map<SyncZoneCode, number>,
  importByCounterpart: Map<SyncZoneCode, number>,
  europeBorders: EuropeBorderPair[],
): {
  fromZone: SyncZoneCode;
  toZone: SyncZoneCode;
  signedMw: number;
  titleKey: "map.flowsArrowExportTitle" | "map.flowsArrowImportTitle";
  ariaKey: "map.flowsEdgeExportAria" | "map.flowsEdgeImportAria";
} {
  if (mode === "zone") {
    const counterpart = edge.zoneB;
    const signed = zoneBorderSignedNetMw(
      exportByCounterpart.get(counterpart),
      importByCounterpart.get(counterpart),
    );
    if (signed >= 0) {
      return {
        fromZone: focusZone,
        toZone: counterpart,
        signedMw: signed,
        titleKey: "map.flowsArrowExportTitle",
        ariaKey: "map.flowsEdgeExportAria",
      };
    }
    return {
      fromZone: counterpart,
      toZone: focusZone,
      signedMw: signed,
      titleKey: "map.flowsArrowImportTitle",
      ariaKey: "map.flowsEdgeImportAria",
    };
  }

  const border = europeBorders.find(
    (b) =>
      (b.a === edge.zoneA && b.b === edge.zoneB) ||
      (b.a === edge.zoneB && b.b === edge.zoneA),
  );
  const signedAb =
    border?.netFlowAB ??
    (border ? netFlowABSigned(border.exportAB, border.importAB) : null) ??
    edge.value;
  const signed =
    border && edge.zoneA === border.b && edge.zoneB === border.a ? -signedAb : signedAb;

  return {
    fromZone: edge.zoneA,
    toZone: edge.zoneB,
    signedMw: signed,
    titleKey: "map.flowsArrowExportTitle",
    ariaKey: "map.flowsEdgeExportAria",
  };
}

function flowArrowFillClass(
  edge: PreparedEdge,
  mode: "europe" | "zone",
  europeHighlightZone: SyncZoneCode | null,
): string {
  if (mode === "zone") return edge.fillClass;
  if (!europeHighlightZone) return EUROPE_ARROW_NEUTRAL_FILL;
  if (edge.zoneA === europeHighlightZone) return FLOW_ARROW_EXPORT_FILL;
  if (edge.zoneB === europeHighlightZone) return FLOW_ARROW_IMPORT_FILL;
  return EUROPE_ARROW_NEUTRAL_FILL;
}

function centerSumHoverLabel(
  exportMw: number,
  importMw: number,
  t: (key: "map.bfmMetricFlowExport" | "map.bfmMetricFlowImport") => string,
): string {
  return `${t("map.bfmMetricFlowExport")}: ${formatMwWhole(exportMw)}, ${t("map.bfmMetricFlowImport")}: ${formatMwWhole(importMw)}`;
}

function zoneShort(zone: SyncZoneCode): string {
  return formatZoneCode(zone);
}

export function BorderFlowsMap({
  mode,
  focusZone = "DE_LU",
  visibleZones: visibleZoneScope,
  fitToFocusZone = false,
  colorFlowsByFocusZone = false,
  legendPlacement = "overlay",
  exportFlows = [],
  importFlows = [],
  europeBorders = [],
  zoneTotals = {},
  centerBarTotals,
  initialViewportSize,
  showFlows = true,
  showFlowValues = false,
  showCenterBars = true,
  zoneMetricValues,
  metricConfig = null,
  layout = "default",
  className,
  hoverLabelTopInset,
  strokeRangePx,
  onZoneClick,
  onFlowClick,
  onCenterSumClick,
  onOpenSettings,
}: BorderFlowsMapProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const mapUi = PGM_MAP_UI.light;
  const metricDomain = useMemo(
    () => (metricConfig ? computeMetricDomain(zoneMetricValues ?? {}) : null),
    [metricConfig, zoneMetricValues],
  );
  const metricPalette = metricConfig?.palette ?? null;
  const arrowLayout = useMemo(() => loadBorderFlowArrowLayout(), []);
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const [baseMinPx, baseMaxPx] = strokeRangePx ?? (mode === "europe" ? [2.25, 6.5] : [2.75, 11]);
  const [hoveredZone, setHoveredZone] = useState<SyncZoneCode | null>(null);
  const [hoveredFlowKey, setHoveredFlowKey] = useState<string | null>(null);
  const [hoveredEuropeSumZone, setHoveredEuropeSumZone] = useState<SyncZoneCode | null>(null);
  const [hoveredCenterSum, setHoveredCenterSum] = useState(false);
  const popupPoint = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const popupId = `flow-tooltip-${clipId}`;
  const updatePopupPoint = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    const frame = event.currentTarget.parentElement;
    if (!frame) return;
    const bounds = (frame.getBoundingClientRect().width ? frame : event.currentTarget).getBoundingClientRect();
    const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top, width: bounds.width, height: bounds.height };
    popupPoint.current = point;
    const popup = popupRef.current;
    if (popup) {
      popup.style.left = `${Math.max(8, Math.min(point.x + 16, point.width - popup.offsetWidth - 8))}px`;
      popup.style.top = `${Math.max(8, Math.min(point.y + 18, point.height - popup.offsetHeight - 8))}px`;
    }
  }, []);
  const focusPopupPoint = useCallback((event: React.FocusEvent<SVGPathElement>) => {
    const bounds = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!bounds) return;
    const target = event.currentTarget.getBoundingClientRect();
    popupPoint.current = { x: target.x + target.width / 2 - bounds.x, y: target.y + target.height / 2 - bounds.y, width: bounds.width, height: bounds.height };
  }, []);
  const [viewTransform, setViewTransform] = useState<ViewTransform>(IDENTITY_TRANSFORM);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTransform: ViewTransform;
    moved: boolean;
    captureActive: boolean;
    zoneTarget: SyncZoneCode | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const fill = layout === "fill";
  const mapFrameRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState(initialViewportSize ?? { w: MAP_W, h: MAP_H });
  const [viewportMeasured, setViewportMeasured] = useState(Boolean(initialViewportSize) || !fill);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let inView = true;
    const update = () => svg.style.setProperty("--pm-flow-motion-state",
      inView && document.visibilityState === "visible" ? "running" : "paused");
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update(); });
    observer.observe(svg);
    document.addEventListener("visibilitychange", update);
    update();
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", update); svg.style.removeProperty("--pm-flow-motion-state"); };
  }, []);

  const zoneFeatureMap = useMemo(() => buildZoneFeatureMap(fc.features), []);

  useEffect(() => {
    if (!fill) return;
    const node = mapFrameRef.current;
    if (!node) return;
    const update = () => {
      const { width, height } = node.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setViewportMeasured(true);
        const w = Math.round(width), h = Math.round(height);
        setViewportSize(current => current.w === w && current.h === h ? current : { w, h });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [fill]);

  useEffect(() => {
    setViewTransform(IDENTITY_TRANSFORM);
  }, [mode, focusZone, fitToFocusZone]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [mx, my] = clientToSvgPoint(svg, e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      setViewTransform((current) => {
        const minZoom = fitToFocusZone ? 0.1 : MIN_ZOOM;
        const newK = Math.min(MAX_ZOOM, Math.max(minZoom, current.k * factor));
        return zoomTransformAt(current, mx, my, newK);
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [fitToFocusZone]);

  const handleZoneClick = useCallback(
    (zone: SyncZoneCode) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      onZoneClick?.(zone);
    },
    [onZoneClick],
  );

  const handleSvgPointerDown = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    const zoneEl = (e.target as Element).closest("[data-map-zone]");
    const zoneTarget = zoneEl?.getAttribute("data-map-zone") as SyncZoneCode | null;
    const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);
    panRef.current = {
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      startTransform: viewTransform,
      moved: false,
      captureActive: false,
      zoneTarget: zoneTarget && zoneTarget.length > 0 ? zoneTarget : null,
    };
  }, [viewTransform]);

  const handleSvgPointerMove = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    const svg = svgRef.current;
    if (!svg) return;
    const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);
    const dx = x - pan.startX;
    const dy = y - pan.startY;
    if (!pan.moved && Math.hypot(dx, dy) < PAN_CLICK_THRESHOLD_PX / pan.startTransform.k) {
      return;
    }
    if (!pan.moved) {
      pan.moved = true;
      pan.zoneTarget = null;
      setHoveredZone(null);
      setHoveredFlowKey(null);
      svg.setPointerCapture(e.pointerId);
      pan.captureActive = true;
    }
    setViewTransform({
      ...pan.startTransform,
      x: pan.startTransform.x + dx,
      y: pan.startTransform.y + dy,
    });
  }, []);

  const handleSvgPointerUp = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const pan = panRef.current;
      if (!pan || pan.pointerId !== e.pointerId) return;
      if (pan.moved) {
        suppressClickRef.current = true;
      } else if (pan.zoneTarget) {
        handleZoneClick(pan.zoneTarget);
      }
      if (pan.captureActive) {
        svgRef.current?.releasePointerCapture(e.pointerId);
      }
      panRef.current = null;
    },
    [handleZoneClick],
  );

  const resetView = useCallback(() => {
    setViewTransform(IDENTITY_TRANSFORM);
  }, []);

  const zonesWithFlowData = useMemo(() => {
    const set = new Set<SyncZoneCode>();
    if (mode === "europe") {
      for (const border of europeBorders) {
        set.add(border.a);
        set.add(border.b);
      }
      for (const zone of Object.keys(zoneTotals) as SyncZoneCode[]) {
        set.add(zone);
      }
      return set;
    }
    for (const f of exportFlows) set.add(f.counterpart);
    for (const f of importFlows) set.add(f.counterpart);
    if (exportFlows.length > 0 || importFlows.length > 0) {
      set.add(focusZone);
    }
    return set;
  }, [mode, europeBorders, zoneTotals, exportFlows, importFlows, focusZone]);

  const handleZonePointerEnter = useCallback(
    (zone: SyncZoneCode) => {
      if (panRef.current?.moved) return;
      if (mode !== "europe" && !zonesWithFlowData.has(zone)) return;
      setHoveredFlowKey(null);
      setHoveredZone(zone);
    },
    [mode, zonesWithFlowData],
  );

  const handleZonePointerLeave = useCallback(() => {
    setHoveredZone(null);
  }, []);

  const hoverMetricColor = useMemo(() => {
    if (!hoveredZone || !metricConfig || !metricDomain || !metricPalette) return null;
    const value = zoneMetricValues?.[hoveredZone];
    if (value == null || !Number.isFinite(value)) return null;
    return colorForMetric(value, metricDomain, metricPalette);
  }, [hoveredZone, metricConfig, metricDomain, metricPalette, zoneMetricValues]);

  const visibleZones = useMemo(() => {
    if (visibleZoneScope) return new Set(visibleZoneScope);
    if (mode === "europe") {
      return new Set(fc.features.map((f) => (f.properties as { zone: SyncZoneCode }).zone));
    }
    const set = new Set<SyncZoneCode>([focusZone]);
    for (const nb of neighborsForZone(focusZone)) set.add(nb);
    return set;
  }, [mode, focusZone, visibleZoneScope]);

  const visibleFeatures = useMemo(
    () =>
      fc.features
        .filter((f) =>
          visibleZones.has((f.properties as { zone: SyncZoneCode }).zone),
        )
        .sort((a, b) => geoArea(a) - geoArea(b)),
    [visibleZones],
  );

  const mapCountryFeatures = useMemo(() => {
    const all = filterMapCountries(countryOutlineFc.features);
    const core = all.filter((f) => (f.properties as CountryOutlineProps).role === "core");
    const neighbor = all.filter((f) => (f.properties as CountryOutlineProps).role === "neighbor");

    if (mode === "europe" && !visibleZoneScope) {
      return { core, neighbor, fitCountries: core };
    }

    const visibleCore = core.filter((f) =>
      ((f.properties as CountryOutlineProps).zones ?? []).some((z) => visibleZones.has(z)),
    );
    const visibleNeighbor = visibleZoneScope ? [] : neighbor.filter((n) =>
      visibleCore.some((c) => lonLatBboxesTouch(n, c)),
    );
    return { core, neighbor: visibleNeighbor, fitCountries: visibleCore };
  }, [mode, visibleZones, visibleZoneScope]);

  const hoveredZoneFeature = useMemo(() => {
    if (!hoveredZone) return null;
    if (!visibleZones.has(hoveredZone)) return null;
    if (mode !== "europe" && !zonesWithFlowData.has(hoveredZone)) return null;
    return zoneFeatureForZone(hoveredZone, zoneFeatureMap) ?? null;
  }, [hoveredZone, mode, zonesWithFlowData, zoneFeatureMap, visibleZones]);

  const mapTransform = `translate(${svgRound(viewTransform.x)}, ${svgRound(viewTransform.y)}) scale(${svgRound(viewTransform.k, 4)})`;

  const mapLayout = useMemo(() => {
    // Keep small countries legible: scale the complete scene on narrow overview
    // cards, instead of inflating strokes relative to the countries underneath.
    const sceneScale = fill && mode === "europe" ? Math.max(1, 1000 / Math.max(1, Math.min(viewportSize.w, viewportSize.h))) : 1;
    const viewW = fill ? Math.max(1, Math.round(viewportSize.w * sceneScale)) : MAP_W;
    const viewH = fill ? Math.max(1, Math.round(viewportSize.h * sceneScale)) : MAP_H;
    const framePad = fill
      ? mode === "zone"
        ? 8
        : 10
      : mode === "zone"
        ? 8
        : FRAME_PAD_PX;
    const innerWLocal = viewW - 2 * framePad;
    const innerHLocal = viewH - 2 * framePad;

    const fitFeatures =
      visibleFeatures.length > 0
        ? visibleFeatures
        : mapCountryFeatures.fitCountries.length > 0
          ? mapCountryFeatures.fitCountries
          : [];

    const proj = geoMercator();
    const focusFeature = fitToFocusZone ? zoneFeatureMap.get(focusZone) : undefined;
    if (focusFeature) {
      // Pixel padding gives small countries the same visual prominence as large
      // ones. Fit bounds directly so asymmetric polygons remain wholly visible.
      mercatorFitZoneFeatures(proj, [focusFeature], viewW, viewH, framePad, {
        padDeg: 0,
        extentPad: {
          top: viewH * 0.12,
          bottom: viewH * 0.12,
          left: viewW * 0.12,
          right: viewW * 0.12,
        },
      });
    } else if (mode === "europe") {
      mercatorFitZoneFeatures(proj, fitFeatures, viewW, viewH, framePad, {
        padDeg: 0,
        extentPad: {
          top: 8,
          bottom: 8,
          left: framePad,
          right: framePad,
        },
      });
    } else {
      mercatorFitZoneFeatures(proj, fitFeatures, viewW, viewH, framePad, {
        padDeg: 0.15,
      });
      const focusFeat = zoneFeatureMap.get(focusZone);
      let focusLonLat: [number, number] | undefined;
      if (focusFeat) {
        const c = geoCentroid(focusFeat);
        if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          focusLonLat = [c[0]!, c[1]!];
        }
      }
      if (!focusLonLat) {
        const pt = ZONE_POINTS[focusZone];
        if (pt) focusLonLat = pt;
      }
      if (focusLonLat) {
        mercatorCenterLonLatAt(proj, focusLonLat, viewW / 2, viewH / 2);
      }
    }

    const path = geoPath(proj);
    const centroids: Partial<Record<SyncZoneCode, [number, number]>> = {};
    for (const zone of visibleZones) {
      const feat = zoneFeatureMap.get(zone);
      let lonLat: [number, number] | undefined;
      if (feat) {
        const c = geoCentroid(feat);
        if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          lonLat = [c[0]!, c[1]!];
        }
      }
      if (!lonLat) {
        const pt = ZONE_POINTS[zone];
        if (pt) lonLat = pt;
      }
      if (!lonLat) continue;
      const xy = proj(lonLat);
      if (xy) centroids[zone] = [svgRound(xy[0]), svgRound(xy[1])];
    }

    return {
      projection: proj,
      pathGen: path,
      centroidPx: centroids,
      viewW,
      viewH,
      innerWLocal,
      innerHLocal,
      framePad,
    };
  }, [
    visibleFeatures,
    visibleZones,
    mapCountryFeatures.fitCountries,
    focusZone,
    fitToFocusZone,
    mode,
    fill,
    viewportSize.w,
    viewportSize.h,
    zoneFeatureMap,
  ]);

  const { projection, pathGen, centroidPx, viewW, viewH } = mapLayout;
  // A constant pixel width overwhelms the smaller countries on narrow maps.
  // Keep explicitly supplied pixel ranges exact for embedded/custom maps.
  const arrowWidthScale = fill && !strokeRangePx ? Math.max(0.65, Math.min(1, viewW / 600)) : 1;
  const minPx = baseMinPx * arrowWidthScale;
  const maxPx = baseMaxPx * arrowWidthScale;
  const clipMargin = fill ? 0 : MARGIN;
  const clipW = viewW - 2 * clipMargin;
  const clipH = viewH - 2 * clipMargin;

  type ZoneLayer = {
    zone: SyncZoneCode;
    feat: Feature;
    hasData: boolean;
    pathD: string;
  };

  const zoneLayers = useMemo(() => {
    const clickable = Boolean(onZoneClick);
    const layers: ZoneLayer[] = [];
    for (const feat of visibleFeatures) {
      const zone = (feat.properties as { zone: SyncZoneCode }).zone;
      const pathD = normPathD(pathGen(feat) ?? null);
      if (!pathD) continue;
      layers.push({
        zone,
        feat,
        hasData: zonesWithFlowData.has(zone),
        pathD,
      });
    }
    const hitWithData = layers
      .filter((l) => l.hasData)
      .sort((a, b) => geoArea(a.feat) - geoArea(b.feat));
    const hitWithoutData = clickable
      ? layers
          .filter((l) => !l.hasData)
          .sort((a, b) => geoArea(b.feat) - geoArea(a.feat))
      : [];
    return { visual: layers, hitWithData, hitWithoutData };
  }, [visibleFeatures, pathGen, zonesWithFlowData, onZoneClick]);

  const arrowDomain = Math.max(1,
    ...Object.entries(observedEdges).filter(([key]) => mode === "europe" || key.split("|").includes(focusZone))
      .flatMap(([, v]) => [v.forward?.mw ?? 0, v.reverse?.mw ?? 0]),
    ...(mode === "europe" ? europeBorders.map(b => europeBorderFlowEndpoints(b).value)
      : [...exportFlows, ...importFlows].map(f => f.value)));
  const barDomain = Math.max(mode === "europe" ? observedBarDomain : Math.max(1,
    observedZones[focusZone]?.export?.mw ?? 0, observedZones[focusZone]?.import?.mw ?? 0),
    ...(mode === "europe" ? Object.values(zoneTotals).flatMap(t => t ? [t.exportTotal, t.importTotal] : [])
      : [centerBarTotals?.exportTotal ?? exportFlows.reduce((sum, f) => sum + f.value, 0),
        centerBarTotals?.importTotal ?? importFlows.reduce((sum, f) => sum + f.value, 0)]));

  const arrowLandCaps = useMemo(() => Object.fromEntries([...visibleZones].map(zone => {
    const feature = zoneFeatureForZone(zone, zoneFeatureMap);
    const bounds = feature && pathGen.bounds(feature);
    const span = bounds ? Math.min(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) : Infinity;
    return [zone, Math.max(1.5, span / 14)];
  })) as Partial<Record<SyncZoneCode, number>>, [visibleZones, zoneFeatureMap, pathGen]);
  const linkWidth = (value: number, a: SyncZoneCode, b: SyncZoneCode) => Math.min(
    strokeForValue(value, [0, arrowDomain], minPx, maxPx), arrowLandCaps[a] ?? maxPx, arrowLandCaps[b] ?? maxPx);

  const rawPrepared = useMemo(() => {
    const edges: PreparedEdge[] = [];
    const expMap = new Map(exportFlows.map((f) => [f.counterpart, f.value]));
    const impMap = new Map(importFlows.map((f) => [f.counterpart, f.value]));

    if (mode === "zone") {
      const neighbors = new Set<SyncZoneCode>([...expMap.keys(), ...impMap.keys()]);
      const chosen: { counterpart: SyncZoneCode; direction: "export" | "import"; value: number }[] =
        [];
      for (const nb of neighbors) {
        const ev = expMap.get(nb);
        const iv = impMap.get(nb);
        if (ev !== undefined && iv !== undefined) {
          if (ev > iv) {
            if (shouldShowFlowArrowMw(ev)) {
              chosen.push({ counterpart: nb, direction: "export", value: ev });
            }
          } else if (iv > ev) {
            if (shouldShowFlowArrowMw(iv)) {
              chosen.push({ counterpart: nb, direction: "import", value: iv });
            }
          } else if (shouldShowFlowArrowMw(ev)) {
            chosen.push({ counterpart: nb, direction: "export", value: ev });
          }
        } else if (ev !== undefined && shouldShowFlowArrowMw(ev)) {
          chosen.push({ counterpart: nb, direction: "export", value: ev });
        } else if (iv !== undefined && shouldShowFlowArrowMw(iv)) {
          chosen.push({ counterpart: nb, direction: "import", value: iv });
        }
      }

      const focusPx = centroidPx[focusZone];
      let totalExport = 0;
      let totalImport = 0;
      for (const c of chosen) {
        if (c.direction === "export") totalExport += c.value;
        else totalImport += c.value;
      }

      for (const c of chosen) {
        const nbPx = centroidPx[c.counterpart];
        const focusFeat = zoneFeatureForZone(focusZone, zoneFeatureMap);
        const nbFeat = zoneFeatureForZone(c.counterpart, zoneFeatureMap);
        if (!focusPx || !nbPx || !focusFeat || !nbFeat) continue;

        const link = resolveFlowLinkWithOverride(
          focusFeat,
          nbFeat,
          projection,
          focusPx,
          nbPx,
          focusZone,
          c.counterpart,
          arrowLayout.overrides[pairKey(focusZone, c.counterpart)],
        );
        if (!link) continue;

        const { spinePx } = orientFlowLink(link, c.direction);
        const strokeWidth = svgRound(
          linkWidth(c.value, focusZone, c.counterpart),
          3,
        );
        edges.push({
          key: `${focusZone}-${c.counterpart}-${c.direction}`,
          zoneA: focusZone,
          zoneB: c.counterpart,
          direction: c.direction,
          value: c.value,
          valueAt: (c.direction === "export" ? exportFlows : importFlows).find((f) => f.counterpart === c.counterpart)?.valueAt,
          isStale: (c.direction === "export" ? exportFlows : importFlows).find((f) => f.counterpart === c.counterpart)?.isStale,
          // Keep each interconnector at its saved border position, oriented with the flow.
          spine: spinePx,
          strokeWidth,
          fillClass:
            c.direction === "export"
              ? FLOW_ARROW_EXPORT_FILL
              : FLOW_ARROW_IMPORT_FILL,
        });
      }
      return { edges, totalExport: centerBarTotals?.exportTotal ?? totalExport,
        totalImport: centerBarTotals?.importTotal ?? totalImport };
    }

    for (const border of europeBorders) {
      const { a, b } = border;
      const { from: fromZone, to: toZone, value } = europeBorderFlowEndpoints(border);
      if (!shouldShowFlowArrowMw(value)) continue;
      const direction = fromZone === a ? "export" : "import";
      const pxFrom = centroidPx[fromZone];
      const pxTo = centroidPx[toZone];
      const featFrom = zoneFeatureForZone(fromZone, zoneFeatureMap);
      const featTo = zoneFeatureForZone(toZone, zoneFeatureMap);
      if (!pxFrom || !pxTo || !featFrom || !featTo) continue;

      const link = resolveFlowLinkWithOverride(
        featFrom,
        featTo,
        projection,
        pxFrom,
        pxTo,
        fromZone,
        toZone,
        arrowLayout.overrides[pairKey(fromZone, toZone)],
      );
      if (!link) continue;

      const { spinePx } = orientFlowLink(link, "export");
      const strokeWidth = svgRound(
        linkWidth(value, fromZone, toZone),
        3,
      );
      edges.push({
        key: `${a}-${b}-${fromZone}-${toZone}`,
        zoneA: fromZone,
        zoneB: toZone,
        direction,
        value,
        spine: spinePx,
        strokeWidth,
        fillClass: EUROPE_ARROW_NEUTRAL_FILL,
        valueAt: border.valueAt,
        isStale: border.isStale,
      });
    }

    return { edges, totalExport: 0, totalImport: 0 };
  }, [
    mode,
    focusZone,
    exportFlows,
    importFlows,
    europeBorders,
    centroidPx,
    zoneFeatureMap,
    projection,
    minPx,
    maxPx,
    arrowLayout.overrides,
    centerBarTotals, arrowDomain, arrowLandCaps,
  ]);

  const maximumFlowLayout = useMemo(() => {
    const pairs: LandFlowLink[] = [];
    for (const [a, b] of uniqueSyncBorderPairs()) {
      if (mode === "zone" && a !== focusZone && b !== focusZone) continue;
      const pa = centroidPx[a], pb = centroidPx[b];
      const fa = zoneFeatureForZone(a, zoneFeatureMap), fb = zoneFeatureForZone(b, zoneFeatureMap);
      if (!pa || !pb || !fa || !fb) continue;
      const link = resolveFlowLinkWithOverride(fa, fb, projection, pa, pb, a, b, arrowLayout.overrides[pairKey(a, b)]);
      if (!link) continue;
      const forward = directionalPeak(a, b), reverse = directionalPeak(b, a);
      const matching = rawPrepared.edges.filter(e => pairKey(e.zoneA, e.zoneB) === pairKey(a, b));
      const liveWidths = matching.map(e => e.strokeWidth);
      const from = (e: PreparedEdge) => mode === "zone" && e.direction === "import" ? e.zoneB : e.zoneA;
      const liveForward = matching.filter(e => from(e) === a).map(e => e.strokeWidth);
      const liveReverse = matching.filter(e => from(e) === b).map(e => e.strokeWidth);
      if (forward > 0 || reverse > 0 || liveWidths.length) pairs.push({ key: pairKey(a, b), a, b,
        spine: [link.tailPx, link.tipPx],
        forwardWidth: Math.max(forward > 0 ? linkWidth(forward, a, b) : 0, ...liveForward, 0),
        reverseWidth: Math.max(reverse > 0 ? linkWidth(reverse, b, a) : 0, ...liveReverse, 0) });
    }
    return { pairs };
  }, [mode, focusZone, centroidPx, zoneFeatureMap, projection, arrowLayout.overrides, minPx, maxPx, arrowDomain, arrowLandCaps, rawPrepared.edges]);

  const barAnchorPx = useMemo(() => Object.fromEntries([...visibleZones].flatMap(zone => {
    const ll = landAnchorLonLat[zone], point = ll && projection(ll);
    return point ? [[zone, point]] : [];
  })) as Partial<Record<SyncZoneCode, [number, number]>>, [projection, visibleZones]);

  const zoneBarSizing = useMemo(() => {
    const feature = zoneFeatureForZone(focusZone, zoneFeatureMap);
    const bounds = feature ? pathGen.bounds(feature) : null;
    const scale = mode === "zone" && bounds ? Math.max(0.36, Math.min(1,
      (bounds[1][0] - bounds[0][0]) / 113,
      (bounds[1][1] - bounds[0][1]) / 143)) : 1;
    return { barW: CENTER_BAR_W * scale * 0.7, gap: CENTER_BAR_GAP * scale * 0.7,
      maxH: CENTER_BAR_MAX_H * scale * 0.7, baselineOffset: CENTER_BAR_BASELINE_OFF * scale * 0.7,
      compact: scale < 0.95 };
  }, [mode, focusZone, zoneFeatureMap, pathGen]);

  const barDataMissing = (zone: SyncZoneCode) => mode === "europe" ? !zoneTotals[zone]
    : !centerBarTotals && !exportFlows.length && !importFlows.length;
  const barLabelText = (zone: SyncZoneCode) => formatZoneCode(zone) + (barDataMissing(zone) ? " ?" : "");

  const centerBarLayout = useMemo(() => {
    const positions: Partial<Record<SyncZoneCode, [number, number]>> = {};
    const scales: Partial<Record<SyncZoneCode, number>> = {};
    const envelopes: Partial<Record<SyncZoneCode, FlowKeepout[]>> = {};
    if (!showCenterBars) return { positions, scales, envelopes };
    const zones = mode === "zone" ? (focusZone === "LU" ? [] : [focusZone]) : [...visibleZones].filter(z => z !== "LU");
    for (const zone of zones) {
      const anchor = barAnchorPx[zone], feature = zoneFeatureForZone(zone, zoneFeatureMap);
      if (!anchor || !feature) continue;
      const size = mode === "zone" ? zoneBarSizing : { barW: MINI_BAR_W, gap: 2, maxH: MINI_BAR_MAX_H, baselineOffset: 8 };
      const live = mode === "zone" ? { exportTotal: rawPrepared.totalExport, importTotal: rawPrepared.totalImport } : zoneTotals[zone];
      const hE = Math.max(8, size.maxH * Math.max(observedZones[zone]?.export?.mw ?? 0, live?.exportTotal ?? 0) / barDomain);
      const hI = Math.max(8, size.maxH * Math.max(observedZones[zone]?.import?.mw ?? 0, live?.importTotal ?? 0) / barDomain);
      const maxH = Math.max(hE, hI);
      let scale = 0.1;
      for (const candidate of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1]) {
        const halfW = (size.barW + size.gap / 2) * candidate + 0.65;
        const halfH = maxH * candidate / 2 + 0.65;
        const nw = projection.invert?.([anchor[0] - halfW, anchor[1] - halfH]);
        const se = projection.invert?.([anchor[0] + halfW, anchor[1] + halfH]);
        const inside = nw && se && flowRectangleInsideZone(Math.min(nw[0], se[0]), Math.min(nw[1], se[1]),
          Math.max(nw[0], se[0]), Math.max(nw[1], se[1]), feature);
        if (inside) { scale = candidate; break; }
      }
      const baseline = anchor[1] + maxH * scale / 2;
      positions[zone] = [anchor[0], baseline - size.baselineOffset * scale];
      scales[zone] = scale;
      const left = anchor[0] - (size.barW + size.gap / 2) * scale;
      const right = anchor[0] + size.gap / 2 * scale;
      // Reserve the complete pair envelope, including its middle: a single
      // nonzero bar stays centered here when its counterpart is zero.
      envelopes[zone] = [
        { left: left - 1.3, right: right + size.barW * scale + 1.3, top: baseline - maxH * scale - 1.3, bottom: baseline + 1.3 },
      ];
    }
    return { positions, scales, envelopes };
  }, [barAnchorPx, visibleZones, showCenterBars, mode, focusZone, zoneBarSizing, zoneFeatureMap, projection,
    barDomain, rawPrepared.totalExport, rawPrepared.totalImport, zoneTotals]);
  const centerBarPositions = centerBarLayout.positions;
  const focusBarScale = centerBarLayout.scales[focusZone] ?? 1;
  const focusBarSize = { ...zoneBarSizing, barW: zoneBarSizing.barW * focusBarScale,
    gap: zoneBarSizing.gap * focusBarScale, maxH: zoneBarSizing.maxH * focusBarScale,
    baselineOffset: zoneBarSizing.baselineOffset * focusBarScale,
    compact: zoneBarSizing.compact || focusBarScale < 0.95 };

  const fixedBarKeepouts = useMemo(() => Object.values(centerBarLayout.envelopes).flat(), [centerBarLayout.envelopes]);
  const routeOnLand = useMemo(() => {
    // Both routing passes query the same points on the same projection.
    // Keep exact results until the geometry/projection changes, with a memory cap.
    const checked = new Map<string, boolean>();
    return (zone: string, point: [number, number]) => {
      const key = `${zone}:${point[0]}:${point[1]}`;
      const cached = checked.get(key);
      if (cached !== undefined) return cached;
      const feature = zoneFeatureForZone(zone as SyncZoneCode, zoneFeatureMap);
      const onLand = Boolean(feature && [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]].every(offset => {
        const ll = projection.invert?.([point[0] + offset[0], point[1] + offset[1]]);
        return ll && pointInFeatureLonLat(ll[0], ll[1], feature);
      }));
      if (checked.size >= 32_768) checked.clear();
      checked.set(key, onLand);
      return onLand;
    };
  }, [zoneFeatureMap, projection]);
  const routingReady = showFlows && showCenterBars && viewportMeasured;
  const barSafeRoutes = useMemo(() => routingReady
    ? routeAroundFixedBars(maximumFlowLayout.pairs, fixedBarKeepouts, routeOnLand)
    : Object.fromEntries(maximumFlowLayout.pairs.map(p => [p.key, { spine: p.spine, widthScale: 1 }])),
  [maximumFlowLayout.pairs, fixedBarKeepouts, routeOnLand, routingReady]);
  const maximumRoutedEdges = useMemo(() => (showFlows ? maximumFlowLayout.pairs : []).flatMap(link => {
    const route = barSafeRoutes[link.key];
    if (!route) return [];
    return [{ key: link.key + ":forward", spine: route.spine, strokeWidth: Math.min(link.forwardWidth, Math.max(1.2, link.forwardWidth * route.widthScale)) },
      { key: link.key + ":reverse", spine: [...route.spine].reverse(), strokeWidth: Math.min(link.reverseWidth, Math.max(1.2, link.reverseWidth * route.widthScale)) }].filter(e => e.strokeWidth > 0);
  }), [maximumFlowLayout.pairs, barSafeRoutes, showFlows]);
  const fixedCaptionPositions = useMemo(() => placeFixedBarCaptions(Object.entries(centerBarLayout.envelopes).map(([key, rects]) => ({
    key, left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)),
    top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)),
    halfWidth: Math.max(9, barLabelText(key as SyncZoneCode).length * 2.5 + 2),
  })), maximumRoutedEdges, fixedBarKeepouts,
    { left: clipMargin, top: clipMargin, right: viewW - clipMargin, bottom: viewH - clipMargin }),
  [centerBarLayout.envelopes, maximumRoutedEdges, fixedBarKeepouts, clipMargin, viewW, viewH]);

  const completeRoutes = useMemo(() => {
    if (!routingReady) return barSafeRoutes;
    const captions: FlowKeepout[] = Object.entries(fixedCaptionPositions).map(([zone, [x, y]]) => {
      const width = Math.max(9, barLabelText(zone as SyncZoneCode).length * 2.5 + 2);
      return { left: x - width - 0.7, right: x + width + 0.7, top: y - 8.7, bottom: y + 3.7, kind: "caption" };
    });
    return routeAroundFixedBars(maximumFlowLayout.pairs, [...fixedBarKeepouts, ...captions], routeOnLand);
  }, [fixedCaptionPositions, maximumFlowLayout.pairs, fixedBarKeepouts, routeOnLand, routingReady, barSafeRoutes]);

  const prepared = useMemo(() => ({ ...rawPrepared, edges: placeFlowArrows(rawPrepared.edges.map(edge => {
    const route = completeRoutes[pairKey(edge.zoneA, edge.zoneB)];
    if (!route) return edge;
    const from = mode === "zone" && edge.direction === "import" ? edge.zoneB : edge.zoneA;
    const a = pairKey(edge.zoneA, edge.zoneB).split("|")[0];
    return { ...edge, spine: from === a ? route.spine : [...route.spine].reverse(),
      strokeWidth: Math.min(edge.strokeWidth, Math.max(1.2, edge.strokeWidth * route.widthScale)) };
  })) }), [rawPrepared, completeRoutes, mode]);

  // Visual arrows, animation clips and hit targets share the same shape. Keep
  // it across hover/zoom renders; only the actively widened arrow needs a new one.
  const arrowGeometry = useMemo(() => new Map(prepared.edges.map(edge => [edge.key, {
    normal: flowArrowPathD(edge.spine, flowArrowVisualWidth(edge.strokeWidth, false), FLOW_ARROW_STYLE, COMPACT_FLOW_HEAD),
    motion: edge.spine.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${svgRound(x)} ${svgRound(y)}`).join(" "),
  }])), [prepared.edges]);
  const exportByCounterpart = useMemo(() => new Map(exportFlows.map(f => [f.counterpart, f.value])), [exportFlows]);
  const flowValueLabels = useMemo(() => {
    if (!showFlowValues) return [];
    const labels = prepared.edges.flatMap(edge => {
      const start = edge.spine[0], end = edge.spine[edge.spine.length - 1];
      if (!start || !end) return [];
      const text = `${mode === "zone" ? `${zoneShort(edge.zoneB)} ` : ""}${formatDecimal(edge.value / 1000, 1, locale)} GW`;
      const width = text.length * 6 + 10;
      // Imports start in the neighboring country; exports end there. Put the
      // badge beyond that geographic endpoint rather than beside the shaft.
      const neighborAtStart = mode === "zone" && edge.direction === "import";
      const anchor = neighborAtStart ? start : end;
      const other = neighborAtStart ? end : start;
      const dx = anchor[0] - other[0], dy = anchor[1] - other[1];
      const length = Math.max(1, Math.hypot(dx, dy));
      return [{ key: edge.key, text, width, anchor,
        x: anchor[0] + dx / length * (width / 2 + 8),
        y: anchor[1] + dy / length * 20 }];
    });
    // Short connections cluster around Germany. Separate their badges while
    // keeping leader lines to the original arrow, including on narrow cards.
    for (let pass = 0; pass < 100; pass++) {
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i], b = labels[j];
        const ox = (a.width + b.width) / 2 + 5 - Math.abs(a.x - b.x);
        const oy = 23 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) {
          const shift = (ox / 2 + 0.5) * (a.x <= b.x ? -1 : 1);
          a.x += shift; b.x -= shift;
        } else {
          const shift = (oy / 2 + 0.5) * (a.y <= b.y ? -1 : 1);
          a.y += shift; b.y -= shift;
        }
      }
      for (const label of labels) {
        label.x = Math.max(label.width / 2 + 4, Math.min(viewW - label.width / 2 - 4, label.x));
        label.y = Math.max(12, Math.min(viewH - 12, label.y));
      }
    }
    return labels;
  }, [showFlowValues, prepared.edges, mode, locale, viewW, viewH]);
  const importByCounterpart = useMemo(() => new Map(importFlows.map(f => [f.counterpart, f.value])), [importFlows]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("measureLoad") !== "1") return;
    const svg = svgRef.current;
    if (!svg) return;
    svg.dataset.loadMapMountedMs ??= performance.now().toFixed(1);
    const metricReady = Boolean(metricConfig && metricDomain &&
      Object.values(zoneMetricValues ?? {}).some((value) => Number.isFinite(value)));
    const flowsReady = showFlows && prepared.edges.length > 0;
    if ((!metricReady || svg.dataset.loadMetricMs) && (!flowsReady || svg.dataset.loadFlowMs)) return;

    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const bounds = svg.getBoundingClientRect();
        if (!svg.isConnected || document.visibilityState !== "visible" ||
          bounds.width <= 0 || bounds.height <= 0 || bounds.bottom <= 0 || bounds.right <= 0 ||
          bounds.top >= window.innerHeight || bounds.left >= window.innerWidth ||
          getComputedStyle(svg).visibility === "hidden") return;
        // Opt-in diagnostics only: document navigation to two frames after the
        // real values/arrows rendered. Data loading and React state stay untouched.
        const elapsed = performance.now().toFixed(1);
        if (metricReady && !svg.dataset.loadMetricMs) {
          svg.dataset.loadMetricMs = elapsed;
          svg.dataset.loadMetricId = metricConfig!.id;
          svg.dataset.loadMetricCount = String(Object.values(zoneMetricValues ?? {})
            .filter((value) => Number.isFinite(value)).length);
        }
        const renderedArrowCount = svg.querySelectorAll("[data-flow-arrow-hit]").length;
        if (flowsReady && renderedArrowCount > 0 && !svg.dataset.loadFlowMs) {
          svg.dataset.loadFlowMs = elapsed;
          svg.dataset.loadArrowCount = String(renderedArrowCount);
        }
        svg.dataset.loadResources = JSON.stringify(performance.getEntriesByType("resource")
          .filter((entry) => /\/_next\/|zone-metrics|\/api\/entsoe\//.test(entry.name))
          .map((entry) => {
            const resource = entry as PerformanceResourceTiming;
            return { name: resource.name, start: Math.round(resource.startTime),
              duration: Math.round(resource.duration), transfer: resource.transferSize,
              encoded: resource.encodedBodySize };
          }));
        const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (navigation) svg.dataset.loadNavigation = JSON.stringify({
          type: navigation.type, responseStart: navigation.responseStart,
          responseEnd: navigation.responseEnd, domInteractive: navigation.domInteractive,
          domContentLoaded: navigation.domContentLoadedEventEnd, loadEnd: navigation.loadEventEnd,
          transfer: navigation.transferSize, encoded: navigation.encodedBodySize,
        });
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [metricConfig, metricDomain, zoneMetricValues, showFlows, prepared.edges]);

  const popupBarZone = showCenterBars ? (mode === "europe" ? hoveredEuropeSumZone : hoveredCenterSum ? focusZone : null) : null;
  const popupBarTotals = popupBarZone ? (mode === "europe" ? zoneTotals[popupBarZone] : barDataMissing(focusZone) ? null : { exportTotal: prepared.totalExport, importTotal: prepared.totalImport }) : null;
  const objectPopup = Boolean((hoveredFlowKey && showFlows) || popupBarZone);
  const hoverPopup = useMemo<{
    kind: "bars" | "flow" | "zone";
    title: string;
    route?: { from: string; to: string; value: string };
    rows: { label: string; value: string; color?: string; separated?: boolean }[];
    message?: string;
    warning?: boolean;
  } | null>(() => {
    if (popupBarZone) {
      const title = zoneLabel(popupBarZone, locale);
      if (!popupBarTotals) return { kind: "bars", title, rows: [], message: t("map.bfmMetricNoData") };
      return { kind: "bars", title, rows: [
        { label: t("figures.flowsExport"), value: formatMwWhole(popupBarTotals.exportTotal), color: "#B08A2E" },
        { label: t("figures.flowsImport"), value: formatMwWhole(popupBarTotals.importTotal), color: "#C43F82" },
        { label: t("figures.flowsNet"), value: formatMwWhole(popupBarTotals.exportTotal - popupBarTotals.importTotal), separated: true },
      ] };
    }
    if (hoveredFlowKey && showFlows) {
      const edge = prepared.edges.find(edge => edge.key === hoveredFlowKey);
      if (edge) {
        const flow = flowEdgeHoverPresentation(edge, mode, focusZone, exportByCounterpart, importByCounterpart, europeBorders);
        return { kind: "flow", title: `${zoneLabel(flow.fromZone, locale)} → ${zoneLabel(flow.toZone, locale)}`,
          route: { from: zoneLabel(flow.fromZone, locale), to: zoneLabel(flow.toZone, locale), value: formatMwWhole(Math.abs(flow.signedMw)) },
          rows: [], message: edge.isStale ? t("map.flowsDelayed") : undefined, warning: edge.isStale };
      }
    }
    if (!hoveredZone || !visibleZones.has(hoveredZone)) return null;
    const value = zoneMetricValues?.[hoveredZone];
    return { kind: "zone", title: zoneLabel(hoveredZone, locale), rows: metricConfig ? [{
      label: metricConfig.label,
      value: value != null && Number.isFinite(value) ? formatMetricValue(value, metricConfig.unit) : t("map.bfmMetricNoData"),
      color: hoverMetricColor ?? undefined,
    }] : [] };
  }, [popupBarZone, popupBarTotals, hoveredFlowKey, showFlows, prepared.edges, mode, focusZone,
    exportByCounterpart, importByCounterpart, europeBorders, hoveredZone, visibleZones,
    zoneMetricValues, metricConfig, hoverMetricColor, locale, t]);

  useEffect(() => {
    const point = popupPoint.current;
    const popup = popupRef.current;
    if (!point || !popup) return;
    popup.style.left = `${Math.max(8, Math.min(point.x + 16, point.width - popup.offsetWidth - 8))}px`;
    popup.style.top = `${Math.max(8, Math.min(point.y + 18, point.height - popup.offsetHeight - 8))}px`;
  }, [objectPopup, hoverPopup, popupBarZone]);

  const flowEdgesZOrder = useMemo(() => {
    const edges = [...prepared.edges];
    if (!hoveredFlowKey) return edges;
    const index = edges.findIndex((edge) => edge.key === hoveredFlowKey);
    if (index < 0) return edges;
    const [active] = edges.splice(index, 1);
    edges.push(active!);
    return edges;
  }, [prepared.edges, hoveredFlowKey]);

  const hasFlowHoverFocus = hoveredFlowKey != null;

  const europeHighlightZone = useMemo(() => {
    if (mode !== "europe") return null;
    return hoveredEuropeSumZone ?? hoveredZone;
  }, [mode, hoveredEuropeSumZone, hoveredZone]);

  const handleFlowPointerEnter = useCallback((key: string) => {
    if (panRef.current?.moved) return;
    setHoveredFlowKey(key);
    setHoveredZone(null);
    setHoveredEuropeSumZone(null);
    setHoveredCenterSum(false);
  }, []);

  const handleFlowPointerLeave = useCallback((e: React.PointerEvent<SVGPathElement>) => {
    const { clientX, clientY, currentTarget, relatedTarget } = e;
    if (
      relatedTarget instanceof Element &&
      relatedTarget !== currentTarget &&
      relatedTarget.closest("[data-flow-arrow-hit]")
    ) {
      return;
    }
    requestAnimationFrame(() => {
      const under = document.elementFromPoint(clientX, clientY);
      if (under instanceof Element && under.closest("[data-flow-arrow-hit]")) return;
      setHoveredFlowKey(null);
    });
  }, []);

  const handleSvgPointerLeave = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    const related = e.relatedTarget;
    if (related instanceof Node && e.currentTarget.contains(related)) return;
    setHoveredFlowKey(null);
    setHoveredZone(null);
    setHoveredEuropeSumZone(null);
    setHoveredCenterSum(false);
  }, []);

  const handleFlowClick = useCallback(
    (edge: PreparedEdge) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      onFlowClick?.(edge.zoneA, edge.zoneB);
    },
    [onFlowClick],
  );

  const handleCenterSumPointerEnter = useCallback(() => {
    setHoveredCenterSum(true);
    setHoveredFlowKey(null);
    setHoveredZone(null);
  }, []);

  const handleCenterSumPointerLeave = useCallback(() => {
    setHoveredCenterSum(false);
  }, []);

  const handleCenterSumClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onCenterSumClick?.();
  }, [onCenterSumClick]);

  const handleEuropeSumPointerEnter = useCallback((zone: SyncZoneCode) => {
    setHoveredEuropeSumZone(zone);
    setHoveredFlowKey(null);
    setHoveredZone(null);
  }, []);

  const handleEuropeSumPointerLeave = useCallback(() => {
    setHoveredEuropeSumZone(null);
  }, []);

  const focusPx = centerBarPositions[focusZone];

  const mapBackdropDimClass =
    mode === "zone" && hoveredCenterSum
      ? "opacity-35 transition-opacity duration-200 ease-out"
      : "opacity-100 transition-opacity duration-200 ease-out";

  const zoneCenterBarLayout = useMemo(() => {
    if (mode !== "zone" || focusZone === "LU" || !focusPx) return null;
    const tE = Math.max(0, prepared.totalExport);
    const tI = Math.max(0, prepared.totalImport);
    const missing = barDataMissing(focusZone);
    const showE = missing || tE > 0;
    const showI = missing || tI > 0;
    if (!showE && !showI) return null;
    const maxV = barDomain;
    const hE = showE ? svgRound(Math.max((missing ? 8 : 4) * focusBarScale, (tE / maxV) * focusBarSize.maxH)) : 0;
    const hI = showI ? svgRound(Math.max((missing ? 8 : 4) * focusBarScale, (tI / maxV) * focusBarSize.maxH)) : 0;
    const cx = focusPx[0];
    const baselineY = svgRound(barAnchorPx[focusZone]![1] + Math.max(hE, hI) / 2);
    const leftX = svgRound(cx - (showE && showI ? focusBarSize.barW + focusBarSize.gap / 2 : focusBarSize.barW / 2));
    const rightX = svgRound(cx + (showE && showI ? focusBarSize.gap / 2 : -focusBarSize.barW / 2));
    const centerHitPad = 8;
    const hitPathD = centerSumBarHitPathD({
      leftX,
      rightX,
      barW: focusBarSize.barW,
      baselineY,
      hE,
      hI,
      showE,
      showI,
      pad: centerHitPad,
      labelExtent: focusBarSize.compact ? 0 : 24,
    });
    return {
      tE,
      tI,
      showE,
      showI,
      hE,
      hI,
      cx,
      baselineY,
      leftX,
      rightX,
      hitPathD,
      exportCx: svgRound(leftX + focusBarSize.barW / 2),
      importCx: svgRound(rightX + focusBarSize.barW / 2),
    };
  }, [mode, focusPx, prepared.totalExport, prepared.totalImport, focusBarSize, barDomain, barAnchorPx]);

  const renderBarAssociation = (zone: SyncZoneCode, point: [number, number], baseline: number) => {
    const anchor = barAnchorPx[zone];
    if (!anchor) return null;
    const width = Math.max(9, barLabelText(zone).length * 2.5 + 2);
    const labelPosition = fixedCaptionPositions[zone] ?? [point[0], baseline + 12];
    const [labelX, labelY] = labelPosition;
    const ll = projection.invert?.(anchor);
    const feature = zoneFeatureForZone(zone, zoneFeatureMap);
    const ownership = ll && feature && pointInFeatureLonLat(ll[0], ll[1], feature) ? "own"
      : ll && fc.features.some(f => pointInFeatureLonLat(ll[0], ll[1], f)) ? "foreign" : "water";
    return <g data-flow-bar-association={zone} data-flow-bar-location={ownership}>
      <rect x={labelX - width} y={labelY - 8} width={width * 2} height={11} rx={2}
        fill={ZONE_MAP_COLORS.canvas} fillOpacity={0.88} />
      <text data-flow-bar-label={zone} data-flow-label-half-width={width} x={labelX} y={labelY} textAnchor="middle"
        fill="var(--fg-strong)" fontSize={8} fontWeight={600}>{barLabelText(zone)}</text>
    </g>;
  };

  const renderEuropeCenterBars = useCallback(() => {
    if (mode !== "europe") return null;
    const entries = [...visibleZones].filter(zone => zone !== "LU").map(zone => [zone, zoneTotals[zone] ?? { exportTotal: 0, importTotal: 0 }] as [SyncZoneCode, EuropeZoneTotals]);
    if (!entries.length) return null;
    const maxTotal = barDomain;
    return entries.map(([zone, totals]) => {
      const px = centerBarPositions[zone];
      if (!px) return null;
      const scale = centerBarLayout.scales[zone] ?? 1;
      const showE = !zoneTotals[zone] || totals.exportTotal > 0;
      const showI = !zoneTotals[zone] || totals.importTotal > 0;
      if (!showE && !showI) return null;
      const exH = showE
        ? Math.max(MINI_BAR_MAX_H * (totals.exportTotal / maxTotal), zoneTotals[zone] ? 4 : 8) * scale
        : 0;
      const imH = showI
        ? Math.max(MINI_BAR_MAX_H * (totals.importTotal / maxTotal), zoneTotals[zone] ? 4 : 8) * scale
        : 0;
      const left = px[0] - (showE && showI ? MINI_BAR_W + 1 : MINI_BAR_W / 2) * scale;
      const right = px[0] + (showE && showI ? 1 : -MINI_BAR_W / 2) * scale;
      const baseY = barAnchorPx[zone]![1] + Math.max(exH, imH) / 2;
      const isHovered = hoveredEuropeSumZone === zone;
      return (
        <g key={`mini-${zone}`} pointerEvents="none" data-flow-zone-group={zone}
          opacity={hoveredEuropeSumZone && !isHovered ? 0.35 : 1}
          style={{ transition: "opacity 160ms ease", filter: isHovered ? "drop-shadow(0 0 3px rgba(255,255,255,0.65))" : undefined }}>
          <title>{`${zoneLabel(zone, locale)}: ${zoneTotals[zone] ? `${formatMwWhole(totals.exportTotal)} / ${formatMwWhole(totals.importTotal)}` : t("map.bfmMetricNoData")}`}</title>
          {renderBarAssociation(zone, px, baseY)}
          {showE ? (
            <rect
              x={left}
              data-flow-bar-zone={zone}
              data-flow-land-anchor={barAnchorPx[zone]?.join(",")}
              data-flow-bar-state={zoneTotals[zone] ? (totals.exportTotal > 0 ? "value" : "zero") : "missing"}
              data-flow-bar-offset={Math.abs(baseY - Math.max(exH, imH) / 2 - barAnchorPx[zone]![1])}
              y={baseY - exH}
              width={MINI_BAR_W * scale}
              height={exH}
              rx={1}
              {...flowMiniBarStroke(isHovered)}
              className={FLOW_ARROW_EXPORT_FILL}
              {...(barDataMissing(zone) ? { stroke: "#9CA3AF", strokeWidth: 1 } : {})}
              {...(isHovered ? { stroke: "#F8FAFC", strokeWidth: 2, paintOrder: "stroke fill" as const } : {})}
              fillOpacity={totals.exportTotal > 0 ? (isHovered ? 1 : 0.9) : 0.12}
              style={{ transition: "stroke 160ms ease, stroke-width 160ms ease" }}
            />
          ) : null}
          {showI ? (
            <rect
              x={right}
              data-flow-bar-zone={zone}
              data-flow-land-anchor={barAnchorPx[zone]?.join(",")}
              data-flow-bar-state={zoneTotals[zone] ? (totals.importTotal > 0 ? "value" : "zero") : "missing"}
              data-flow-bar-offset={Math.abs(baseY - Math.max(exH, imH) / 2 - barAnchorPx[zone]![1])}
              y={baseY - imH}
              width={MINI_BAR_W * scale}
              height={imH}
              rx={1}
              {...flowMiniBarStroke(isHovered)}
              className={FLOW_ARROW_IMPORT_FILL}
              {...(barDataMissing(zone) ? { stroke: "#9CA3AF", strokeWidth: 1 } : {})}
              {...(isHovered ? { stroke: "#F8FAFC", strokeWidth: 2, paintOrder: "stroke fill" as const } : {})}
              fillOpacity={totals.importTotal > 0 ? (isHovered ? 1 : 0.9) : 0.12}
              style={{ transition: "stroke 160ms ease, stroke-width 160ms ease" }}
            />
          ) : null}
        </g>
      );
    });
  }, [mode, zoneTotals, visibleZones, barAnchorPx, locale, fixedCaptionPositions, centerBarPositions, centerBarLayout.scales, barDomain, hoveredEuropeSumZone]);

  const renderEuropeCenterBarHits = useCallback(() => {
    if (mode !== "europe") return null;
    const entries = [...visibleZones].filter(zone => zone !== "LU").map(zone => [zone, zoneTotals[zone] ?? { exportTotal: 0, importTotal: 0 }] as [SyncZoneCode, EuropeZoneTotals]);
    if (!entries.length) return null;
    const maxTotal = barDomain;
    const centerHitPad = 6;
    return entries.map(([zone, totals]) => {
      const px = centerBarPositions[zone];
      if (!px) return null;
      const scale = centerBarLayout.scales[zone] ?? 1;
      const showE = !zoneTotals[zone] || totals.exportTotal > 0;
      const showI = !zoneTotals[zone] || totals.importTotal > 0;
      if (!showE && !showI) return null;
      const exH = showE
        ? Math.max(MINI_BAR_MAX_H * (totals.exportTotal / maxTotal), zoneTotals[zone] ? 4 : 8) * scale
        : 0;
      const imH = showI
        ? Math.max(MINI_BAR_MAX_H * (totals.importTotal / maxTotal), zoneTotals[zone] ? 4 : 8) * scale
        : 0;
      const left = px[0] - (showE && showI ? MINI_BAR_W + 1 : MINI_BAR_W / 2) * scale;
      const right = px[0] + (showE && showI ? 1 : -MINI_BAR_W / 2) * scale;
      const baseY = barAnchorPx[zone]![1] + Math.max(exH, imH) / 2;
      const hitPathD = centerSumBarHitPathD({
        leftX: left,
        rightX: right,
        barW: MINI_BAR_W * scale,
        baselineY: baseY,
        hE: exH,
        hI: imH,
        showE,
        showI,
        pad: centerHitPad,
        labelExtent: centerHitPad,
      });
      return (
        <path
          key={`mini-hit-${zone}`}
          data-flow-sum-hit=""
          data-flow-sum-zone={zone}
          data-flow-tooltip-label={zoneLabel(zone, locale)}
          data-flow-export={zoneTotals[zone] ? totals.exportTotal : undefined}
          data-flow-import={zoneTotals[zone] ? totals.importTotal : undefined}
          role="img"
          tabIndex={0}
          aria-label={`${zoneLabel(zone, locale)}: ${zoneTotals[zone] ? centerSumHoverLabel(totals.exportTotal, totals.importTotal, t) : t("map.bfmMetricNoData")}`}
          aria-describedby={hoveredEuropeSumZone === zone ? popupId : undefined}
          onFocus={(event) => { focusPopupPoint(event); handleEuropeSumPointerEnter(zone); }}
          onBlur={handleEuropeSumPointerLeave}
          d={hitPathD}
          fill="white"
          fillOpacity={0.001}
          fillRule="nonzero"
          className="cursor-default outline-none"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={() => handleEuropeSumPointerEnter(zone)}
          onPointerLeave={handleEuropeSumPointerLeave}
        />
      );
    });
  }, [mode, zoneTotals, visibleZones, barAnchorPx, locale, fixedCaptionPositions, centerBarPositions, centerBarLayout.scales, barDomain, handleEuropeSumPointerEnter, handleEuropeSumPointerLeave, hoveredEuropeSumZone, popupId, focusPopupPoint, t]);

  const renderZoneCenterBars = () => {
    if (!zoneCenterBarLayout) return null;
    const {
      tE,
      tI,
      showE,
      showI,
      hE,
      hI,
      baselineY,
      leftX,
      rightX,
      exportCx,
      importCx,
    } = zoneCenterBarLayout;
    const sumInteractive = Boolean(onCenterSumClick);
    return (
      <Fragment>
        <g
          data-flow-zone-group={focusZone}
          className="pointer-events-none"
          role="img"
          aria-label={barDataMissing(focusZone) ? `${zoneLabel(focusZone, locale)}: ${t("map.bfmMetricNoData")}` : t("map.flowsCenterSumAria", {
            export: formatMwWhole(tE),
            import: formatMwWhole(tI),
            clickHint: sumInteractive ? t("map.flowsCenterSumClickHint") : "",
          })}
        >
          <title>
            {barDataMissing(focusZone) ? `${zoneLabel(focusZone, locale)}: ${t("map.bfmMetricNoData")}` : t("map.flowsCenterSumTitle", {
              export: formatMwWhole(tE),
              import: formatMwWhole(tI),
            })}
          </title>
          {renderBarAssociation(focusZone, focusPx!, baselineY)}
          {showE ? (
            <rect
              fillOpacity={tE > 0 ? 1 : 0.12}
              x={leftX}
              data-flow-bar-zone={focusZone}
              data-flow-land-anchor={barAnchorPx[focusZone]?.join(",")}
              data-flow-bar-state={exportFlows.length || importFlows.length || centerBarTotals ? "measured" : "missing"}
              data-flow-bar-offset={Math.abs(baselineY - Math.max(hE, hI) / 2 - barAnchorPx[focusZone]![1])}
              y={svgRound(baselineY - hE)}
              width={svgRound(focusBarSize.barW)}
              height={svgRound(hE)}
              rx={3.25}
              {...flowSumBarStroke(hoveredCenterSum)}
              {...(barDataMissing(focusZone) ? { stroke: "#9CA3AF", strokeWidth: 1 } : {})}
              {...(hoveredCenterSum ? { stroke: "#F8FAFC", strokeWidth: 2, paintOrder: "stroke fill" as const } : {})}
              className={FLOW_ARROW_EXPORT_FILL}
              style={{ transition: "stroke 160ms ease", filter: hoveredCenterSum ? "drop-shadow(0 0 3px rgba(255,255,255,0.65))" : undefined }}
            />
          ) : null}
          {showI ? (
            <rect
              fillOpacity={tI > 0 ? 1 : 0.12}
              x={rightX}
              data-flow-bar-zone={focusZone}
              data-flow-land-anchor={barAnchorPx[focusZone]?.join(",")}
              data-flow-bar-state={exportFlows.length || importFlows.length || centerBarTotals ? "measured" : "missing"}
              data-flow-bar-offset={Math.abs(baselineY - Math.max(hE, hI) / 2 - barAnchorPx[focusZone]![1])}
              y={svgRound(baselineY - hI)}
              width={svgRound(focusBarSize.barW)}
              height={svgRound(hI)}
              rx={3.25}
              {...flowSumBarStroke(hoveredCenterSum)}
              {...(barDataMissing(focusZone) ? { stroke: "#9CA3AF", strokeWidth: 1 } : {})}
              {...(hoveredCenterSum ? { stroke: "#F8FAFC", strokeWidth: 2, paintOrder: "stroke fill" as const } : {})}
              className={FLOW_ARROW_IMPORT_FILL}
              style={{ transition: "stroke 160ms ease", filter: hoveredCenterSum ? "drop-shadow(0 0 3px rgba(255,255,255,0.65))" : undefined }}
            />
          ) : null}
        </g>
        {zoneCenterBarLayout.hitPathD ? (
          <path
            data-flow-sum-hit=""
            data-flow-sum-zone={focusZone}
            data-flow-tooltip-label={zoneLabel(focusZone, locale)}
            data-flow-export={barDataMissing(focusZone) ? undefined : tE}
            data-flow-import={barDataMissing(focusZone) ? undefined : tI}
            d={zoneCenterBarLayout.hitPathD}
            fill="white"
            fillOpacity={0.001}
            fillRule="nonzero"
            className={`${sumInteractive ? "cursor-pointer" : "cursor-default"} outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-0 dark:focus-visible:ring-neutral-500`}
            role={sumInteractive ? "button" : "img"}
            tabIndex={0}
            aria-label={sumInteractive ? t("map.flowsCenterTimeseriesAria") : centerSumHoverLabel(tE, tI, t)}
            aria-describedby={hoveredCenterSum ? popupId : undefined}
            onFocus={(event) => { focusPopupPoint(event); handleCenterSumPointerEnter(); }}
            onBlur={handleCenterSumPointerLeave}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerEnter={handleCenterSumPointerEnter}
            onPointerLeave={handleCenterSumPointerLeave}
            onClick={handleCenterSumClick}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                handleCenterSumClick();
              }
            }}
          />
        ) : null}
      </Fragment>
    );
  };

  return (
    <div
      className={[
        className,
        "relative overflow-hidden",
        fill
          ? "relative flex h-full min-h-0 w-full min-w-0 flex-1 flex-col rounded-none"
          : "rounded-md",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        ref={mapFrameRef}
        className={fill ? "relative min-h-0 w-full min-w-0 flex-1" : "contents"}
      >
        <svg
          ref={svgRef}
          data-flow-projection={JSON.stringify({ scale: projection.scale(), translate: projection.translate(), center: projection.center(), rotate: projection.rotate() })}
          viewBox={`0 0 ${viewW} ${viewH}`}
          preserveAspectRatio={fill ? "none" : "xMidYMid meet"}
          className={[
            fill
              ? "absolute inset-0 block h-full w-full min-w-0 overflow-hidden"
              : "block h-auto max-h-[min(80vh,820px)] w-full overflow-hidden",
            "touch-none cursor-grab active:cursor-grabbing",
          ].join(" ")}
          role="img"
          aria-label={t("map.flowsMapAriaMain")}
          onPointerDown={handleSvgPointerDown}
          onPointerMoveCapture={updatePopupPoint}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerUp}
          onPointerLeave={handleSvgPointerLeave}
          onDoubleClick={resetView}
        >
          <defs>
            <clipPath id={`map-inner-${clipId}`}>
              <rect x={clipMargin} y={clipMargin} width={clipW} height={clipH} />
            </clipPath>
          </defs>
          <rect width={viewW} height={viewH} fill={ZONE_MAP_COLORS.canvas} />
          <g clipPath={`url(#map-inner-${clipId})`}>
            <g transform={mapTransform}>
            <g className={mapBackdropDimClass}>
            {(mode === "europe" || mapCountryFeatures.neighbor.length > 0) &&
              mapCountryFeatures.neighbor.map((feat, idx) => {
                const iso = (feat.properties as CountryOutlineProps).iso ?? String(idx);
                const pathD = normPathD(pathGen(feat) ?? null);
                if (!pathD) return null;
                return (
                  <path
                    key={`neighbor-${iso}`}
                    d={pathD}
                    fill={ZONE_MAP_COLORS.neighbor.fill}
                    stroke="none"
                    pointerEvents="none"
                  />
                );
              })}

            {zoneLayers.visual.map((layer) => {
              const isHover =
                hoveredZone === layer.zone &&
                (mode === "europe" || layer.hasData);
              const hoverable = mode === "europe" || layer.hasData;
              return (
                <path
                  key={`zone-fill-${layer.zone}`}
                  d={layer.pathD}
                  fill={zoneFillColor(
                    layer.zone,
                    mode,
                    focusZone,
                    isHover,
                    metricDomain,
                    metricPalette,
                    zoneMetricValues,
                  )}
                  stroke="none"
                  pointerEvents="none"
                  style={hoverable ? { transition: "fill 160ms ease" } : undefined}
                />
              );
            })}

            {zoneLayers.hitWithoutData.map((layer) => (
              <path
                key={`zone-hit-nodata-${layer.zone}`}
                d={layer.pathD}
                fill="transparent"
                stroke="none"
                pointerEvents="all"
                data-map-zone={layer.zone}
                className="cursor-pointer"
                onPointerEnter={() => handleZonePointerEnter(layer.zone)}
                onPointerLeave={handleZonePointerLeave}
              />
            ))}

            {zoneLayers.hitWithData.map((layer) => (
              <path
                key={`zone-hit-${layer.zone}`}
                d={layer.pathD}
                fill="transparent"
                stroke="none"
                pointerEvents="all"
                data-map-zone={onZoneClick ? layer.zone : undefined}
                className={onZoneClick ? "cursor-pointer" : undefined}
                onPointerEnter={() => handleZonePointerEnter(layer.zone)}
                onPointerLeave={handleZonePointerLeave}
              />
            ))}

            <g className="pointer-events-none" aria-hidden>
              {zoneLayers.visual.map((layer) => (
                <path
                  key={`zone-outline-${layer.zone}`}
                  d={layer.pathD}
                  fill="none"
                  stroke={ZONE_MAP_COLORS.outline}
                  strokeWidth={fill ? 0.95 : 0.85}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {hoveredZoneFeature ? (() => {
                const pathD = normPathD(pathGen(hoveredZoneFeature) ?? null);
                if (!pathD) return null;
                return (
                  <path
                    key={`zone-outline-hover-${hoveredZone}`}
                    d={pathD}
                    fill="none"
                    stroke={ZONE_MAP_COLORS.outlineHover}
                    strokeWidth={fill ? 2.5 : 2.1}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    style={{ transition: "stroke 160ms ease, stroke-width 160ms ease" }}
                  />
                );
              })() : null}
            </g>


            {showFlows ? (
              <>
                <g className="pointer-events-none" aria-hidden>
                  {flowEdgesZOrder.map((edge) => {
                    const isActive = hoveredFlowKey === edge.key;
                    const highlightZone = colorFlowsByFocusZone ? focusZone : europeHighlightZone;
                    const isRelated = mode === "zone" || edge.zoneA === highlightZone || edge.zoneB === highlightZone;
                    const isHighlighted = isActive || (highlightZone != null && isRelated) || mode === "zone";
                    const isDimmed = hasFlowHoverFocus ? !isActive : highlightZone != null && !isRelated;
                    const w = flowArrowVisualWidth(edge.strokeWidth, isActive);
                    const opacityClass = [
                      "transition-[opacity,fill] duration-150 ease-out",
                      isDimmed ? "opacity-55" : "opacity-95",
                    ].join(" ");
                    const pathD = isActive ? flowArrowPathD(edge.spine, w, FLOW_ARROW_STYLE, COMPACT_FLOW_HEAD) : arrowGeometry.get(edge.key)?.normal;
                    if (!pathD) return null;
                    const fillClass = edge.isStale ? "fill-neutral-500 dark:fill-neutral-400" : flowArrowFillClass(edge, mode, colorFlowsByFocusZone ? focusZone : europeHighlightZone);
                    const arrowOutline = {
                      stroke: "#F8FAFC",
                      strokeWidth: isActive ? 2.2 : 1.4,
                      paintOrder: "stroke fill" as const,
                    };
                    const motionClipId = `flow-motion-${clipId}-${edge.key}`;
                    return (
                      <g
                        key={`arrow-${edge.key}`}
                        className={opacityClass}
                        data-flow-arrow="" data-flow-width={edge.strokeWidth} data-flow-route={`${edge.zoneA}|${edge.zoneB}`}
                        data-flow-from={mode === "zone" && edge.direction === "import" ? edge.zoneB : edge.zoneA}
                        data-flow-to={mode === "zone" && edge.direction === "import" ? edge.zoneA : edge.zoneB}
                        data-flow-highlighted={isHighlighted ? "true" : "false"}
                      >
                        <path
                          d={pathD}
                          className={fillClass}
                          stroke={arrowOutline.stroke}
                          strokeWidth={arrowOutline.strokeWidth}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          strokeDasharray={edge.isStale ? "4 3" : undefined}
                          style={{
                            paintOrder: arrowOutline.paintOrder,
                            transition:
                              "stroke 160ms ease, stroke-width 160ms ease, fill 150ms ease",
                          }}
                        />
                        {!edge.isStale && edge.value > 0 ? (
                          <>
                            <defs>
                              <clipPath id={motionClipId}>
                                <path d={pathD} />
                              </clipPath>
                            </defs>
                            <path
                              data-flow-motion=""
                              // The prepared spine already runs from exporter to importer.
                              d={arrowGeometry.get(edge.key)?.motion}
                              className={[motionStyles.dots, isHighlighted ? motionStyles.focused : ""].filter(Boolean).join(" ")}
                              strokeWidth={Math.min(2.6, Math.max(1.4, w * 0.35))}
                              vectorEffect="non-scaling-stroke"
                              clipPath={`url(#${motionClipId})`}
                            />
                          </>
                        ) : null}
                      </g>
                    );
                  })}
                </g>
              </>
            ) : null}

            {showFlows && showFlowValues ? (
              <g className="pointer-events-none" data-flow-values="">
                {flowValueLabels.map(({ key, x, y, width, text, anchor }) => {
                  return <g key={key} data-flow-value={key}>
                    <line x1={anchor[0]} y1={anchor[1]} x2={x} y2={y} stroke="var(--fg-muted)" strokeWidth={0.7} />
                    <rect x={x - width / 2} y={y - 9} width={width} height={18} rx={4} fill="var(--bg-surface)" stroke="var(--border-default)" />
                    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill="var(--fg-strong)" fontSize={11} fontWeight={600}>{text}</text>
                  </g>;
                })}
              </g>
            ) : null}

            {showCenterBars && mode === "europe" ? renderEuropeCenterBars() : null}

            {showCenterBars && mode === "europe" ? renderEuropeCenterBarHits() : null}

            {showFlows ? (
              <g>
                {prepared.edges.map((edge) => {
                  const pathD = arrowGeometry.get(edge.key)?.normal;
                  if (!pathD) return null;
                  const hover = flowEdgeHoverPresentation(
                    edge,
                    mode,
                    focusZone,
                    exportByCounterpart,
                    importByCounterpart,
                    europeBorders,
                  );
                  const aria = t(hover.ariaKey, {
                    from: zoneLabel(hover.fromZone, locale),
                    to: zoneLabel(hover.toZone, locale),
                    mw: formatMwWhole(Math.abs(hover.signedMw)),
                  }) + (edge.valueAt ? ` · ${formatDeLocalDateTimeShort(edge.valueAt, locale)}` : "") + (edge.isStale ? ` · ${t("map.flowsDelayed")}` : "");
                  const clickable = Boolean(onFlowClick);
                  return (
                    <path
                      key={`arrow-hit-${edge.key}`}
                      data-flow-arrow-hit=""
                      d={pathD}
                      fill="transparent"
                      pointerEvents="fill"
                      className={
                        clickable
                          ? "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                          : undefined
                      }
                      role={clickable ? "button" : "img"}
                      tabIndex={0}
                      aria-label={aria}
                      aria-describedby={hoveredFlowKey === edge.key ? popupId : undefined}
                      onFocus={(event) => { focusPopupPoint(event); handleFlowPointerEnter(edge.key); }}
                      onBlur={() => setHoveredFlowKey(null)}
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerEnter={() => handleFlowPointerEnter(edge.key)}
                      onPointerLeave={handleFlowPointerLeave}
                      onClick={() => handleFlowClick(edge)}
                      onKeyDown={(e) => {
                        if (!clickable) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleFlowClick(edge);
                        }
                      }}
                    />
                  );
                })}
              </g>
            ) : null}

            {mode === "zone" || visibleZoneScope
              ? visibleFeatures.map((feat) => {
                  const zone = (feat.properties as { zone: SyncZoneCode }).zone;
                  if (showFlowValues && prepared.edges.some(edge => edge.zoneB === zone)) return null;
                  if (mode === "zone" && zone === focusZone) return null;
                  const px = centroidPx[zone];
                  if (!px) return null;
                  if (mode === "zone" && !neighborsForZone(focusZone).includes(zone)) return null;
                  return (
                    <text
                      key={`lbl-${zone}`}
                      x={px[0]}
                      y={px[1]}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="pointer-events-none select-none fill-gray-600 text-[10px] font-medium dark:fill-gray-400"
                    >
                      {zoneShort(zone)}
                    </text>
                  );
                })
              : null}
            </g>
            {showCenterBars && mode === "zone" ? renderZoneCenterBars() : null}
            </g>
          </g>
        </svg>
        {hoverPopup ? (
          <div
            ref={popupRef}
            id={popupId}
            role="tooltip"
            data-flow-tooltip={objectPopup ? "values" : "zone"}
            data-flow-tooltip-kind={hoverPopup.kind}
            className={`pointer-events-none absolute z-30 ${hoverPopup.route ? "w-64" : "w-52"} max-w-[calc(100%-1rem)] rounded-lg border border-neutral-200 bg-white/95 p-2.5 text-[11px] leading-snug text-neutral-800 shadow-lg backdrop-blur-md dark:border-neutral-600 dark:bg-neutral-950/95 dark:text-neutral-100`}
            style={popupPoint.current ? {
              left: Math.max(8, Math.min(popupPoint.current.x + 16, popupPoint.current.width - Math.min(hoverPopup.route ? 256 : 208, popupPoint.current.width - 16) - 8)),
              top: Math.max(8, Math.min(popupPoint.current.y + 18, popupPoint.current.height - (popupBarZone ? 124 : 88))),
            } : hoverLabelTopInset ? { top: hoverLabelTopInset } : undefined}
          >
            {hoverPopup.route ? (
              <div className="flex items-center gap-3">
              <div className="relative grid min-w-0 flex-1 gap-y-1 pl-5 font-semibold" aria-label={hoverPopup.title}>
                <span aria-hidden>{hoverPopup.route.from}</span>
                <span aria-hidden>{hoverPopup.route.to}</span>
                <span aria-hidden className="absolute bottom-[7px] left-0 top-[7px] w-3 rounded-l-sm border-y border-l border-neutral-400 text-neutral-400 dark:border-neutral-500 dark:text-neutral-500">
                  <svg className="absolute -bottom-[3px] -right-px size-1.5 overflow-visible" viewBox="0 0 6 6" fill="none">
                    <path d="M1 0.5 4 3 1 5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </div>
              <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{hoverPopup.route.value}</span>
              </div>
            ) : <div className="mb-1.5 font-semibold">{hoverPopup.title}</div>}
            {hoverPopup.rows.length ? <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 tabular-nums">
              {hoverPopup.rows.map((row, index) => <Fragment key={`${index}-${row.label}`}>
                <dt className={`flex min-w-0 items-center gap-2 ${row.separated ? "border-t border-neutral-500/20 pt-1.5" : ""}`}>
                  {row.color ? <span className="size-1.5 shrink-0 rounded-sm" style={{ backgroundColor: row.color }} aria-hidden /> : null}
                  <span className="min-w-0 break-words">{row.label}</span>
                </dt>
                <dd className={`text-right font-medium ${row.separated ? "border-t border-neutral-500/20 pt-1.5" : ""}`}>{row.value}</dd>
              </Fragment>)}
            </dl> : null}
            {hoverPopup.message ? <p className={hoverPopup.warning ? "mt-1.5 text-[10px] text-amber-700 dark:text-amber-300" : ""}>{hoverPopup.message}</p> : null}
          </div>
        ) : null}
        {legendPlacement === "overlay" && metricConfig && metricDomain && zoneMetricValues ? (
          <div className="pointer-events-none absolute bottom-2 right-2 z-10 max-w-[min(15rem,calc(100%-5rem))]">
            <BorderFlowsChoroplethLegend
              label={metricConfig.label}
              unit={metricConfig.unit}
              values={zoneMetricValues}
              palette={metricConfig.palette}
            />
          </div>
        ) : null}
        {onOpenSettings ? (
          <button
            type="button"
            title={t("map.settings")}
            aria-label={t("map.settings")}
            onClick={onOpenSettings}
            className={`absolute top-2.5 right-2.5 z-10 ${mapUi.mapControlBtn}`}
          >
            <Icon name="mapSettings" size={18} strokeWidth={1.75} />
          </button>
        ) : null}
        {viewTransform.k !== 1 || viewTransform.x !== 0 || viewTransform.y !== 0 ? (
          <button
            type="button"
            onClick={resetView}
            className="absolute left-2.5 top-2.5 z-10 rounded-full border border-neutral-200/80 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-neutral-700/80 dark:bg-neutral-950/90 dark:text-neutral-200 dark:hover:bg-neutral-900"
          >
            {t("map.flowsResetView")}
          </button>
        ) : null}
      </div>
      {legendPlacement === "below" && metricConfig && metricDomain && zoneMetricValues ? (
        <div className="shrink-0 border-t border-neutral-200 bg-[var(--bg-canvas)] px-3 py-2 dark:border-neutral-700">
          <BorderFlowsChoroplethLegend
            label={metricConfig.label}
            unit={metricConfig.unit}
            values={zoneMetricValues}
            palette={metricConfig.palette}
            className="mx-auto max-w-sm"
          />
        </div>
      ) : null}
    </div>
  );
}
