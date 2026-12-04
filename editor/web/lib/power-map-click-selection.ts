import type { Geometry, Position } from "geojson";

export type MapSelectionCoordinate = [number, number];
export type MapSelectionPoint = { x: number; y: number };

type FeatureWithGeometry = { geometry: Geometry | null };
type ClosestPoint = { coordinate: MapSelectionCoordinate; distanceSquared: number };

export type MapClickSelectionOptions<T> = {
  project(coordinate: MapSelectionCoordinate): MapSelectionPoint;
  /** Needed to snap inside polygon footprints and along projected line segments. */
  unproject?(point: MapSelectionPoint): MapSelectionCoordinate;
  /** Canonical coordinates can replace quantized vector-tile point coordinates. */
  anchor?(feature: T): MapSelectionCoordinate | null | undefined;
  maxDistancePx?: number;
  referenceLongitude?: number;
  /** Geographic equality, deliberately independent of the click's pixel range. */
  colocatedToleranceDegrees?: number;
};

function validCoordinate(position: Position | null | undefined): position is MapSelectionCoordinate {
  return !!position && Number.isFinite(position[0]) && Number.isFinite(position[1])
    && position[1] >= -90 && position[1] <= 90;
}

function validPoint(point: MapSelectionPoint | null | undefined): point is MapSelectionPoint {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function longitudeNear(longitude: number, reference: number): number {
  return longitude + 360 * Math.round((reference - longitude) / 360);
}

function coordinateNear(coordinate: Position, reference: number): MapSelectionCoordinate {
  return [longitudeNear(coordinate[0], reference), coordinate[1]];
}

function safeProject<T>(coordinate: MapSelectionCoordinate, options: MapClickSelectionOptions<T>): MapSelectionPoint | null {
  try {
    const point = options.project(coordinate);
    return validPoint(point) ? point : null;
  } catch { return null; }
}

function safeUnproject<T>(point: MapSelectionPoint, options: MapClickSelectionOptions<T>): MapSelectionCoordinate | null {
  try {
    const coordinate = options.unproject?.(point);
    return validCoordinate(coordinate) ? coordinate : null;
  } catch { return null; }
}

function squaredDistance(a: MapSelectionPoint, b: MapSelectionPoint): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function nearer(a: ClosestPoint | null, b: ClosestPoint | null): ClosestPoint | null {
  return b && (!a || b.distanceSquared < a.distanceSquared) ? b : a;
}

function closestToPosition<T>(position: Position, target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number): ClosestPoint | null {
  if (!validCoordinate(position)) return null;
  const coordinate = coordinateNear(position, reference);
  const screen = safeProject(coordinate, options);
  return screen ? { coordinate, distanceSquared: squaredDistance(screen, target) } : null;
}

function closestToSegment<T>(start: Position, end: Position, target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number): ClosestPoint | null {
  if (!validCoordinate(start) || !validCoordinate(end)) return null;
  // Keep antimeridian segments short, then choose the visible copy of that segment.
  const endLongitude = longitudeNear(end[0], start[0]);
  const shift = longitudeNear((start[0] + endLongitude) / 2, reference) - (start[0] + endLongitude) / 2;
  const a: MapSelectionCoordinate = [start[0] + shift, start[1]];
  const b: MapSelectionCoordinate = [endLongitude + shift, end[1]];
  const pa = safeProject(a, options);
  const pb = safeProject(b, options);
  if (!pa || !pb) return null;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const lengthSquared = dx * dx + dy * dy;
  const fraction = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((target.x - pa.x) * dx + (target.y - pa.y) * dy) / lengthSquared));
  const screen = { x: pa.x + fraction * dx, y: pa.y + fraction * dy };
  const coordinate: MapSelectionCoordinate = fraction === 0 ? a : fraction === 1 ? b
    : safeUnproject(screen, options) ?? [a[0] + fraction * (b[0] - a[0]), a[1] + fraction * (b[1] - a[1])];
  return { coordinate: coordinateNear(coordinate, reference), distanceSquared: squaredDistance(screen, target) };
}

