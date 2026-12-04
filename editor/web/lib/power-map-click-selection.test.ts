import assert from "node:assert/strict";
import { test } from "node:test";
import type { Feature, Geometry } from "geojson";
import { mapSelectionLocationMatch, nearestMapGeometryCoordinate, selectNearestMapFeatures } from "./power-map-click-selection.ts";

type TestFeature = Feature<Geometry | null, { id: string; anchor?: [number, number] }>;
const point = (id: string, coordinates: [number, number]): TestFeature => ({ type: "Feature", properties: { id }, geometry: { type: "Point", coordinates } });
const line = (id: string, coordinates: number[][]): TestFeature => ({ type: "Feature", properties: { id }, geometry: { type: "LineString", coordinates } });
const projection = {
  project: ([x, y]: [number, number]) => ({ x, y }),
  unproject: ({ x, y }: { x: number; y: number }): [number, number] => [x, y],
};
const ids = (result: ReturnType<typeof selectNearestMapFeatures<TestFeature>>) => result?.features.map((feature) => feature.properties.id);
const close = (actual: number, expected: number, tolerance = 1e-10) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);

test("click range chooses the nearest point and pins its actual location, without nearby details", () => {
  const nearby = point("nearby", [5, 5]);
  const nearest = point("nearest", [2, 0]);
  const result = selectNearestMapFeatures([nearby, nearest], { x: 1, y: 0 }, projection);
  assert.deepEqual(ids(result), ["nearest"]);
  assert.deepEqual(result?.coordinate, [2, 0]);
  assert.equal(result?.distancePx, 1);
});

test("colocated distinct assets are retained winner-first, with render order resolving ties", () => {
  const first = point("first", [2, 0]);
  const second = point("second", [2, 0]);
  const opposite = point("opposite", [-2, 0]);
  const result = selectNearestMapFeatures([first, opposite, second], { x: 0, y: 0 }, projection);
  assert.deepEqual(ids(result), ["first", "second"]);
  assert.deepEqual(result?.coordinate, [2, 0]);
});

test("only numerical coordinate equality counts as colocation even at low zoom", () => {
  const result = selectNearestMapFeatures([point("same", [7, 50]), point("next-door", [7.00001, 50]), point("roundoff", [7 + 1e-9, 50])], { x: 7, y: 50 }, projection);
  assert.deepEqual(ids(result), ["same", "roundoff"]);
});

test("nearest is measured in projected screen space, not degree distance", () => {
  const result = selectNearestMapFeatures([point("visually-far", [0, 1]), point("visually-near", [2, 0])], { x: 0, y: 0 }, {
    project: ([x, y]) => ({ x, y: y * 10 }),
    unproject: ({ x, y }) => [x, y / 10],
  });
  assert.deepEqual(ids(result), ["visually-near"]);
});

test("line selection snaps onto the nearest segment instead of a vertex or click offset", () => {
  const result = selectNearestMapFeatures([line("wire", [[0, 0], [10, 0], [10, 10]]), point("far", [7, 5])], { x: 4, y: 1 }, projection);
  assert.deepEqual(ids(result), ["wire"]);
  assert.deepEqual(result?.coordinate, [4, 0]);
  assert.equal(result?.distancePx, 1);
});

test("a line passing through the snapped point joins it; another nearby line does not", () => {
  const result = selectNearestMapFeatures([point("station", [0, 0]), line("crossing", [[-5, 0], [5, 0]]), line("vertical", [[0, -5], [0, 5]]), line("parallel", [[-5, 0.001], [5, 0.001]])], { x: 0, y: 0 }, projection);
  assert.deepEqual(ids(result), ["station", "crossing", "vertical"]);
});

test("canonical point anchors override quantized tile coordinates for pinning and stacking", () => {
  const first = { ...point("tile-a", [7.01, 50.01]), properties: { id: "tile-a", anchor: [7, 50] as [number, number] } };
  const second = { ...point("tile-b", [6.99, 49.99]), properties: { id: "tile-b", anchor: [7, 50] as [number, number] } };
  const result = selectNearestMapFeatures([first, second, point("neighbor", [7.0001, 50])], { x: 7, y: 50 }, { ...projection, anchor: (feature) => feature.properties.anchor });
  assert.deepEqual(ids(result), ["tile-a", "tile-b"]);
  assert.deepEqual(result?.coordinate, [7, 50]);
});

