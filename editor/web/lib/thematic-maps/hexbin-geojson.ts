import type { FeatureCollection, Polygon } from "geojson";
import type { Map as MaplibreMap } from "maplibre-gl";

import {
  isInsideThematicArea,
} from "@/lib/thematic-maps/germany-spatial-filter";
import type { ThematicMapConfig } from "@/lib/thematic-maps/types";

export type HexPoint = { x: number; y: number; value: number };

/** Round axial coordinates in cube space so each point belongs to its drawn regular hexagon. */
export function groupHexPoints<T extends { x: number; y: number }>(points: T[], radius: number) {
  const bins = new Map<string, { x: number; y: number; points: T[] }>();
  const width = Math.sqrt(3) * radius;
  for (const p of points) {
    const row = p.y / (1.5 * radius);
    const col = p.x / width - row / 2;
    const third = -col - row;
    let q = Math.round(col);
    let r = Math.round(row);
    const s = Math.round(third);
    const dq = Math.abs(q - col), dr = Math.abs(r - row), ds = Math.abs(s - third);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;
    const key = q + "/" + r;
    let bin = bins.get(key);
    if (!bin) {
      bin = { x: width * (q + r / 2), y: 1.5 * radius * r, points: [] };
      bins.set(key, bin);
    }
    bin.points.push(p);
  }
  return [...bins.values()];
}

export const DEFAULT_HEX_RADIUS_PX = 28;
export const MIN_HEX_RADIUS_PX = 12;
export const MAX_HEX_RADIUS_PX = 56;

export function resolveHexRadiusPx(configRadius: number | undefined, zoom: number): number {
  if (configRadius != null && Number.isFinite(configRadius)) {
    return Math.max(MIN_HEX_RADIUS_PX, Math.min(MAX_HEX_RADIUS_PX, configRadius));
  }
  return Math.max(MIN_HEX_RADIUS_PX, Math.min(MAX_HEX_RADIUS_PX, 16 + zoom * 1.8));
}

function hexRingLngLat(
  map: MaplibreMap,
  cx: number,
  cy: number,
  r: number,
): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    const ll = map.unproject([x, y]);
    ring.push([ll.lng, ll.lat]);
  }
  ring.push(ring[0]!);
  return ring;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2;
  }
  return sorted[mid]!;
}

export function hexAreaKm2AtLat(lat: number, zoom: number, radiusPx: number): number {
  // MapLibre's Mercator world is 512 CSS pixels wide at zoom zero.
  const metersPerPixel = 40075016.68557849 * Math.cos((lat * Math.PI) / 180) / (512 * 2 ** zoom);
  const areaPx2 = (3 * Math.sqrt(3) * radiusPx * radiusPx) / 2;
  const areaM2 = areaPx2 * metersPerPixel * metersPerPixel;
  return Math.max(0.0001, areaM2 / 1_000_000);
}

export function buildHexbinGeoJSON(
  map: MaplibreMap,
  points: HexPoint[],
  radiusPx: number,
): FeatureCollection<Polygon> {
  if (points.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }

  const features = groupHexPoints(points, radiusPx).map((cells) => {
    const values = cells.points.map((p) => p.value);
    const sum = values.reduce((acc, v) => acc + v, 0);
    const mean = sum / values.length;
    const median = medianOf(values);
    const ring = hexRingLngLat(map, cells.x, cells.y, radiusPx);
    const center = map.unproject([cells.x, cells.y]);
    const areaKm2 = hexAreaKm2AtLat(center.lat, map.getZoom(), radiusPx);
    const densityKwKm2 = sum / areaKm2;
    return {
      type: "Feature" as const,
      properties: {
        value: densityKwKm2,
        density_kw_km2: densityKwKm2,
        area_km2: areaKm2,
        mean,
        median,
        sum,
        count: cells.points.length,
      },
      geometry: {
        type: "Polygon" as const,
        coordinates: [ring],
      },
    };
  });

  return { type: "FeatureCollection", features };
}

function hexCentroidLngLat(ring: [number, number][]): [number, number] {
  let lngSum = 0;
  let latSum = 0;
  const n = Math.max(1, ring.length - 1);
  for (let i = 0; i < n; i++) {
    const [lng, lat] = ring[i]!;
    lngSum += lng;
    latSum += lat;
  }
  return [lngSum / n, latSum / n];
}

/** Entfernt Hex-Zellen außerhalb der Anzeige-Maske (Land/Offshore je nach Config). */
export function filterHexFeaturesInThematicArea(
  collection: FeatureCollection<Polygon>,
  cfg: ThematicMapConfig,
): FeatureCollection<Polygon> {
  return {
    type: "FeatureCollection",
    features: collection.features.filter((feature) => {
      const ring = feature.geometry.coordinates[0];
      if (!ring?.length) return false;
      const [lng, lat] = hexCentroidLngLat(ring as [number, number][]);
      return isInsideThematicArea(lng, lat, cfg);
    }),
  };
}

/** @deprecated Alias — nutzt Land-Puffer ohne Wind-Scope. */
export function filterHexFeaturesInGermanyBuffer(
  collection: FeatureCollection<Polygon>,
  cfg?: ThematicMapConfig,
): FeatureCollection<Polygon> {
  if (cfg) return filterHexFeaturesInThematicArea(collection, cfg);
  return filterHexFeaturesInThematicArea(collection, {
    energyType: "pv",
    filterGroups: [],
    missingData: "hide",
  });
}

export function dedupeSourceFeatures<T extends { properties?: Record<string, unknown>; id?: string | number }>(
  features: T[],
): T[] {
  const seen = new Set<string>();
  return features.filter((f) => {
    const id = String(f.properties?.id ?? f.id ?? "");
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