function closestToLine<T>(positions: Position[], target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number, close = false): ClosestPoint | null {
  let closest: ClosestPoint | null = null;
  for (let index = 0; index < positions.length; index++) {
    closest = nearer(closest, closestToPosition(positions[index], target, options, reference));
    if (index > 0) closest = nearer(closest, closestToSegment(positions[index - 1], positions[index], target, options, reference));
  }
  if (close && positions.length > 1) closest = nearer(closest, closestToSegment(positions.at(-1)!, positions[0], target, options, reference));
  return closest;
}

function projectedRing<T>(positions: Position[], options: MapClickSelectionOptions<T>, reference: number): MapSelectionPoint[] | null {
  if (positions.length < 3 || positions.some((position) => !validCoordinate(position))) return null;
  const coordinates: MapSelectionCoordinate[] = [];
  let previousLongitude = reference;
  for (const position of positions) {
    const coordinate = coordinateNear(position, previousLongitude);
    coordinates.push(coordinate);
    previousLongitude = coordinate[0];
  }
  const middle = coordinates.reduce((sum, coordinate) => sum + coordinate[0], 0) / coordinates.length;
  const shift = longitudeNear(middle, reference) - middle;
  const points = coordinates.map((coordinate) => safeProject([coordinate[0] + shift, coordinate[1]], options));
  return points.every(validPoint) ? points : null;
}