test("symbol anchor overrides a polygon footprint when the renderer draws a centered icon", () => {
  const polygon: TestFeature = { type: "Feature", properties: { id: "plant", anchor: [5, 5] }, geometry: { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] } };
  const result = selectNearestMapFeatures([polygon], { x: 4, y: 5 }, { ...projection, anchor: (feature) => feature.properties.anchor });
  assert.deepEqual(result?.coordinate, [5, 5]);
  assert.equal(result?.distancePx, 1);
});

test("MultiPoint and MultiLineString choose the closest component", () => {
  const multi: TestFeature = { type: "Feature", properties: { id: "multi-point" }, geometry: { type: "MultiPoint", coordinates: [[30, 30], [3, 2]] } };
  assert.deepEqual(selectNearestMapFeatures([multi], { x: 3, y: 1 }, projection)?.coordinate, [3, 2]);
  const geometry: Geometry = { type: "MultiLineString", coordinates: [[[20, 20], [30, 30]], [[0, 0], [10, 0]]] };
  assert.deepEqual(nearestMapGeometryCoordinate(geometry, { x: 4, y: 1 }, projection), [4, 0]);
});

test("filled polygon interiors retain the clicked point, while holes snap onto their boundary", () => {
  const geometry: Geometry = { type: "Polygon", coordinates: [
    [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
    [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
  ] };
  assert.deepEqual(nearestMapGeometryCoordinate(geometry, { x: 2, y: 2 }, projection), [2, 2]);
  assert.deepEqual(nearestMapGeometryCoordinate(geometry, { x: 5, y: 4.5 }, projection), [5, 4]);
});

test("MultiPolygon and GeometryCollection retain nearest component and ignore empty parts", () => {
  const geometry: Geometry = { type: "GeometryCollection", geometries: [
    { type: "MultiPoint", coordinates: [] },
    { type: "Point", coordinates: [50, 50] },
    { type: "MultiPolygon", coordinates: [[[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]]] },
  ] };
  assert.deepEqual(nearestMapGeometryCoordinate(geometry, { x: 1, y: -1 }, projection), [1, 0]);
});

test("dateline geometry snaps to the short visible segment and colocates equivalent world copies", () => {
  const result = selectNearestMapFeatures([line("dateline", [[179, 0], [-179, 0]]), point("same-place", [-180, 0]), point("not-here", [0, 0])], { x: 180, y: 1 }, projection);
  assert.deepEqual(ids(result), ["dateline", "same-place"]);
  assert.deepEqual(result?.coordinate, [180, 0]);
  assert.deepEqual(selectNearestMapFeatures([point("world-copy", [-179, 1])], { x: 541, y: 1 }, projection)?.coordinate, [541, 1]);
});

test("unproject keeps a Mercator line snap on the visible segment instead of interpolating latitude", () => {
  const mercator = {
    project: ([x, latitude]: [number, number]) => ({ x, y: Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) }),
    unproject: ({ x, y }: { x: number; y: number }): [number, number] => [x, (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI],
  };
  const projectedMiddle = { x: 0, y: mercator.project([0, 60]).y / 2 };
  const coordinate = nearestMapGeometryCoordinate({ type: "LineString", coordinates: [[0, 0], [0, 60]] }, { x: 1, y: projectedMiddle.y }, mercator)!;
  close(coordinate[0], 0);
  close(coordinate[1], mercator.unproject(projectedMiddle)[1]);
  assert.ok(Math.abs(coordinate[1] - 30) > 1, "latitude is not a geographic midpoint");
});

test("empty, invalid and out-of-range candidates fail closed without NaN pins", () => {
  assert.equal(selectNearestMapFeatures([], { x: 0, y: 0 }, projection), null);
  assert.equal(selectNearestMapFeatures([point("nan", [NaN, 1]), point("invalid-latitude", [0, 100])], { x: 0, y: 0 }, projection), null);
  assert.equal(selectNearestMapFeatures([point("point", [0, 0])], { x: NaN, y: 0 }, projection), null);
  assert.equal(selectNearestMapFeatures([point("far", [10, 0])], { x: 0, y: 0 }, { ...projection, maxDistancePx: 5 }), null);
  assert.equal(selectNearestMapFeatures([point("invalid-projection", [0, 0])], { x: 0, y: 0 }, { project: () => ({ x: Infinity, y: 0 }) }), null);
  assert.equal(nearestMapGeometryCoordinate(null, { x: 0, y: 0 }, projection), null);
  assert.deepEqual(nearestMapGeometryCoordinate({ type: "LineString", coordinates: [[0, 0], [0, 0]] }, { x: 1, y: 1 }, projection), [0, 0]);
});

test("exact recorded point coordinates prove colocation offline without a detail lookup or projection", () => {
  const anchor = { lngLat: [7, 50] as [number, number], coordinateExact: true };
  const offline = { project: () => { throw new Error("Exact point comparison must not require the map"); } };
  assert.equal(mapSelectionLocationMatch({ lngLat: [7, 50], coordinateExact: true }, anchor, offline), true);
  assert.equal(mapSelectionLocationMatch({ lngLat: [7.001, 50], coordinateExact: true }, anchor, offline), false);
  assert.equal(mapSelectionLocationMatch({ lngLat: [367, 50], coordinateExact: true }, anchor, offline), true);
});

test("tile points remain unconfirmed until both sides have canonical location evidence", () => {
  const tilePoint = { lngLat: [7, 50] as [number, number], geometry: { type: "Point" as const, coordinates: [7, 50] } };
  const exact = { ...tilePoint, coordinateExact: true };
  assert.equal(mapSelectionLocationMatch(tilePoint, exact, projection), null);
  assert.equal(mapSelectionLocationMatch(exact, tilePoint, projection), null);
  assert.equal(mapSelectionLocationMatch(tilePoint, tilePoint, projection), null);
});

test("identical rounded tile points are excluded when canonical detail points differ", () => {
  const geometry = { type: "Point" as const, coordinates: [7, 50] };
  const anchor = { geometry, lngLat: [7.0001, 50] as [number, number], resolvedGeometry: { type: "Point" as const, coordinates: [7.0001, 50] } };
  assert.equal(mapSelectionLocationMatch({ geometry, lngLat: [7, 50], resolvedGeometry: { type: "Point", coordinates: [7.0002, 50] } }, anchor, projection), false);
  assert.equal(mapSelectionLocationMatch({ geometry, lngLat: [7, 50], resolvedGeometry: { type: "Point", coordinates: [7.0001, 50] } }, anchor, projection), true);
});

test("a plant polygon rendered as a symbol compares its symbol anchor rather than its filled footprint", () => {
  const plant = {
    lngLat: [5, 5] as [number, number], coordinateExact: true, geometry: { type: "Point" as const, coordinates: [5, 5] },
    resolvedGeometry: { type: "Polygon" as const, coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] },
  };
  assert.equal(mapSelectionLocationMatch(plant, { lngLat: [5, 5], coordinateExact: true }, projection), true);
  assert.equal(mapSelectionLocationMatch(plant, { lngLat: [4, 5], coordinateExact: true }, projection), false);
});

test("a canonical polygon cannot prove the location of a rounded point symbol on either side", () => {
  const roundedSymbol = {
    lngLat: [5, 5] as [number, number], geometry: { type: "Point" as const, coordinates: [5, 5] },
    resolvedGeometry: { type: "Polygon" as const, coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] },
  };
  const exact = { lngLat: [5, 5] as [number, number], coordinateExact: true };
  assert.equal(mapSelectionLocationMatch(roundedSymbol, exact, projection), null);
  assert.equal(mapSelectionLocationMatch(exact, roundedSymbol, projection), null);
  assert.equal(mapSelectionLocationMatch(roundedSymbol, roundedSymbol, projection), null);
});

test("resolved lines join a shared crossing point and exclude a distinct parallel route", () => {
  const anchor = { lngLat: [0, 0] as [number, number], resolvedGeometry: { type: "LineString" as const, coordinates: [[-5, 0], [5, 0]] } };
  assert.equal(mapSelectionLocationMatch({ lngLat: [0, 0], resolvedGeometry: { type: "LineString", coordinates: [[0, -5], [0, 5]] } }, anchor, projection), true);
  assert.equal(mapSelectionLocationMatch({ lngLat: [0, 0], resolvedGeometry: { type: "LineString", coordinates: [[-5, 0.001], [5, 0.001]] } }, anchor, projection), false);
});

test("unusable canonical geometry or a failed projection cannot falsely disprove colocation", () => {
  const anchor = { lngLat: [0, 0] as [number, number], coordinateExact: true };
  assert.equal(mapSelectionLocationMatch({ lngLat: [0, 0], resolvedGeometry: { type: "GeometryCollection", geometries: [] } }, anchor, projection), null);
  assert.equal(mapSelectionLocationMatch({ lngLat: [0, 0], resolvedGeometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } }, anchor,
    { project: () => ({ x: NaN, y: NaN }) }), null);
});
