"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";

import { applyLocalizedBasemapLabels, isVectorCartoBasemapStyle } from "@/lib/basemap-german-labels";
import { initialPgmWebMapStyleId, type PgmWebMapStyleId } from "@/figures/power-grid-config";
import { pgmMapUiTheme } from "@/figures/map-ui-theme";
import { fetchGridRelease, getGridDataBaseUrl } from "@/lib/grid-data";
import { ensurePmtilesProtocol } from "@/lib/power-map-protocol";
import { getPowerPmtilesUrl } from "@/lib/power-pmtiles-url";
import { POWER_AT_LEAST_220_KV_FILTER, POWER_LINE_GEOMETRY_FILTER, buildActiveNetworkFilter } from "@/lib/power-map-line-style";
import type { RedispatchPlantAggregate } from "@/lib/redispatch-plant-match";

import { formatEnergyMwh, formatPowerMwRounded } from "@/lib/i18n/format";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";

import "maplibre-gl/dist/maplibre-gl.css";

const MAP_STYLES: Record<PgmWebMapStyleId, string> = {
  positron: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  voyager: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  satellite: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  hybrid: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};

const SOURCE_ID = "redispatch-plants";
const LAYER_ID = "redispatch-plants-symbols";
const HALO_ID = "redispatch-plants-halo";
const RING_ID = "redispatch-plants-ring";
const TRIANGLE_ICON_SIZE = 48;
// Germany including offshore plants, with room to inspect cross-border connections.
const REDISPATCH_REGION: maplibregl.LngLatBoundsLike = [[2.5, 46], [19, 56.5]];
const GERMANY: maplibregl.LngLatBoundsLike = [[5.85, 47.25], [15.05, 55.15]];

async function addTransmissionGrid(map: maplibregl.Map, dark: boolean, signal: AbortSignal) {
  const release = getGridDataBaseUrl() ? await fetchGridRelease(signal) : undefined;
  if (signal.aborted) return;
  ensurePmtilesProtocol(release);
  map.addSource("redispatch-grid", {
    type: "vector",
    url: `pmtiles://${release?.tile_url ?? getPowerPmtilesUrl()}`,
    attribution: release
      ? `<a href="${getGridDataBaseUrl()}/sources.json" target="_blank" rel="noopener">PowerMonitor Grid</a>`
      : '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  const before = map.getStyle().layers?.find(layer => layer.type === "symbol")?.id ?? HALO_ID;
  for (const sourceLayer of ["lines_hv_plus", "lines_hv", "lines_hvdc"]) {
    map.addLayer({
      id: `redispatch-${sourceLayer}`, type: "line", source: "redispatch-grid", "source-layer": sourceLayer,
      filter: ["all", buildActiveNetworkFilter(release?.release_id),
        sourceLayer === "lines_hv_plus" ? POWER_LINE_GEOMETRY_FILTER : POWER_AT_LEAST_220_KV_FILTER],
      paint: {
        "line-color": dark ? "#b2b8be" : "#636b73",
        "line-opacity": 0.55,
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 9, 1.4, 14, 2],
      },
    }, before);
  }
}

/** Same semantic colours as the dashboard deltas. */
export const REDISPATCH_COLORS = { increase: "#059669", decrease: "#dc2626", mixed: "#ca8a04" } as const;

const TRIANGLE_ICONS = [
  { id: "redispatch-tri-up", color: REDISPATCH_COLORS.increase, direction: "up" as const },
  { id: "redispatch-tri-down", color: REDISPATCH_COLORS.decrease, direction: "down" as const },
  { id: "redispatch-tri-mixed", color: REDISPATCH_COLORS.mixed, direction: "up" as const },
];

export type RedispatchMapProps = {
  aggregates: RedispatchPlantAggregate[];
  className?: string;
  layout?: "default" | "fill";
  /** Fit all plants (day change); off for hour changes. */
  fitBounds?: boolean;
  /** Plant highlighted from outside (list hover). */
  hoveredPlant?: string | null;
  /** Plant selected from outside (list click) — the map flies there and opens its card. */
  selectedPlant?: string | null;
  onHoverPlant?: (plantName: string | null) => void;
  onSelectPlant?: (plantName: string | null) => void;
  onOpenInGrid?: (plant: RedispatchPlantAggregate) => void;
};

function aggregatesToGeoJSON(aggregates: RedispatchPlantAggregate[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: aggregates.map((a) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [a.lon, a.lat] },
      properties: {
        key: a.plantName,
        plantName: a.plantName,
        eventCount: a.eventCount,
        totalMwh: a.totalMwh,
        increaseMwh: a.increaseMwh,
        decreaseMwh: a.decreaseMwh,
        netDirection: a.netDirection,
        metric: a.metric ?? "mwh",
      },
    })),
  };
}

