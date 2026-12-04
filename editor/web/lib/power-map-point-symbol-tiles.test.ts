import assert from "node:assert/strict";
import { test } from "node:test";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import { normalizePowerPointSymbolTile } from "./power-map-point-symbol-tiles.ts";

type XY = { x: number; y: number };
const ring = (coordinates: number[][]): XY[] => coordinates.map(([x, y]) => ({ x, y }));
const square = (x: number, y: number, side: number) => ring([[x, y], [x + side, y], [x + side, y + side], [x, y + side], [x, y]]);
function feature(type: number, geometry: XY[][], extra: Record<string, unknown> = {}): WritableFeature {
  return { id: 123, type, properties: { canonical_id: "plant-1", power: 100000, source_ids: '["osm","mastr"]', name: "Example", enabled: true, measurement: 1.25, ...extra }, loadGeometry: () => geometry };
}
function tile(layers: Record<string, WritableFeature[]>): Uint8Array {
  return fromVectorTileJs({ layers: Object.fromEntries(Object.entries(layers).map(([name, features]) => [name, {
    name, version: 2, extent: 8192, length: features.length, feature: (index: number) => features[index],
  }])) });
}
function parse(data: Uint8Array) { return new VectorTile(new Pbf(data)); }
function fields(data: Uint8Array, number: number): { payload: Uint8Array; encoded: Uint8Array }[] {
  const reader = new Pbf(data), results = [];
  while (reader.pos < reader.length) {
    const start = reader.pos, tag = reader.readVarint();
    const payload = (tag & 7) === 2 ? reader.readBytes() : undefined;
    if (payload === undefined) reader.skip(tag);
    if ((tag >>> 3) === number && payload) results.push({ payload, encoded: data.subarray(start, reader.pos) });
  }
  return results;
}
function layerFields(data: Uint8Array) {
  return fields(data, 3).map((field) => {
    const reader = new Pbf(field.payload);
    let name = "";
    reader.readFields((number) => { if (number === 1) name = reader.readString(); });
    return { ...field, name };
  });
}

test("one MultiPolygon feature becomes one area-weighted point with every property, ID and extent retained", () => {
  const original = tile({ plants: [feature(3, [square(0, 0, 4), square(10, 0, 8)])] });
  const snapshot = original.slice(), before = parse(original).layers.plants;
  const converted = normalizePowerPointSymbolTile(original), after = parse(converted).layers.plants;
  assert.deepEqual(original, snapshot, "render normalization cannot mutate the archive buffer");
  assert.equal(after.length, 1);
  assert.equal(after.extent, before.extent);
  assert.equal(after.version, before.version);
  assert.equal(after.feature(0).type, 1);
  assert.deepEqual(after.feature(0).loadGeometry().map((part) => part.map(({ x, y }) => [x, y])), [[[12, 4]]]);
  assert.deepEqual(after.feature(0).properties, before.feature(0).properties);
  assert.equal(after.feature(0).id, before.feature(0).id);
});

test("holes subtract area rather than attracting the marker towards their center", () => {
  const hole = ring([[12, 4], [12, 16], [20, 16], [20, 4], [12, 4]]);
  for (const reversed of [false, true]) {
    const geometry = [square(0, 0, 20), hole].map((part) => reversed ? [...part].reverse() : part);
    const output = parse(normalizePowerPointSymbolTile(tile({ gen_large: [feature(3, geometry)] }))).layers.gen_large.feature(0);
    assert.deepEqual(output.loadGeometry().map((part) => part.map(({ x, y }) => [x, y])), [[[8, 10]]]);
  }
});