function inRing(point: MapSelectionPoint, ring: MapSelectionPoint[]): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const a = ring[index];
    const b = ring[previous];
    if ((a.y > point.y) !== (b.y > point.y)
      && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function closestToPolygon<T>(rings: Position[][], target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number): ClosestPoint | null {
  const projected = rings.map((ring) => projectedRing(ring, options, reference));
  const outer = projected[0];
  if (outer && inRing(target, outer) && !projected.slice(1).some((ring) => ring && inRing(target, ring))) {
    const coordinate = safeUnproject(target, options);
    if (coordinate) return { coordinate: coordinateNear(coordinate, reference), distanceSquared: 0 };
  }
  return rings.reduce<ClosestPoint | null>((closest, ring) => nearer(closest, closestToLine(ring, target, options, reference, true)), null);
}

function closestToGeometry<T>(geometry: Geometry | null, target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number): ClosestPoint | null {
  if (!geometry) return null;
  switch (geometry.type) {
    case "Point": return closestToPosition(geometry.coordinates, target, options, reference);
    case "MultiPoint": return geometry.coordinates.reduce<ClosestPoint | null>((closest, position) => nearer(closest, closestToPosition(position, target, options, reference)), null);
    case "LineString": return closestToLine(geometry.coordinates, target, options, reference);
    case "MultiLineString": return geometry.coordinates.reduce<ClosestPoint | null>((closest, line) => nearer(closest, closestToLine(line, target, options, reference)), null);
    case "Polygon": return closestToPolygon(geometry.coordinates, target, options, reference);
    case "MultiPolygon": return geometry.coordinates.reduce<ClosestPoint | null>((closest, polygon) => nearer(closest, closestToPolygon(polygon, target, options, reference)), null);
    case "GeometryCollection": return geometry.geometries.reduce<ClosestPoint | null>((closest, part) => nearer(closest, closestToGeometry(part, target, options, reference)), null);
  }
}

function closestToFeature<T extends FeatureWithGeometry>(feature: T, target: MapSelectionPoint, options: MapClickSelectionOptions<T>, reference: number): ClosestPoint | null {
  const anchor = options.anchor?.(feature);
  return validCoordinate(anchor) ? closestToPosition(anchor, target, options, reference)
    : closestToGeometry(feature.geometry, target, options, reference);
}

function sameCoordinate(a: MapSelectionCoordinate, b: MapSelectionCoordinate, tolerance: number): boolean {
  return Math.abs(longitudeNear(a[0], b[0]) - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
}

/** Refine an existing selection against canonical geometry once detail data is
 * available, without another selection query or a new click-radius search. */
export function nearestMapGeometryCoordinate(
  geometry: Geometry | null,
  click: MapSelectionPoint,
  options: Pick<MapClickSelectionOptions<never>, "project" | "unproject" | "referenceLongitude">,
): MapSelectionCoordinate | null {
  if (!validPoint(click)) return null;
  const reference = options.referenceLongitude ?? safeUnproject(click, options)?.[0] ?? 0;
  return Number.isFinite(reference) ? closestToGeometry(geometry, click, options, reference)?.coordinate ?? null : null;
}

export type MapSelectionLocation = {
  lngLat: MapSelectionCoordinate;
  geometry?: Geometry;
  resolvedGeometry?: Geometry;
  coordinateExact?: boolean;
};

/** A rounded vector-tile coincidence is only a possible match. Resolve both
 * locations before confirming it or excluding it; recorded exact coordinates
 * already provide that evidence even when the detail service is unavailable.
 */
export function mapSelectionLocationMatch(
  selection: MapSelectionLocation,
  anchor: MapSelectionLocation,
  options: Pick<MapClickSelectionOptions<never>, "project" | "unproject" | "referenceLongitude">,
): boolean | null {
  if ((!selection.coordinateExact && !selection.resolvedGeometry)
    || (!anchor.coordinateExact && !anchor.resolvedGeometry)
    || !validCoordinate(selection.lngLat) || !validCoordinate(anchor.lngLat)) return null;
  // A canonical footprint cannot recover the precise representative location of
  // a quantized point symbol. Only separately recorded coordinates prove that.
  const untrustedSymbol = (location: MapSelectionLocation) => !location.coordinateExact
    && location.geometry?.type === "Point" && location.resolvedGeometry?.type !== "Point";
  if (untrustedSymbol(selection) || untrustedSymbol(anchor)) return null;
  // A filled plant footprint does not replace the point symbol the user chose.
  const keepSymbol = selection.geometry?.type === "Point" && selection.resolvedGeometry?.type !== "Point";
  let coordinate: MapSelectionCoordinate | null = selection.coordinateExact || keepSymbol ? selection.lngLat : null;
  if (!coordinate && selection.resolvedGeometry) {
    const anchorScreen = safeProject(anchor.lngLat, options);
    if (anchorScreen) coordinate = nearestMapGeometryCoordinate(selection.resolvedGeometry, anchorScreen, {
      ...options, referenceLongitude: anchor.lngLat[0],
    });
  }
  return coordinate ? sameCoordinate(coordinate, anchor.lngLat, 1e-7) : null;
}

/** Pick one actual location within the supplied rendered hit candidates. Only
 * features occupying that location join its stack; neighboring hit candidates
 * never become extra detail cards merely because they share a click radius.
 * Input order breaks equal-distance ties and is retained after the winner.
 */
export function selectNearestMapFeatures<T extends FeatureWithGeometry>(
  features: readonly T[],
  click: MapSelectionPoint,
  options: MapClickSelectionOptions<T>,
): { coordinate: MapSelectionCoordinate; features: T[]; distancePx: number } | null {
  if (!validPoint(click)) return null;
  const reference = options.referenceLongitude ?? safeUnproject(click, options)?.[0] ?? 0;
  if (!Number.isFinite(reference)) return null;
  let winningPoint: ClosestPoint | null = null;
  let winner = -1;
  for (let index = 0; index < features.length; index++) {
    const point = closestToFeature(features[index], click, options, reference);
    if (point && (!winningPoint || point.distanceSquared < winningPoint.distanceSquared)) {
      winningPoint = point;
      winner = index;
    }
  }
  if (!winningPoint || winner < 0) return null;
  const distancePx = Math.sqrt(winningPoint.distanceSquared);
  if (options.maxDistancePx !== undefined && distancePx > Math.max(0, options.maxDistancePx)) return null;
  const anchorScreen = safeProject(winningPoint.coordinate, options);
  if (!anchorScreen) return null;
  const configuredTolerance = options.colocatedToleranceDegrees;
  const tolerance = configuredTolerance !== undefined && Number.isFinite(configuredTolerance)
    ? Math.max(0, configuredTolerance) : 1e-7;
  const selected = [features[winner]];
  for (let index = 0; index < features.length; index++) {
    if (index === winner) continue;
    const atAnchor = closestToFeature(features[index], anchorScreen, options, reference);
    if (atAnchor && sameCoordinate(atAnchor.coordinate, winningPoint.coordinate, tolerance)) selected.push(features[index]);
  }
  return { coordinate: winningPoint.coordinate, features: selected, distancePx };
}