function directionLabel(netDirection: string, locale: SupportedLocale): string {
  if (netDirection === "increase") return translate("map.redispatchDirectionIncrease", locale);
  if (netDirection === "decrease") return translate("map.redispatchDirectionDecrease", locale);
  return translate("map.redispatchDirectionMixed", locale);
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function formatValue(v: number, metric: "mwh" | "mw" | undefined): string {
  return metric === "mw" ? formatPowerMwRounded(v) : formatEnergyMwh(v);
}

function createTriangleImageData(size: number, fill: string, direction: "up" | "down"): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  const pad = 4;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = fill;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (direction === "up") {
    ctx.moveTo(size / 2, pad);
    ctx.lineTo(size - pad, size - pad);
    ctx.lineTo(pad, size - pad);
  } else {
    ctx.moveTo(pad, pad);
    ctx.lineTo(size - pad, pad);
    ctx.lineTo(size / 2, size - pad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  return ctx.getImageData(0, 0, size, size);
}

function loadTriangleImages(map: maplibregl.Map): void {
  for (const spec of TRIANGLE_ICONS) {
    if (!map.hasImage(spec.id)) {
      map.addImage(spec.id, createTriangleImageData(TRIANGLE_ICON_SIZE, spec.color, spec.direction), { pixelRatio: 2 });
    }
  }
}

/** Triangle scale by reported MW, relative to the largest plant of the hour. */
function sizeStops(maxMw: number): [number, number][] {
  return [[0, 0.45], [maxMw * 0.1, 0.65], [maxMw * 0.5, 0.95], [maxMw, 1.35]];
}

function iconSizeExpression(maxMw: number): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], ["get", "totalMwh"], ...sizeStops(maxMw).flat()] as maplibregl.ExpressionSpecification;
}

/** Halo radius in px ≈ half the drawn triangle plus a margin. */
function haloRadiusExpression(maxMw: number, extra: number): maplibregl.ExpressionSpecification {
  const half = TRIANGLE_ICON_SIZE / 2 / 2;
  return ["interpolate", ["linear"], ["get", "totalMwh"],
    ...sizeStops(maxMw).flatMap(([mw, scale]) => [mw, half * scale + extra])] as maplibregl.ExpressionSpecification;
}

const DIRECTION_COLOR: maplibregl.ExpressionSpecification = ["match", ["get", "netDirection"],
  "increase", REDISPATCH_COLORS.increase, "decrease", REDISPATCH_COLORS.decrease, REDISPATCH_COLORS.mixed];

function popupHtml(a: RedispatchPlantAggregate, locale: SupportedLocale, gridLabel: string | null): string {
  const color = REDISPATCH_COLORS[a.netDirection];
  const measures = translate(a.eventCount === 1 ? "map.redispatchPopupMeasure" : "map.redispatchPopupMeasures", locale);
  const both = a.increaseMwh > 0.5 && a.decreaseMwh > 0.5
    ? `<div class="redispatch-popup-sub">↑ ${formatValue(a.increaseMwh, a.metric)} · ↓ ${formatValue(a.decreaseMwh, a.metric)}</div>` : "";
  const button = gridLabel ? `<button type="button" class="redispatch-popup-link" data-redispatch-grid>${escapeHtml(gridLabel)} →</button>` : "";
  return `<div class="redispatch-popup-body">
    <div class="redispatch-popup-title">${escapeHtml(a.plantName)}</div>
    <div class="redispatch-popup-main"><span style="color:${color};font-weight:600">${directionLabel(a.netDirection, locale)}</span>
      <strong>${formatValue(a.totalMwh, a.metric)}</strong> · ${a.eventCount} ${measures}</div>
    ${both}${button}
  </div>`;
}

