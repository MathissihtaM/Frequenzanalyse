import type { Geometry, Position } from "geojson";

const EARTH_RADIUS_M = 6_371_008.8;
const radians = (degrees: number) => degrees * Math.PI / 180;

function validPosition(position: Position): boolean {
  return Array.isArray(position) && position.length >= 2 && Number.isFinite(position[0]) && Number.isFinite(position[1]) &&
    Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
}

/** Approximate ground distance along the recorded WGS84 route, not conductor length. */
export function lineLengthMeters(geometry: Geometry | null | undefined): number | null {
  if (!geometry || !["LineString", "MultiLineString"].includes(geometry.type)) return null;
  const parts = geometry.type === "LineString" ? [geometry.coordinates]
    : geometry.type === "MultiLineString" ? geometry.coordinates : [];
  if (!Array.isArray(parts) || !parts.length) return null;
  let meters = 0;
  for (const part of parts) {
    if (!Array.isArray(part) || part.length < 2 || !part.every(validPosition)) return null;
    for (let i = 1; i < part.length; i++) {
      const [lon1, lat1] = part[i - 1], [lon2, lat2] = part[i];
      const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 +
        Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
      meters += 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
    }
  }
  return meters;
}
