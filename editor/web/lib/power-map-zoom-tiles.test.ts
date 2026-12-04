import assert from "node:assert/strict";
import { test } from "node:test";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import { createPowerMapTileProtocol } from "./power-map-zoom-tiles.ts";

const ARCHIVE = "http://127.0.0.1:8765/releases/pinned-release/power.pmtiles";
const point = (id: string, power: number, x: number, y: number): WritableFeature => ({
  id: 123, type: 1, properties: { canonical_id: id, id: `grid:${id}`, power, source_ids: '["osm","mastr"]', energy_type: "pv" },
  loadGeometry: () => [[{ x, y }]],
});
const polygon = (id: string, x: number): WritableFeature => ({
  type: 3, properties: { canonical_id: id, power: 100000 },
  loadGeometry: () => [[{ x, y: 100 }, { x: x + 20, y: 100 }, { x: x + 20, y: 120 }, { x, y: 120 }, { x, y: 100 }]],
});
function tile(name: string, features: WritableFeature[], extent = 4096): Uint8Array {
  return fromVectorTileJs({ layers: { [name]: { name, version: 2, extent, length: features.length, feature: (index) => features[index] } } });
}
function parsed(data: unknown): VectorTile {
  assert.ok(data instanceof Uint8Array);
  return new VectorTile(new Pbf(data));
}
function fixture(base: Uint8Array, child: (z: number, x: number, y: number, signal: AbortSignal) => Promise<Uint8Array | undefined>, options = {}) {
  const calls: number[][] = [];
  const response = { data: base, cacheControl: "immutable", expires: "future" };
  const protocol = {
    tilev4: async () => response,
    get: (url: string) => { assert.equal(url, ARCHIVE); return { getZxy: async (z: number, x: number, y: number, signal: AbortSignal) => {
      calls.push([z, x, y]);
      const data = await child(z, x, y, signal);
      return data === undefined ? undefined : { data };
    } }; },
  } as unknown as Protocol;
  const handler = createPowerMapTileProtocol(protocol, options);
  const request = (z: number, x = 2, y = 3, controller = new AbortController()) => handler({ url: `pmtiles://${ARCHIVE}/${z}/${x}/${y}`, type: "arrayBuffer" }, controller);
  return { handler, request, calls, response };
}

test("zoom 4 appends large plant sites without changing base bytes, properties or geographic coordinates", async () => {
  const base = tile("gen_xlarge", [point("base", 200000, 10, 20)]);
  const originals = new Map<string, Uint8Array>();
  const f = fixture(base, async (z, x, y) => {
    assert.equal(z, 5);
    const data = tile("plants", [point(`${x}/${y}`, 100000, 1023, 2047), point("too-small", 99999, 20, 20)]);
    originals.set(`${x}/${y}`, data);
    return data;
  });
  const result = await f.request(4);
  assert.ok(result.data instanceof Uint8Array);
  assert.deepEqual(result.data.subarray(0, base.length), base);
  assert.equal(result.cacheControl, f.response.cacheControl);
  const layer = parsed(result.data).layers.plants;
  assert.equal(layer.length, 4);
  assert.equal(layer.extent, 8192);
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    const [x, y] = String(feature.properties.canonical_id).split("/").map(Number);
    const original = parsed(originals.get(`${x}/${y}`)).layers.plants.feature(0);
    assert.deepEqual(feature.properties, original.properties);
    assert.equal(feature.id, original.id);
    assert.deepEqual(feature.toGeoJSON(2, 3, 4), original.toGeoJSON(x, y, 5));
  }
  await f.request(4);
  assert.equal(f.calls.length, 4, "the same pinned parent can reuse its bridge after a style reload");
});