export function RedispatchMap({
  aggregates,
  className = "",
  layout = "default",
  fitBounds = false,
  hoveredPlant = null,
  selectedPlant = null,
  onHoverPlant,
  onSelectPlant,
  onOpenInGrid,
}: RedispatchMapProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const tooltipRef = useRef<maplibregl.Popup | null>(null);
  const cardRef = useRef<maplibregl.Popup | null>(null);
  const [styleId] = useState<PgmWebMapStyleId>(() => initialPgmWebMapStyleId());
  const [ready, setReady] = useState(false);
  const [mapHover, setMapHover] = useState<string | null>(null);
  const gridLabel = t("map.redispatchShowInGrid");
  const latest = useRef({ aggregates, locale, onHoverPlant, onSelectPlant, onOpenInGrid, gridLabel });
  // Map event handlers are registered once; they read the latest props from here.
  useLayoutEffect(() => {
    latest.current = { aggregates, locale, onHoverPlant, onSelectPlant, onOpenInGrid, gridLabel };
  });

  const geojson = useMemo(() => aggregatesToGeoJSON(aggregates), [aggregates]);
  const maxMw = useMemo(() => Math.max(1, ...aggregates.map((a) => a.totalMwh)), [aggregates]);
  const mapUiTheme = pgmMapUiTheme(styleId);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !isVectorCartoBasemapStyle(styleId)) return;
    applyLocalizedBasemapLabels(map, locale);
  }, [locale, ready, styleId]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES[styleId] ?? MAP_STYLES.positron,
      bounds: GERMANY,
      fitBoundsOptions: { padding: 20 },
      maxBounds: REDISPATCH_REGION,
      renderWorldCopies: false,
      maxPitch: 0,
      dragRotate: false,
      attributionControl: { compact: true },
      trackResize: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    const gridRequest = new AbortController();
    // Toolbar and responsive layout changes resize the map independently of
    // the browser window; keep the canvas dimensions in sync with its card.
    const resizeObserver = new ResizeObserver(() => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      map.resize();
      map.jumpTo({ center, zoom });
    });
    resizeObserver.observe(containerRef.current);
    tooltipRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: "redispatch-tooltip", maxWidth: "240px" });
    cardRef.current = new maplibregl.Popup({ closeButton: true, closeOnClick: false, offset: 16, className: "redispatch-popup", maxWidth: "280px" });
    cardRef.current.on("close", () => latest.current.onSelectPlant?.(null));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      if (isVectorCartoBasemapStyle(styleId)) applyLocalizedBasemapLabels(map, latest.current.locale);
      loadTriangleImages(map);
      map.addSource(SOURCE_ID, { type: "geojson", data: aggregatesToGeoJSON(latest.current.aggregates), promoteId: "key" });
      map.addLayer({
        id: HALO_ID, type: "circle", source: SOURCE_ID,
        paint: {
          "circle-color": DIRECTION_COLOR,
          "circle-radius": haloRadiusExpression(1, 6),
          "circle-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.3,
            ["boolean", ["feature-state", "hover"], false], 0.22, 0],
          "circle-blur": 0.35,
        },
      });
      // Smooth hover/selection fade (not part of the typed layer literal).
      map.setPaintProperty(HALO_ID, "circle-opacity-transition", { duration: 180, delay: 0 });
      map.addLayer({
        id: RING_ID, type: "circle", source: SOURCE_ID, filter: ["==", ["get", "key"], ""],
        paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 12, "circle-stroke-width": 2,
          "circle-stroke-color": DIRECTION_COLOR, "circle-stroke-opacity": 0.8 },
      });
      map.addLayer({
        id: LAYER_ID, type: "symbol", source: SOURCE_ID,
        layout: {
          "icon-image": ["match", ["get", "netDirection"], "increase", "redispatch-tri-up", "decrease", "redispatch-tri-down", "redispatch-tri-mixed"],
          "icon-size": iconSizeExpression(1),
          "icon-anchor": "center",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "symbol-sort-key": ["-", 0, ["get", "totalMwh"]],
        },
      });
      setReady(true);
      void addTransmissionGrid(map, styleId === "dark", gridRequest.signal).catch(error => {
        if (!gridRequest.signal.aborted) console.warn("[RedispatchMap] Transmission grid unavailable", error);
      });
    });

    const keyAt = (e: maplibregl.MapLayerMouseEvent) => String(e.features?.[0]?.properties?.key ?? "") || null;
    map.on("mousemove", LAYER_ID, (e) => {
      map.getCanvas().style.cursor = "pointer";
      const key = keyAt(e);
      setMapHover(key);
      latest.current.onHoverPlant?.(key);
    });
    map.on("mouseleave", LAYER_ID, () => {
      map.getCanvas().style.cursor = "";
      setMapHover(null);
      latest.current.onHoverPlant?.(null);
    });
    map.on("click", (e) => {
      const hit = map.queryRenderedFeatures(e.point, { layers: [LAYER_ID] })[0];
      const key = hit ? String(hit.properties?.key ?? "") : "";
      latest.current.onSelectPlant?.(key || null);
    });

    return () => {
      gridRequest.abort();
      resizeObserver.disconnect();
      tooltipRef.current?.remove();
      cardRef.current?.remove();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [styleId]);

  // Data, symbol sizes and the day's bounds.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined)?.setData(geojson);
    map.setLayoutProperty(LAYER_ID, "icon-size", iconSizeExpression(maxMw));
    map.setPaintProperty(HALO_ID, "circle-radius", haloRadiusExpression(maxMw, 7));
    if (fitBounds && aggregates.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      for (const a of aggregates) bounds.extend([a.lon, a.lat]);
      map.fitBounds(bounds, { padding: 64, maxZoom: 7.5, duration: 700 });
    }
  }, [geojson, aggregates, ready, maxMw, fitBounds]);

  // Hover highlight + tooltip (from the map or from the list).
  const hovered = mapHover ?? hoveredPlant;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const keys = aggregates.map((a) => a.plantName);
    for (const key of keys) map.setFeatureState({ source: SOURCE_ID, id: key }, { hover: key === hovered });
    const plant = hovered && hovered !== selectedPlant ? aggregates.find((a) => a.plantName === hovered) : undefined;
    if (!plant) {
      tooltipRef.current?.remove();
      return;
    }
    const html = `<strong>${escapeHtml(plant.plantName)}</strong><span style="color:${REDISPATCH_COLORS[plant.netDirection]}">${plant.netDirection === "decrease" ? "↓" : plant.netDirection === "increase" ? "↑" : "↕"} ${formatValue(plant.totalMwh, plant.metric)}</span>`;
    tooltipRef.current?.setLngLat([plant.lon, plant.lat]).setHTML(html).addTo(map);
  }, [hovered, selectedPlant, aggregates, ready]);

  // Selection: ring pulse, detail card, fly into view.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const a of aggregates) map.setFeatureState({ source: SOURCE_ID, id: a.plantName }, { selected: a.plantName === selectedPlant });
    const plant = selectedPlant ? aggregates.find((a) => a.plantName === selectedPlant) : undefined;
    map.setFilter(RING_ID, ["==", ["get", "key"], plant ? plant.plantName : ""]);
    if (!plant) {
      cardRef.current?.remove();
      return;
    }
    const card = cardRef.current!;
    card.setLngLat([plant.lon, plant.lat])
      .setHTML(popupHtml(plant, latest.current.locale, latest.current.onOpenInGrid ? latest.current.gridLabel : null));
    if (!card.isOpen()) card.addTo(map);
    card.getElement()?.querySelector("[data-redispatch-grid]")?.addEventListener("click", () => latest.current.onOpenInGrid?.(plant));
    const point = map.project([plant.lon, plant.lat]);
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    if (point.x < 60 || point.y < 120 || point.x > w - 60 || point.y > h - 40) {
      map.easeTo({ center: [plant.lon, plant.lat], zoom: Math.max(map.getZoom(), 6.5), duration: 600 });
    }
    // Pulse: the ring grows and fades once per second while selected.
    let frame = 0;
    const started = performance.now();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      const phase = ((now - started) % 1400) / 1400;
      const base = 14 + 22 * (plant.totalMwh / Math.max(1, maxMw)) * 0.6;
      map.setPaintProperty(RING_ID, "circle-radius", base + phase * 14);
      map.setPaintProperty(RING_ID, "circle-stroke-opacity", 0.85 * (1 - phase));
      frame = requestAnimationFrame(tick);
    };
    if (!reduce) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [selectedPlant, aggregates, ready, maxMw]);

  const fillClass = layout === "fill" ? "h-full min-h-0 w-full" : "h-[min(70vh,640px)] w-full";
  return (
    <div
      ref={containerRef}
      className={`redispatch-map pgm-map pgm-map-ui-${mapUiTheme} ${fillClass} overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 ${className}`}
      aria-label={t("map.redispatchMapAria")}
    />
  );
}
