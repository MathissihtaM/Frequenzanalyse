import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection, Geometry, LineString, MultiLineString } from "geojson";
import { fetchGridEntity, getGridDataBaseUrl, gridCanonicalId } from "./grid-data";
import { getGridFirestoreProjectId } from "./grid-firestore-details";
import { fetchGridNetworkGeometry, hasGridNetworkGeometryTransport } from "./grid-network-geometry";

const SOURCE = "pgm-selected-lines";
const HALO = "pgm-selected-lines-halo";
const LINE = "pgm-selected-lines-stroke";
type Selection = { layerId: string; properties: Record<string, unknown>; geometry?: Geometry };
type LineGeometry = LineString | MultiLineString;
type Lookups = { fetchNetwork?: typeof fetchGridNetworkGeometry; hasNetwork?: typeof hasGridNetworkGeometryTransport;
  fetchEntity?: typeof fetchGridEntity; firestore?: boolean; backend?: boolean; geometryLookupLimit?: number;
  onGeometryResolved?: (canonicalId: string, geometry: LineGeometry) => void };

export function isLineGeometry(geometry: Geometry | null | undefined): geometry is LineGeometry {
  return geometry?.type === "LineString" || geometry?.type === "MultiLineString";
}

/** Full catalog geometry avoids highlighting only the clicked vector-tile fragment. */
export function installSelectedLineHighlight(map: MapLibreMap, selections: readonly Selection[], releaseId?: string,
  { fetchNetwork = fetchGridNetworkGeometry, hasNetwork = hasGridNetworkGeometryTransport, fetchEntity = fetchGridEntity,
    firestore = Boolean(getGridFirestoreProjectId()), backend = Boolean(getGridDataBaseUrl()), geometryLookupLimit = selections.length,
    onGeometryResolved }: Lookups = {}) {
  const controller = new AbortController();
  const geometries = new Map<number, LineGeometry>();
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let lastPaint = -Infinity;
  const data = (): FeatureCollection<LineGeometry> => ({
    type: "FeatureCollection",
    features: [...geometries.values()].map(geometry => ({ type: "Feature", properties: {}, geometry })),
  });
  const install = () => {
    if (controller.signal.aborted || !map.isStyleLoaded()) return;
    if (!map.getSource(SOURCE)) map.addSource(SOURCE, { type: "geojson", data: data() });
    if (!map.getLayer(HALO)) map.addLayer({ id: HALO, source: SOURCE, type: "line",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ff3030", "line-width": 10, "line-blur": 3, "line-opacity": 0.25 } });
    if (!map.getLayer(LINE)) map.addLayer({ id: LINE, source: SOURCE, type: "line",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ef2424", "line-width": 4, "line-opacity": 0.9 } });
    // Keep the selection above power layers installed asynchronously after a style switch.
    if (map.getStyle().layers?.at(-1)?.id !== LINE) {
      map.moveLayer(HALO); map.moveLayer(LINE);
    }
  };
  const animate = (time: number) => {
    if (controller.signal.aborted) return;
    if (time - lastPaint >= 40 && map.getLayer(LINE) && map.getLayer(HALO)) {
      const brightness = motion.matches ? 1 : (Math.sin(time * Math.PI / 900) + 1) / 2;
      map.setPaintProperty(LINE, "line-opacity", 0.5 + brightness * 0.5);
      map.setPaintProperty(HALO, "line-opacity", 0.12 + brightness * 0.25);
      lastPaint = time;
    }
    if (!motion.matches) frame = requestAnimationFrame(animate);
  };
  const startAnimation = () => { cancelAnimationFrame(frame); lastPaint = -Infinity; animate(performance.now()); };
  const lookups: { index: number; id: string; network: boolean }[] = [];
  selections.forEach((selection, index) => {
    const type = selection.properties.entity_type;
    const network = type === "line" || type === "cable" || /^(lines|cables)(_|$)/.test(selection.layerId);
    if (!network && !isLineGeometry(selection.geometry)) return;
    if (isLineGeometry(selection.geometry)) geometries.set(index, selection.geometry);
    const id = gridCanonicalId(selection.properties);
    if (id && index < geometryLookupLimit) lookups.push({ index, id, network });
  });
  let cursor = 0;
  const lookup = async ({ id, network }: typeof lookups[number]): Promise<LineGeometry | null> => {
    if (network && hasNetwork(releaseId)) {
      try {
        const full = await fetchNetwork(id, releaseId, controller.signal);
        if (full) return isLineGeometry(full.geometry) ? full.geometry : null;
      } catch { if (controller.signal.aborted) return null; }
    }
    // Production network entities are intentionally absent from Firestore.
    if (network && (firestore || !backend)) return null;
    const entity = await fetchEntity(id, controller.signal, releaseId, undefined, { complete: true });
    return entity.detail_content?.complete === false || !isLineGeometry(entity.geometry) ? null : entity.geometry;
  };
  for (let worker = 0; worker < Math.min(2, lookups.length); worker++) void (async () => {
    while (!controller.signal.aborted && cursor < lookups.length) {
      const pending = lookups[cursor++];
      try {
        const geometry = await lookup(pending);
        if (controller.signal.aborted || !geometry) continue;
        onGeometryResolved?.(pending.id, geometry);
        geometries.set(pending.index, geometry);
        install();
        (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(data());
      } catch { /* Retain the selected tile geometry if full details are unavailable. */ }
    }
  })();
  if (!selections.length) return () => controller.abort();
  map.on("style.load", install);
  map.on("idle", install);
  motion.addEventListener("change", startAnimation);
  install(); startAnimation();
  return () => {
    controller.abort(); cancelAnimationFrame(frame);
    motion.removeEventListener("change", startAnimation);
    map.off("style.load", install); map.off("idle", install);
    for (const id of [LINE, HALO]) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  };
}
