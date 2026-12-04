import assert from "node:assert/strict";
import test from "node:test";
import type { Position } from "geojson";
import {
  GERMANY_BUFFER_GEOMETRY, OFFSHORE_ZONE_GEOMETRY, THEMATIC_DISPLAY_GEOMETRY,
  isInsideGermanyBuffer, isInsideOffshoreZone, isInsideThematicDisplay,
} from "./germany-spatial-filter";

function rayCrossing(lng: number, lat: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i]!;
    const [prevX, prevY] = ring[j]!;
    if ((y > lat) !== (prevY > lat) && lng < (prevX - x) * (lat - y) / (prevY - y) + x) inside = !inside;
  }
  return inside;
}

test("indexed thematic masks match ray crossing on vertices, band boundaries and the surrounding area", () => {
  for (const [geometry, contains] of [
    [GERMANY_BUFFER_GEOMETRY, isInsideGermanyBuffer], [OFFSHORE_ZONE_GEOMETRY, isInsideOffshoreZone],
    [THEMATIC_DISPLAY_GEOMETRY, isInsideThematicDisplay],
  ] as const) {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const points = polygons.flat(2).slice();
    for (let lat = 46; lat <= 57; lat += 0.125) {
      for (let lng = 4; lng <= 17; lng += 0.125) points.push([lng, lat]);
    }
    for (const [lng, lat] of points) {
      const inside = polygons.some(([outer, ...holes]) => rayCrossing(lng, lat, outer!) && !holes.some(h => rayCrossing(lng, lat, h)));
      assert.equal(contains(lng, lat), inside);
    }
  }
});
