"use client";
import { useOperations } from "@/lib/i18n/use-operations";


import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { geoArea, geoCentroid, geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection } from "geojson";

import europeRegions from "@/figures/data/europe_zones_110m.json";
import { useTranslations } from "@/lib/i18n/locale-context";
import {
  buildZoneFeatureMap,
  flowArrowPathD,
  flowArrowVisualWidth,
  mercatorFitZoneFeatures,
  normPathD,
  orientFlowLink,
  strokeForValue,
  svgRound,
  zoneFeatureForZone,
} from "@/figures/border-flow-geometry";
import {
  BORDER_FLOW_ARROW_LAYOUT_PATH,
  downloadBorderFlowArrowLayout,
  loadBorderFlowArrowLayout,
  overrideFromAutoLink,
  pairKey,
  projectionInvertPxToLonLat,
  resolveFlowLinkWithOverride,
  type BorderFlowArrowOverride,
} from "@/lib/border-flow-arrow-layout";
import { formatZoneCode } from "@/lib/zone-labels";
import type { SyncZoneCode } from "@/lib/zone-labels";
import { ZONE_POINTS } from "@/lib/zone-registry.generated";
import { uniqueSyncBorderPairs } from "@/lib/physical-flows-aggregate";

const fc = europeRegions as FeatureCollection;

const MAP_W = 800;
const MARGIN = 8;
const FLOW_ARROW_STYLE = "shaft" as const;
const DUMMY_MW = 800;
const HANDLE_R = 7;

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 10;
const PAN_CLICK_THRESHOLD_PX = 5;

type ViewTransform = { x: number; y: number; k: number };
const IDENTITY_TRANSFORM: ViewTransform = { x: 0, y: 0, k: 1 };

const ZONE_MAP_COLORS = {
  default: { fill: "#e5e5e5", stroke: "#a3a3a3" },
  hover: { fill: "#d4d4d4", stroke: "#737373" },
  selected: { fill: "#c4c4c4", stroke: "#525252" },
  canvas: "#fafaf9",
  outline: "#a3a3a3",
} as const;

type PreparedEditorEdge = {
  key: string;
  zoneA: SyncZoneCode;
  zoneB: SyncZoneCode;
  spine: [number, number][];
  strokeWidth: number;
};

type DragHandle = "tail" | "tip";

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

