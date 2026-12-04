import { geoArea, geoCentroid } from "d3-geo";
import type { Feature, Polygon, MultiPolygon } from "geojson";
import { pointInFeatureLonLat } from "../figures/border-flow-geometry";

/** Central point on the main land mass, with just enough clearance from the coast. */
export function flowZoneLandAnchor(feature: Feature): [number, number] {
  const geometry = feature.geometry as Polygon | MultiPolygon;
  const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
  const main = polygons.map(coordinates => ({ type: "Feature", properties: {},
    geometry: { type: "Polygon", coordinates } } as Feature<Polygon>))
    .sort((a, b) => geoArea(b) - geoArea(a))[0]!;
  const ring = main.geometry.coordinates[0]!;
  const xs = ring.map(p => p[0]!), ys = ring.map(p => p[1]!);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const latitudeScale = Math.cos((minY + maxY) * Math.PI / 360);
  const distance = (p: [number, number]) => Math.min(...ring.slice(1).map((b, i) => {
    const a = ring[i]!;
    const dx = (b[0]! - a[0]!) * latitudeScale, dy = b[1]! - a[1]!;
    const px = (p[0] - a[0]!) * latitudeScale, py = p[1] - a[1]!;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - dx * t, py - dy * t);
  }));
  const center = geoCentroid(main) as [number, number];
  const candidates: { point: [number, number]; clearance: number; centrality: number }[] = [];
  if (pointInFeatureLonLat(center[0], center[1], main)) candidates.push({ point: center, clearance: distance(center), centrality: 0 });
  for (let x = 0; x <= 36; x++) for (let y = 0; y <= 36; y++) {
    const p: [number, number] = [minX + (maxX - minX) * x / 36, minY + (maxY - minY) * y / 36];
    if (!pointInFeatureLonLat(p[0], p[1], main)) continue;
    candidates.push({ point: p, clearance: distance(p), centrality: Math.hypot((p[0] - center[0]) * latitudeScale, p[1] - center[1]) });
  }
  const maxClearance = Math.max(...candidates.map(p => p.clearance));
  const required = Math.min(Math.min((maxX - minX) * latitudeScale, maxY - minY) * 0.15, maxClearance * 0.6);
  return candidates.filter(p => p.clearance >= required).sort((a, b) => a.centrality - b.centrality)[0]!.point;
}

/** Exact planar containment, including narrow coastal dents and holes between sample points. */
export function flowRectangleInsideZone(west: number, south: number, east: number, north: number, feature: Feature): boolean {
  if (![[west, south], [west, north], [east, south], [east, north]]
    .every(p => pointInFeatureLonLat(p[0], p[1], feature))) return false;
  const geometry = feature.geometry as Polygon | MultiPolygon;
  const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
  for (const polygon of polygons) for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1]!, b = ring[i]!;
    if (Math.max(a[0], b[0]) < west || Math.min(a[0], b[0]) > east || Math.max(a[1], b[1]) < south || Math.min(a[1], b[1]) > north) continue;
    let low = 0, high = 1;
    for (const [axis, min, max] of [[0, west, east], [1, south, north]] as const) {
      const delta = b[axis] - a[axis];
      if (!delta) { if (a[axis] < min || a[axis] > max) { high = -1; break; } }
      else {
        const t1 = (min - a[axis]) / delta, t2 = (max - a[axis]) / delta;
        low = Math.max(low, Math.min(t1, t2)); high = Math.min(high, Math.max(t1, t2));
      }
    }
    if (low <= high) return false;
  }
  return true;
}