test("unrelated layer bytes and untouched Point/MultiPoint/Line feature messages remain byte-identical", () => {
  const original = tile({
    lines_hv: [feature(2, [ring([[0, 0], [50, 50]])])],
    plants: [feature(1, [ring([[4, 5]])]), feature(1, [ring([[1, 2]]), ring([[3, 4]])]),
      feature(2, [ring([[5, 6], [7, 8]])]), feature(3, [square(0, 0, 4)])],
    areas: [feature(3, [square(0, 0, 100)])],
    raw_custom: [feature(3, [square(0, 0, 30)])],
  });
  const converted = normalizePowerPointSymbolTile(original);
  const before = layerFields(original), after = layerFields(converted);
  assert.deepEqual(after.map((layer) => layer.name), before.map((layer) => layer.name));
  for (const name of ["lines_hv", "areas", "raw_custom"]) {
    assert.deepEqual(after.find((layer) => layer.name === name)!.encoded, before.find((layer) => layer.name === name)!.encoded, name);
  }
  const oldFeatures = fields(before.find((layer) => layer.name === "plants")!.payload, 2);
  const newFeatures = fields(after.find((layer) => layer.name === "plants")!.payload, 2);
  for (let index = 0; index < 3; index++) assert.deepEqual(newFeatures[index].encoded, oldFeatures[index].encoded);
  const point = parse(converted).layers.plants.feature(1);
  assert.equal(point.toGeoJSON(0, 0, 0).geometry.type, "MultiPoint");
});

test("mixed infrastructure converts only cabinet polygons; unrelated polygons and points survive unchanged", () => {
  const original = tile({ infrastructure_other: [
    ...["cabinet", "distribution_cabinet", "cable_distribution_cabinet"].map((entity_type) => feature(3, [square(0, 0, 10)], { entity_type })),
    feature(3, [square(20, 20, 10)], { entity_type: "switch" }),
    feature(1, [ring([[1, 2]])], { entity_type: "cabinet" }),
  ] });
  const result = normalizePowerPointSymbolTile(original), layer = parse(result).layers.infrastructure_other;
  assert.deepEqual(Array.from({ length: layer.length }, (_, index) => layer.feature(index).type), [1, 1, 1, 3, 1]);
  const oldMessages = fields(layerFields(original)[0].payload, 2), newMessages = fields(layerFields(result)[0].payload, 2);
  assert.deepEqual(newMessages[3].encoded, oldMessages[3].encoded);
  assert.deepEqual(newMessages[4].encoded, oldMessages[4].encoded);
});

test("repeated unrelated layers and unknown top-level fields retain their original byte frames", () => {
  const untouched = tile({ raw_custom: [feature(3, [square(0, 0, 10)])] });
  const marker = tile({ plants: [feature(3, [square(10, 10, 20)])] });
  const unknown = new Pbf(); unknown.writeVarintField(99, 12345);
  const fields = unknown.finish();
  const original = new Uint8Array(untouched.length * 2 + marker.length + fields.length);
  original.set(untouched); original.set(marker, untouched.length);
  original.set(untouched, untouched.length + marker.length); original.set(fields, untouched.length * 2 + marker.length);
  const converted = normalizePowerPointSymbolTile(original), layers = layerFields(converted);
  const repeated = layers.filter((layer) => layer.name === "raw_custom");
  assert.equal(repeated.length, 2);
  for (const layer of repeated) assert.deepEqual(layer.encoded, untouched);
  assert.deepEqual(converted.subarray(converted.length - fields.length), fields);
});

test("degenerate polygon uses its bounding-box center; empty geometry gets no invented point", () => {
  const original = tile({ substations: [
    feature(3, [ring([[-4, 7], [10, 7], [-4, 7]])]), feature(3, []),
  ] });
  const result = normalizePowerPointSymbolTile(original), layer = parse(result).layers.substations;
  assert.deepEqual(layer.feature(0).loadGeometry().map((part) => part.map(({ x, y }) => [x, y])), [[[3, 7]]]);
  assert.equal(layer.feature(1).type, 3);
  assert.deepEqual(fields(layerFields(result)[0].payload, 2)[1].encoded, fields(layerFields(original)[0].payload, 2)[1].encoded);
});

test("all station marker layers normalize but no eligible polygon returns the exact original buffer", () => {
  const names = ["plants", "gen_xlarge", "gen_unknown", "substations", "converters", "transformers", "towers"];
  for (const name of names) assert.equal(parse(normalizePowerPointSymbolTile(tile({ [name]: [feature(3, [square(0, 0, 10)])] }))).layers[name].feature(0).type, 1);
  const unchanged = tile({ plants: [feature(1, [ring([[1, 2]]), ring([[3, 4]])])], areas: [feature(3, [square(0, 0, 10)])] });
  assert.equal(normalizePowerPointSymbolTile(unchanged), unchanged);
  const empty = new Uint8Array();
  assert.equal(normalizePowerPointSymbolTile(empty), empty);
});