/** Map content lives in a panned/zoomed group — invert viewTransform for projection.invert. */
function clientToMapPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  viewTransform: ViewTransform,
): [number, number] {
  const [x, y] = clientToSvgPoint(svg, clientX, clientY);
  return [
    (x - viewTransform.x) / viewTransform.k,
    (y - viewTransform.y) / viewTransform.k,
  ];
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

export function BorderFlowsArrowEditor() {
  const ops = useOperations();
  const t = useTranslations();
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mapFrameRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ w: MAP_W, h: MAP_W });
  const [viewTransform, setViewTransform] = useState<ViewTransform>(IDENTITY_TRANSFORM);
  const [overrides, setOverrides] = useState<Record<string, BorderFlowArrowOverride>>(() => {
    return { ...loadBorderFlowArrowLayout().overrides };
  });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const dragRef = useRef<{
    pointerId: number;
    handle: DragHandle;
    pairKey: string;
    zoneA: SyncZoneCode;
    zoneB: SyncZoneCode;
  } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTransform: ViewTransform;
    moved: boolean;
    captureActive: boolean;
  } | null>(null);

  const allPairs = useMemo(() => uniqueSyncBorderPairs(), []);
  const zoneFeatureMap = useMemo(() => buildZoneFeatureMap(fc.features), []);

  useEffect(() => {
    const node = mapFrameRef.current;
    if (!node) return;
    const update = () => {
      const { width, height } = node.getBoundingClientRect();
      if (width > 0 && height > 0) setViewportSize({ w: width, h: height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [mx, my] = clientToSvgPoint(svg, e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      setViewTransform((current) => {
        const newK = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.k * factor));
        return zoomTransformAt(current, mx, my, newK);
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const mapLayout = useMemo(() => {
    const viewW = Math.max(320, Math.round(viewportSize.w));
    const viewH = Math.max(240, Math.round(viewportSize.h));
    const framePad = 10;
    const features = [...fc.features].sort((a, b) => geoArea(a) - geoArea(b));
    const proj = geoMercator();
    mercatorFitZoneFeatures(proj, features, viewW, viewH, framePad, {
      padDeg: 0.3,
      extentPad: {
        top: Math.max(4, framePad * 0.35),
        bottom: framePad * 1.85,
        left: framePad,
        right: framePad,
      },
    });
    const path = geoPath(proj);
    const centroids: Partial<Record<SyncZoneCode, [number, number]>> = {};
    for (const feat of fc.features) {
      const zone = (feat.properties as { zone: SyncZoneCode }).zone;
      let lonLat: [number, number] | undefined;
      const c = geoCentroid(feat);
      if (Number.isFinite(c[0]) && Number.isFinite(c[1])) lonLat = [c[0]!, c[1]!];
      if (!lonLat) {
        const pt = ZONE_POINTS[zone];
        if (pt) lonLat = pt;
      }
      if (!lonLat) continue;
      const xy = proj(lonLat);
      if (xy) centroids[zone] = [svgRound(xy[0]), svgRound(xy[1])];
    }
    return { projection: proj, pathGen: path, centroidPx: centroids, viewW, viewH, framePad };
  }, [viewportSize.w, viewportSize.h]);

  const { projection, pathGen, centroidPx, viewW, viewH } = mapLayout;
  const mapTransform = `translate(${svgRound(viewTransform.x)}, ${svgRound(viewTransform.y)}) scale(${svgRound(viewTransform.k, 4)})`;

  const preparedEdges = useMemo(() => {
    const edges: PreparedEditorEdge[] = [];
    const strokeVals = allPairs.map(() => DUMMY_MW);
    for (const [zoneA, zoneB] of allPairs) {
      const pxA = centroidPx[zoneA];
      const pxB = centroidPx[zoneB];
      const featA = zoneFeatureForZone(zoneA, zoneFeatureMap);
      const featB = zoneFeatureForZone(zoneB, zoneFeatureMap);
      if (!pxA || !pxB || !featA || !featB) continue;
      const key = pairKey(zoneA, zoneB);
      const link = resolveFlowLinkWithOverride(
        featA,
        featB,
        projection,
        pxA,
        pxB,
        zoneA,
        zoneB,
        overrides[key],
      );
      if (!link) continue;
      const { spinePx } = orientFlowLink(link, "export");
      edges.push({
        key,
        zoneA,
        zoneB,
        spine: spinePx,
        strokeWidth: svgRound(strokeForValue(DUMMY_MW, strokeVals, 1.5, 6), 3),
      });
    }
    return edges;
  }, [allPairs, centroidPx, zoneFeatureMap, projection, overrides]);

  const flowEdgesZOrder = useMemo(() => {
    const edges = [...preparedEdges];
    const activeKey = hoveredKey ?? selectedKey;
    if (!activeKey) return edges;
    const index = edges.findIndex((e) => e.key === activeKey);
    if (index < 0) return edges;
    const [active] = edges.splice(index, 1);
    edges.push(active!);
    return edges;
  }, [preparedEdges, hoveredKey, selectedKey]);

  const selectedEdge = useMemo(
    () => preparedEdges.find((e) => e.key === selectedKey) ?? null,
    [preparedEdges, selectedKey],
  );

  const filteredPairs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allPairs;
    return allPairs.filter(([a, b]) => {
      const label = `${formatZoneCode(a)} ${formatZoneCode(b)} ${a} ${b}`.toLowerCase();
      return label.includes(q);
    });
  }, [allPairs, search]);

  const overrideCount = Object.keys(overrides).length;

  const ensureOverrideForPair = useCallback(
    (zoneA: SyncZoneCode, zoneB: SyncZoneCode): BorderFlowArrowOverride | null => {
      const key = pairKey(zoneA, zoneB);
      const existing = overrides[key];
      if (existing) return existing;
      const pxA = centroidPx[zoneA];
      const pxB = centroidPx[zoneB];
      const featA = zoneFeatureForZone(zoneA, zoneFeatureMap);
      const featB = zoneFeatureForZone(zoneB, zoneFeatureMap);
      if (!pxA || !pxB || !featA || !featB) return null;
      return overrideFromAutoLink(zoneA, zoneB, featA, featB, projection, pxA, pxB);
    },
    [overrides, centroidPx, zoneFeatureMap, projection],
  );

  const updateOverrideLonLat = useCallback(
    (key: string, zoneA: SyncZoneCode, zoneB: SyncZoneCode, handle: DragHandle, lonLat: [number, number]) => {
      setOverrides((prev) => {
        const base = prev[key] ?? ensureOverrideForPair(zoneA, zoneB);
        if (!base) return prev;
        const next: BorderFlowArrowOverride = { ...base };
        if (handle === "tail") next.tailLonLat = lonLat;
        else next.tipLonLat = lonLat;
        return { ...prev, [key]: next };
      });
    },
    [ensureOverrideForPair],
  );

  const handleSvgPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 || dragRef.current) return;
      const svg = svgRef.current;
      if (!svg) return;
      const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);
      panRef.current = {
        pointerId: e.pointerId,
        startX: x,
        startY: y,
        startTransform: viewTransform,
        moved: false,
        captureActive: false,
      };
    },
    [viewTransform],
  );

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragRef.current;
      const svg = svgRef.current;
      if (!svg) return;

      if (drag && drag.pointerId === e.pointerId) {
        const [x, y] = clientToMapPoint(svg, e.clientX, e.clientY, viewTransform);
        const inv = projectionInvertPxToLonLat(projection, [x, y]);
        if (inv) updateOverrideLonLat(drag.pairKey, drag.zoneA, drag.zoneB, drag.handle, inv);
        return;
      }

      const pan = panRef.current;
      if (!pan || pan.pointerId !== e.pointerId) return;
      const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);
      const dx = x - pan.startX;
      const dy = y - pan.startY;
      if (!pan.moved && Math.hypot(dx, dy) < PAN_CLICK_THRESHOLD_PX / pan.startTransform.k) return;
      if (!pan.moved) {
        pan.moved = true;
        svg.setPointerCapture(e.pointerId);
        pan.captureActive = true;
      }
      setViewTransform({
        ...pan.startTransform,
        x: pan.startTransform.x + dx,
        y: pan.startTransform.y + dy,
      });
    },
    [projection, updateOverrideLonLat, viewTransform],
  );

  const endPointer = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      svgRef.current?.releasePointerCapture(e.pointerId);
    }
    const pan = panRef.current;
    if (pan && pan.pointerId === e.pointerId) {
      if (pan.captureActive) svgRef.current?.releasePointerCapture(e.pointerId);
      panRef.current = null;
    }
  }, []);

  const startHandleDrag = useCallback(
    (
      e: React.PointerEvent,
      edge: PreparedEditorEdge,
      handle: DragHandle,
    ) => {
      e.stopPropagation();
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      panRef.current = null;
      if (!overrides[edge.key]) {
        const auto = ensureOverrideForPair(edge.zoneA, edge.zoneB);
        if (auto) setOverrides((prev) => ({ ...prev, [edge.key]: auto }));
      }
      dragRef.current = {
        pointerId: e.pointerId,
        handle,
        pairKey: edge.key,
        zoneA: edge.zoneA,
        zoneB: edge.zoneB,
      };
      svg.setPointerCapture(e.pointerId);
      setSelectedKey(edge.key);
    },
    [ensureOverrideForPair, overrides],
  );

  const bootstrapAll = useCallback(() => {
    const next: Record<string, BorderFlowArrowOverride> = {};
    for (const [zoneA, zoneB] of allPairs) {
      const pxA = centroidPx[zoneA];
      const pxB = centroidPx[zoneB];
      const featA = zoneFeatureForZone(zoneA, zoneFeatureMap);
      const featB = zoneFeatureForZone(zoneB, zoneFeatureMap);
      if (!pxA || !pxB || !featA || !featB) continue;
      const o = overrideFromAutoLink(zoneA, zoneB, featA, featB, projection, pxA, pxB);
      if (o) next[pairKey(zoneA, zoneB)] = o;
    }
    setOverrides(next);
  }, [allPairs, centroidPx, zoneFeatureMap, projection]);

  const resetSelected = useCallback(() => {
    if (!selectedKey) return;
    setOverrides((prev) => {
      const copy = { ...prev };
      delete copy[selectedKey];
      return copy;
    });
  }, [selectedKey]);

  const resetAll = useCallback(() => setOverrides({}), []);

  const importLayoutFile = useCallback((file: File) => {
    void file.text().then((text) => {
      try {
        const parsed = JSON.parse(text) as { overrides?: Record<string, BorderFlowArrowOverride> };
        if (parsed.overrides && typeof parsed.overrides === "object") {
          setOverrides(parsed.overrides);
        }
      } catch {
        // ignore invalid JSON
      }
    });
  }, []);

  const selectedHandlePx = useMemo(() => {
    if (!selectedEdge) return null;
    const o = overrides[selectedEdge.key] ?? ensureOverrideForPair(selectedEdge.zoneA, selectedEdge.zoneB);
    if (!o) return null;
    const tail = projection(o.tailLonLat);
    const tip = projection(o.tipLonLat);
    if (!tail || !tip) return null;
    return { tail: tail as [number, number], tip: tip as [number, number] };
  }, [selectedEdge, overrides, ensureOverrideForPair, projection]);

  const hasFlowHoverFocus = hoveredKey != null || selectedKey != null;

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden">
      <div ref={mapFrameRef} className="relative min-h-0 min-w-0 flex-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          preserveAspectRatio="none"
          className="absolute inset-0 block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onDoubleClick={() => setViewTransform(IDENTITY_TRANSFORM)}
        >
          <rect width={viewW} height={viewH} fill={ZONE_MAP_COLORS.canvas} />
          <g transform={mapTransform}>
            {fc.features.map((feat) => {
              const zone = (feat.properties as { zone: SyncZoneCode }).zone;
              const pathD = normPathD(pathGen(feat) ?? null);
              if (!pathD) return null;
              const isSelected =
                selectedEdge &&
                (zone === selectedEdge.zoneA || zone === selectedEdge.zoneB);
              return (
                <path
                  key={`zone-${zone}`}
                  d={pathD}
                  fill={isSelected ? ZONE_MAP_COLORS.selected.fill : ZONE_MAP_COLORS.default.fill}
                  stroke={ZONE_MAP_COLORS.outline}
                  strokeWidth={0.85}
                  pointerEvents="none"
                />
              );
            })}

            <g className="pointer-events-none" aria-hidden>
              {flowEdgesZOrder.map((edge) => {
                const isActive = edge.key === hoveredKey || edge.key === selectedKey;
                const w = flowArrowVisualWidth(edge.strokeWidth, isActive);
                const pathD = flowArrowPathD(edge.spine, w, FLOW_ARROW_STYLE);
                if (!pathD) return null;
                return (
                  <path
                    key={`arrow-${edge.key}`}
                    d={pathD}
                    className={[
                      "fill-emerald-600 dark:fill-emerald-500",
                      "transition-[opacity] duration-150 ease-out",
                      hasFlowHoverFocus && !isActive ? "opacity-45" : "opacity-90",
                    ].join(" ")}
                  />
                );
              })}
            </g>

            <g>
              {flowEdgesZOrder.map((edge) => {
                const isActive = edge.key === hoveredKey || edge.key === selectedKey;
                const w = flowArrowVisualWidth(edge.strokeWidth, isActive);
                const pathD = flowArrowPathD(edge.spine, w, FLOW_ARROW_STYLE);
                if (!pathD) return null;
                return (
                  <path
                    key={`hit-${edge.key}`}
                    d={pathD}
                    fill="transparent"
                    className="cursor-pointer"
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerEnter={() => setHoveredKey(edge.key)}
                    onPointerLeave={() => setHoveredKey((k) => (k === edge.key ? null : k))}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedKey(edge.key);
                    }}
                  />
                );
              })}
            </g>

            {selectedEdge && selectedHandlePx ? (
              <g>
                <circle
                  cx={selectedHandlePx.tail[0]}
                  cy={selectedHandlePx.tail[1]}
                  r={HANDLE_R}
                  className="cursor-grab fill-emerald-600 stroke-white stroke-[2] dark:fill-emerald-500"
                  onPointerDown={(e) => startHandleDrag(e, selectedEdge, "tail")}
                />
                <circle
                  cx={selectedHandlePx.tip[0]}
                  cy={selectedHandlePx.tip[1]}
                  r={HANDLE_R}
                  className="cursor-grab fill-amber-600 stroke-white stroke-[2] dark:fill-amber-500"
                  onPointerDown={(e) => startHandleDrag(e, selectedEdge, "tip")}
                />
              </g>
            ) : null}
          </g>
        </svg>
      </div>

      <aside className="flex w-72 shrink-0 flex-col border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950">
        <div className="border-b border-neutral-200 p-3 dark:border-neutral-800">
          <h1 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_93b137446f9f")}</h1>
          <p className="mt-1 text-xs text-neutral-500">
            {overrideCount}/{allPairs.length}{ops("copy_e056038358e1")}</p>
          <Link
            href="/europe-flows"
            className="mt-2 inline-block text-xs text-neutral-600 underline hover:text-neutral-900 dark:text-neutral-400"
          >
            ← {t("statistics.backToMap")}
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-neutral-200 p-2 dark:border-neutral-800">
          <button
            type="button"
            className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-600 dark:hover:bg-neutral-900"
            onClick={() => downloadBorderFlowArrowLayout(overrides)}
          >{ops("copy_259d0572ebac")}</button>
          <button
            type="button"
            className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-600 dark:hover:bg-neutral-900"
            onClick={() => fileInputRef.current?.click()}
          >{ops("copy_1df38cc7b8b6")}</button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importLayoutFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-600 dark:hover:bg-neutral-900"
            onClick={bootstrapAll}
          >{ops("copy_727859bd7bf8")}</button>
          <button
            type="button"
            className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-600 dark:hover:bg-neutral-900"
            onClick={resetSelected}
            disabled={!selectedKey}
          >{ops("copy_08b2f25c2ce6")}</button>
          <button
            type="button"
            className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-600 dark:hover:bg-neutral-900"
            onClick={resetAll}
          >{ops("copy_cf24a33cc260")}</button>
        </div>

        <p className="border-b border-neutral-200 px-3 py-2 text-[10px] leading-snug text-neutral-500 dark:border-neutral-800">{ops("copy_1a13143c3c37")}{" "}
          <code className="text-neutral-700 dark:text-neutral-300">{BORDER_FLOW_ARROW_LAYOUT_PATH}</code>{" "}{ops("copy_e7ce7e20772c")}</p>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={ops("copy_f106c3353b3d")}
          className="m-2 rounded border border-neutral-300 bg-white px-2 py-1.5 text-xs dark:border-neutral-600 dark:bg-neutral-900"
        />

        <ul className="min-h-0 flex-1 overflow-y-auto p-2 text-xs">
          {filteredPairs.map(([a, b]) => {
            const key = pairKey(a, b);
            const active = key === selectedKey;
            const customized = Boolean(overrides[key]);
            return (
              <li key={key}>
                <button
                  type="button"
                  className={[
                    "w-full rounded px-2 py-1.5 text-left",
                    active
                      ? "bg-neutral-200 dark:bg-neutral-800"
                      : "hover:bg-neutral-100 dark:hover:bg-neutral-900",
                  ].join(" ")}
                  onClick={() => setSelectedKey(key)}
                >
                  <span className="font-medium">
                    {formatZoneCode(a)} ↔ {formatZoneCode(b)}
                  </span>
                  {customized ? (
                    <span className="ml-1 text-emerald-600 dark:text-emerald-400">•</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