test("point-symbol view normalizes native and bridged polygon markers without changing metadata or other archives", async () => {
  const base = tile("plants", [polygon("native-site", 100)]);
  const f = fixture(base, async () => { throw new Error("No child read expected"); }, { pointSymbols: true });
  const result = await f.request(6);
  assert.equal(result.cacheControl, f.response.cacheControl);
  const feature = parsed(result.data).layers.plants.feature(0);
  assert.equal(feature.type, 1);
  assert.deepEqual(feature.properties, parsed(base).layers.plants.feature(0).properties);
  assert.deepEqual(feature.loadGeometry()[0].map(({ x, y }) => [x, y]), [[110, 110]]);
  assert.deepEqual((await f.request(6)).data, result.data, "reuse bounded render cache bytes on style reload");
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}`, type: "json" }, new AbortController()), f.response);
  assert.equal(await f.handler({ url: "pmtiles://https://example.org/other.pmtiles/6/2/3", type: "arrayBuffer" }, new AbortController()), f.response);
  assert.deepEqual(f.calls, []);

  const bridge = fixture(new Uint8Array(), async () => tile("plants", [polygon("bridge-site", 100)]), { pointSymbols: true });
  const bridged = parsed((await bridge.request(4)).data).layers.plants;
  assert.equal(bridged.extent, 8192);
  assert.equal(bridged.length, 4);
  for (let i = 0; i < bridged.length; i++) {
    assert.equal(bridged.feature(i).type, 1);
    assert.equal(bridged.feature(i).properties.power, 100000);
  }
});

test("a worker transfer cannot detach cached point-symbol tiles on subsequent loads", async () => {
  const base = tile("plants", [polygon("native-site", 100)]);
  const f = fixture(base, async () => { throw new Error("No child read expected"); }, { pointSymbols: true });
  const first = await f.request(6);
  assert.ok(first.data instanceof Uint8Array);
  const expected = first.data.slice();
  const transferred = structuredClone(first, { transfer: [first.data.buffer] });
  assert.equal(first.data.byteLength, 0, "worker handoff really detached the returned buffer");
  assert.deepEqual(transferred.data, expected);
  for (let i = 0; i < 3; i++) {
    const next = await f.request(6);
    assert.ok(next.data instanceof Uint8Array);
    assert.deepEqual(next.data, expected);
    assert.equal(parsed(next.data).layers.plants.feature(0).type, 1);
    structuredClone(next, { transfer: [next.data.buffer] });
  }
});

test("zoom 9 keeps only known power >=500 and deduplicates only identical point geometries", async () => {
  const f = fixture(new Uint8Array(), async (_z, x, y) => {
    if (y % 2 !== 0) return undefined;
    return x % 2 === 0
      ? tile("gen_small", [point("same", 500, 4096, 2048), point("low", 499, 0, 0)])
      : tile("gen_small", [point("same", 500, 0, 2048), point("same", 700, 200, 2048),
        { type: 1, properties: { canonical_id: "unknown" }, loadGeometry: () => [[{ x: 100, y: 100 }]] }]);
  });
  const layer = parsed((await f.request(9)).data).layers.gen_small;
  assert.equal(layer.length, 2);
  assert.deepEqual([layer.feature(0).properties.power, layer.feature(1).properties.power], [500, 700]);
  assert.deepEqual(layer.feature(0).loadGeometry()[0].map(({ x, y }) => [x, y]), [[4096, 2048]]);
  assert.deepEqual(layer.feature(1).loadGeometry()[0].map(({ x, y }) => [x, y]), [[4296, 2048]]);
});

test("all same-ID polygon fragments survive child boundaries and keep their geographic shape", async () => {
  const originals = new Map<string, Uint8Array>();
  const f = fixture(new Uint8Array(), async (_z, x, y) => {
    if (y % 2 !== 0) return undefined;
    const data = tile("plants", [polygon("one-site", x % 2 === 0 ? 4080 : 0)]);
    originals.set(`${x}/${y}`, data);
    return data;
  });
  const layer = parsed((await f.request(4)).data).layers.plants;
  assert.equal(layer.length, 2);
  for (let i = 0; i < layer.length; i++) {
    const x = 4 + i, y = 6;
    const original = parsed(originals.get(`${x}/${y}`)).layers.plants.feature(0);
    assert.deepEqual(layer.feature(i).toGeoJSON(2, 3, 4), original.toGeoJSON(x, y, 5));
  }
});

test("native target layers, including an empty layer, need no child requests", async () => {
  for (const base of [tile("gen_small", [point("native", 500, 1, 2)]), tile("gen_small", [])]) {
    const f = fixture(base, async () => { throw new Error("No child read expected"); });
    assert.equal(await f.request(9), f.response);
    assert.deepEqual(f.calls, []);
  }
});

test("other zooms, JSON and non-pinned archives remain exact vanilla responses", async () => {
  const f = fixture(tile("gen_small", []), async () => { throw new Error("No child read expected"); });
  for (const z of [3, 5, 8, 10, 11, 14]) assert.equal(await f.request(z), f.response);
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}`, type: "json" }, new AbortController()), f.response);
  for (const archive of ["http://127.0.0.1:8765/tiles/power.pmtiles", "https://example.org/other.pmtiles"]) {
    assert.equal(await f.handler({ url: `pmtiles://${archive}/9/2/3`, type: "arrayBuffer" }, new AbortController()), f.response);
  }
  assert.deepEqual(f.calls, []);
});

test("at most two child reads run across simultaneous parent requests", async () => {
  let active = 0, maximum = 0;
  const f = fixture(new Uint8Array(), async (_z, x, y) => {
    maximum = Math.max(maximum, ++active);
    await new Promise((resolve) => setTimeout(resolve, 2));
    active--;
    return tile("gen_small", [point(`${x}/${y}`, 500, 1, 2)]);
  });
  await Promise.all([f.request(9, 2, 3), f.request(9, 3, 3)]);
  assert.equal(maximum, 2);
  assert.equal(f.calls.length, 8);
});

test("cancellation aborts active children and prevents queued child reads", async () => {
  const f = fixture(new Uint8Array(), async (_z, _x, _y, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
  }));
  const controller = new AbortController();
  const request = f.request(9, 2, 3, controller);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.calls.length, 2);
  controller.abort();
  await assert.rejects(request, { name: "AbortError" });
  assert.equal(f.calls.length, 2);
  const cancelled = new AbortController(); cancelled.abort();
  await assert.rejects(f.request(9, 2, 3, cancelled), { name: "AbortError" });
  assert.equal(f.calls.length, 2);
});
