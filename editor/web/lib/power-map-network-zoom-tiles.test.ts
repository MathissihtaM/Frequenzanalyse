import assert from "node:assert/strict";
import { test } from "node:test";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import { createPowerMapNetworkTileProtocol, type PowerNetworkChildLoader } from "./power-map-network-zoom-tiles.ts";

const ARCHIVE = "http://127.0.0.1:8765/releases/test-rid/power.pmtiles";
const MiB = 1024 * 1024;
type Geometry = { x: number; y: number }[][];
type ChildLoader = (z: number, x: number, y: number, signal: AbortSignal) => Promise<Uint8Array | undefined>;

function line(id: number, canonicalId: string, geometry: Geometry, properties: Record<string, unknown> = {}): WritableFeature {
  return { id, type: 2, properties: { canonical_id: canonicalId, ...properties }, loadGeometry: () => geometry };
}

function tile(name: string, features: WritableFeature[], extent = 4096): Uint8Array {
  return fromVectorTileJs({ layers: { [name]: {
    name, version: 2, extent, length: features.length, feature: (index) => features[index],
  } } });
}

function parsed(data: unknown): VectorTile {
  assert.ok(data instanceof Uint8Array);
  return new VectorTile(new Pbf(data));
}

// VectorTile intentionally omits empty layers; inspect the protobuf itself to establish presence.
function layerNames(data: Uint8Array): string[] {
  const names: string[] = [];
  const reader = new Pbf(data);
  reader.readFields((tag) => {
    if (tag !== 3) return;
    const layerReader = new Pbf(reader.readBytes());
    layerReader.readFields((field) => {
      if (field === 1) names.push(layerReader.readString());
    });
  });
  return names;
}

function fixture(base: Uint8Array | ArrayBuffer, child: ChildLoader, options: { readChild?: PowerNetworkChildLoader; overview?: boolean } = {}) {
  const calls: { z: number; x: number; y: number; signal: AbortSignal }[] = [];
  const baseCalls: { url: string; controller: AbortController }[] = [];
  const response = { data: base, cacheControl: "immutable", expires: "future" };
  const protocol = {
    tilev4: async () => { throw new Error("The supplied loadBase callback must be used"); },
    get: (archive: string) => {
      assert.equal(archive, ARCHIVE);
      return { getZxy: async (z: number, x: number, y: number, signal: AbortSignal) => {
        calls.push({ z, x, y, signal });
        const data = await child(z, x, y, signal);
        return data === undefined ? undefined : { data };
      } };
    },
  } as unknown as Protocol;
  const loadBase: Protocol["tilev4"] = async (params, controller) => {
    baseCalls.push({ url: params.url, controller });
    // A custom base wrapper can return ArrayBuffer, unlike PMTiles' narrower
    // declared Uint8Array result; MapLibre accepts both binary representations.
    return response as Awaited<ReturnType<Protocol["tilev4"]>>;
  };
  const handler = createPowerMapNetworkTileProtocol(protocol, loadBase, options);
  const request = (z: number, x = 2, y = 3, controller = new AbortController()) =>
    handler({ url: `pmtiles://${ARCHIVE}/${z}/${x}/${y}`, type: "arrayBuffer" }, controller);
  return { handler, request, calls, baseCalls, response };
}

const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

for (const z of [8, 9]) {
  test(`zoom ${z} adds every native z10 line with exact GeoJSON, properties and feature IDs`, async () => {
    const factor = 2 ** (10 - z);
    const base = tile("lines_hv", [line(10, "native-hv", [[{ x: 17, y: 29 }, { x: 37, y: 53 }]], { voltage: 380000 })]);
    const originals = new Map<string, Uint8Array>();
    const f = fixture(base, async (childZ, x, y) => {
      assert.equal(childZ, 10);
      const extent = (x + y) % 2 ? 8192 : 4096;
      const data = tile("lines_lv", [
        line(1001, `${x}/${y}/10kV`, [[{ x: -7, y: 1023 }, { x: 1019, y: 2047 }, { x: extent + 11, y: 3001 }]], {
          source: "Liander", operator: "Liander N.V.", voltage: 10000, voltage_label: "10 kV",
          circuits: 2, underground: true, source_ids: '["liander:10kv","osm:123"]', length_m: 1203.25,
        }),
        line(1002, `${x}/${y}/400V`, [
          [{ x: 19, y: 37 }, { x: 1021, y: 4093 }],
          [{ x: 2053, y: -13 }, { x: 3059, y: 4001 }, { x: 3109, y: 4013 }],
        ], { source: "Liander", voltage: 400, voltage_label: "400 V", live: false, note: "Straße / kabel" }),
        line(1003, `${x}/${y}/other`, [[{ x: 83, y: 97 }, { x: 251, y: 509 }]], {
          source: "Stedin", operator: "Other provider", voltage: 230, rating: 0, arbitrary_metadata: "preserve me",
        }),
      ], extent);
      originals.set(`${x}/${y}`, data);
      return data;
    });

    const controller = new AbortController();
    const result = await f.request(z, 2, 3, controller);
    assert.ok(result.data instanceof Uint8Array);
    assert.deepEqual(result.data.subarray(0, base.byteLength), base, "original layers remain an exact byte prefix");
    assert.equal(result.cacheControl, f.response.cacheControl);
    assert.equal(result.expires, f.response.expires);
    assert.equal(f.baseCalls[0].controller, controller);
    assert.deepEqual(parsed(result.data).layers.lines_hv.feature(0).toGeoJSON(2, 3, z), parsed(base).layers.lines_hv.feature(0).toGeoJSON(2, 3, z));
    const added = parsed(result.data).layers.lines_lv;
    assert.equal(added.extent, 8192 * factor);
    assert.equal(added.length, factor * factor * 3);
    assert.equal(f.calls.length, factor * factor, "read all sixteen/four native child tiles");
    assert.deepEqual(new Set(f.calls.map(({ x, y }) => `${x}/${y}`)), new Set(
      Array.from({ length: factor * factor }, (_, index) => `${2 * factor + index % factor}/${3 * factor + Math.floor(index / factor)}`),
    ));
    for (let index = 0; index < added.length; index++) {
      const feature = added.feature(index);
      const [x, y, kind] = String(feature.properties.canonical_id).split("/");
      const originalIndex = kind === "10kV" ? 0 : kind === "400V" ? 1 : 2;
      const original = parsed(originals.get(`${x}/${y}`)).layers.lines_lv.feature(originalIndex);
      assert.equal(feature.type, 2);
      assert.equal(feature.id, original.id);
      assert.deepEqual(feature.properties, original.properties);
      assert.deepEqual(feature.toGeoJSON(2, 3, z), original.toGeoJSON(Number(x), Number(y), 10));
    }
  });
}

test("native lines_lv presence, including a raw empty layer, skips child reads and returns the original response", async () => {
  for (const features of [[], [line(42, "native", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]]) {
    const base = tile("lines_lv", features);
    assert.deepEqual(layerNames(base), ["lines_lv"]);
    if (features.length === 0) assert.equal(parsed(base).layers.lines_lv, undefined);
    const f = fixture(base, async () => { throw new Error("Native presence must prevent child reads"); });
    assert.equal(await f.request(8), f.response);
    assert.equal(await f.request(9), f.response);
    assert.equal(f.baseCalls.length, 2);
    assert.deepEqual(f.calls, []);
  }
});

test("other zooms, JSON, mutable paths and unrelated archives keep the vanilla response", async () => {
  const f = fixture(new Uint8Array(), async () => { throw new Error("Vanilla requests must not read children"); });
  for (const z of [0, 4, 7, 10, 11, 14]) assert.equal(await f.request(z, 0, 0), f.response);
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}`, type: "json" }, new AbortController()), f.response);
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}/8/2/3`, type: "json" }, new AbortController()), f.response);
  for (const archive of [
    "http://127.0.0.1:8765/tiles/power.pmtiles", "https://example.org/other.pmtiles",
    "http://127.0.0.1:8765/releases/test-rid/generation.pmtiles",
  ]) {
    assert.equal(await f.handler({ url: `pmtiles://${archive}/8/2/3`, type: "arrayBuffer" }, new AbortController()), f.response);
  }
  assert.deepEqual(f.calls, []);
});

test("missing native children or layers keep base bytes and cache the empty addition", async () => {
  const base = tile("lines_hv", [line(17, "high", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]);
  const f = fixture(base, async (_z, x) => x % 2 ? undefined : tile("unrelated", []));
  assert.equal(await f.request(9), f.response);
  assert.equal(await f.request(9), f.response);
  assert.equal(f.calls.length, 4);
  assert.equal(f.baseCalls.length, 2);
});

test("only identical transformed fragments with the same canonical ID are deduplicated", async () => {
  const f = fixture(new Uint8Array(), async (_z, x, y) => {
    if (y !== 6) return undefined;
    return x === 4
      ? tile("lines_lv", [line(77, "one-cable", [[{ x: 4090, y: 100 }, { x: 4106, y: 200 }]], { source: "Liander", voltage: 400 })])
      : tile("lines_lv", [
        line(77, "one-cable", [[{ x: -6, y: 100 }, { x: 10, y: 200 }]], { source: "Liander", voltage: 400 }),
        line(77, "one-cable", [[{ x: 10, y: 200 }, { x: 113, y: 317 }]], { source: "Liander", voltage: 400 }),
        line(78, "another-cable", [[{ x: -6, y: 100 }, { x: 10, y: 200 }]], { source: "Stedin", voltage: 400 }),
      ]);
  });
  const layer = parsed((await f.request(9)).data).layers.lines_lv;
  assert.equal(layer.length, 3);
  assert.deepEqual(Array.from({ length: layer.length }, (_, index) => layer.feature(index).properties.canonical_id), ["one-cable", "one-cable", "another-cable"]);
  assert.deepEqual(layer.feature(0).loadGeometry()[0].map(({ x, y }) => [x, y]), [[4090, 100], [4106, 200]]);
  assert.deepEqual(layer.feature(1).loadGeometry()[0].map(({ x, y }) => [x, y]), [[4106, 200], [4209, 317]]);
});

test("cached additions survive style reloads while each response uses its current base", async () => {
  const f = fixture(tile("lines_hv", [line(1, "base-1", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]),
    async (_z, x, y) => tile("lines_lv", [line(2, `${x}/${y}`, [[{ x: 1023, y: 2047 }, { x: 1029, y: 2051 }]])]));
  const first = await f.request(9);
  const nextBase = tile("lines_hv", [line(3, "base-2", [[{ x: 5, y: 6 }, { x: 7, y: 8 }]])]);
  f.response.data = nextBase;
  const second = await f.request(9);
  assert.ok(first.data instanceof Uint8Array && second.data instanceof Uint8Array);
  assert.deepEqual(second.data.subarray(0, nextBase.byteLength), nextBase);
  assert.deepEqual(parsed(second.data).layers.lines_lv.feature(0).toGeoJSON(2, 3, 9), parsed(first.data).layers.lines_lv.feature(0).toGeoJSON(2, 3, 9));
  assert.equal(f.calls.length, 4);
  assert.equal(f.baseCalls.length, 2);
});

test("the shared child/parent cache evicts old entries and refreshes recently used additions", async () => {
  const f = fixture(new Uint8Array(), async () => tile("lines_lv", [line(1, "cable", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]));
  for (let x = 0; x < 4; x++) await f.request(9, x, 0);
  assert.equal(f.calls.length, 16);
  await f.request(9, 0, 0);
  for (let x = 4; x < 9; x++) await f.request(9, x, 0);
  await f.request(9, 0, 0);
  assert.equal(f.calls.length, 36, "recently touched parent remains cached");
  await f.request(9, 1, 0);
  assert.equal(f.calls.length, 40, "oldest untouched parent and its child entries were evicted");
  for (let x = 9; x < 34; x++) await f.request(9, x, 0);
  const previousCalls = f.calls.length;
  await f.request(9, 0, 0);
  assert.equal(f.calls.length, previousCalls + 4, "more than 32 distinct parents cannot all remain cached");
});

test("z8 and z9 reuse shared native z10 lines-only child chunks", async () => {
  const f = fixture(new Uint8Array(), async (_z, x, y) => tile("lines_lv", [line(1, `${x}/${y}`, [[{ x: 13, y: 29 }, { x: 1031, y: 2047 }]])]));
  await f.request(8, 2, 3);
  assert.equal(f.calls.length, 16);
  const zoom9 = parsed((await f.request(9, 4, 6)).data).layers.lines_lv;
  assert.equal(zoom9.length, 4);
  assert.equal(f.calls.length, 16, "the four native children were already loaded for z8");
});

test("a supplied filtered child loader replaces archive reads and accepts ArrayBuffer data", async () => {
  const calls: number[][] = [];
  const base = tile("lines_hv", []);
  const readChild: PowerNetworkChildLoader = async (z, x, y, signal) => {
    assert.equal(signal.aborted, false);
    calls.push([z, x, y]);
    const data = tile("lines_lv", [line(9, `${x}/${y}`, [[{ x: 11, y: 13 }, { x: 1019, y: 2047 }]])]);
    return { data: data.slice().buffer };
  };
  const f = fixture(base.slice().buffer, async () => { throw new Error("The filtered loader must replace archive.getZxy"); }, { readChild });
  const result = await f.request(9);
  assert.equal(parsed(result.data).layers.lines_lv.length, 4);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(([z]) => z === 10));
  assert.deepEqual(f.calls, []);
  assert.ok(result.data instanceof Uint8Array);
  assert.deepEqual(result.data.subarray(0, base.byteLength), base);
});

test("addition cache also evicts at its 16 MiB byte budget", async () => {
  const large = tile("lines_lv", [line(1, "large-cable", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]], { note: "a".repeat(6 * MiB) })]);
  const f = fixture(new Uint8Array(), async (_z, x, y) => x % 2 === 0 && y % 2 === 0 ? large : undefined);
  for (let x = 0; x < 3; x++) await f.request(9, x, 0);
  assert.equal(f.calls.length, 12);
  await f.request(9, 2, 0);
  assert.equal(f.calls.length, 12, "latest parent is still cached");
  await f.request(9, 0, 0);
  assert.equal(f.calls.length, 16, "three six-MiB additions exceed the byte budget before reaching 32 entries");
});

test("no more than two child reads run globally across parents and protocol wrappers", async () => {
  let active = 0, maximum = 0;
  const child: ChildLoader = async (_z, x, y) => {
    maximum = Math.max(maximum, ++active);
    try {
      await new Promise((resolve) => setTimeout(resolve, 2));
      return tile("lines_lv", [line(1, `${x}/${y}`, [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]);
    } finally { active--; }
  };
  const first = fixture(new Uint8Array(), child);
  const second = fixture(new Uint8Array(), child);
  await Promise.all([first.request(8), first.request(9, 3, 3), second.request(9, 4, 3)]);
  assert.equal(maximum, 2);
  assert.equal(active, 0);
  assert.equal(first.calls.length + second.calls.length, 24);
});

test("abort reaches active child reads and prevents queued reads from starting", async () => {
  let aborted = 0;
  const f = fixture(new Uint8Array(), async (_z, _x, _y, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      aborted++;
      reject(new DOMException("cancelled", "AbortError"));
    }, { once: true });
  }));
  const controller = new AbortController();
  const pending = f.request(8, 2, 3, controller);
  await nextTurn();
  assert.equal(f.calls.length, 2);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await nextTurn();
  assert.equal(aborted, 2);
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(({ signal }) => signal.aborted));
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(f.request(9, 2, 3, cancelled), { name: "AbortError" });
  assert.equal(f.calls.length, 2);
});

test("a wholly queued parent can abort without consuming a child slot", async () => {
  const first = fixture(new Uint8Array(), async (_z, _x, _y, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
  }));
  const second = fixture(new Uint8Array(), async () => { throw new Error("Cancelled queued work must not start"); });
  const firstController = new AbortController();
  const firstResult = first.request(9, 2, 3, firstController).then(() => undefined, (error: unknown) => error);
  await nextTurn();
  assert.equal(first.calls.length, 2);
  const secondController = new AbortController();
  const queued = second.request(9, 3, 3, secondController);
  await nextTurn();
  assert.equal(second.calls.length, 0);
  secondController.abort();
  await assert.rejects(queued, { name: "AbortError" });
  firstController.abort();
  assert.equal((await firstResult as Error).name, "AbortError");
  await nextTurn();
  assert.equal(second.calls.length, 0);
  assert.equal(first.calls.length, 2);
});

test("cumulative native input may exceed 64 MiB when each child and the final lines remain within their limits", async () => {
  // A valid ignored protobuf field makes input bytes large without building huge line geometries.
  const padding = new Pbf();
  padding.writeBytesField(15, new Uint8Array(9 * MiB));
  const extra = padding.finish();
  const native = tile("lines_lv", [line(1, "cable", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]])]);
  const large = new Uint8Array(native.byteLength + extra.byteLength);
  large.set(native);
  large.set(extra, native.byteLength);
  const f = fixture(new Uint8Array(), async () => large);
  assert.equal(parsed((await f.request(8)).data).layers.lines_lv.length, 16);
  assert.equal(f.calls.length, 16);
});

test("an individual child exceeding 64 MiB fails explicitly and cancels queued siblings", async () => {
  // The limit must be checked before attempting to parse an oversized native tile.
  const oversized = new Uint8Array(64 * MiB + 1);
  const f = fixture(new Uint8Array(), async () => oversized);
  await assert.rejects(f.request(8), /64 MiB/);
  await nextTurn();
  assert.ok(f.calls.length < 16, "the size failure cancels remaining queued children");
});

test("parent line additions exceeding 16 MiB fail explicitly without truncating features", async () => {
  const left = tile("lines_lv", [line(1, "left", [[{ x: 1, y: 2 }, { x: 3, y: 4 }]], { note: "a".repeat(9 * MiB) })]);
  const right = tile("lines_lv", [line(2, "right", [[{ x: 5, y: 6 }, { x: 7, y: 8 }]], { note: "b".repeat(9 * MiB) })]);
  const f = fixture(new Uint8Array(), async (_z, x, y) => y === 6 ? (x === 4 ? left : right) : undefined);
  await assert.rejects(f.request(9), /16 MiB/);
  assert.equal(f.calls.length, 4);
});

test("compact overview groups only matching attributes and removes reversed or collapsed fragments", async () => {
  const attributes = {
    voltage: 400, voltage_v: 400, source_ids: '["liander"]', source_count: 1,
    admission_status: "enriched", entity_type: "cable", current_type: "ac", frequency_hz: 50,
  };
  const geometry: Geometry = [[{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 100, y: 0 }, { x: 100, y: 0 }]];
  const f = fixture(new Uint8Array(), async (_z, x, y) => {
    if (x !== 8 || y !== 12) return undefined;
    return tile("lines_lv", [
      line(1, "first", geometry, { ...attributes, id: "entity:1", name: "Detailed identity" }),
      line(2, "reverse", [[{ x: 100, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 0 }]], { ...attributes, name: "Other detail" }),
      line(3, "collapsed", [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], attributes),
      line(4, "connected", [[{ x: 100, y: 0 }, { x: 100, y: 100 }]], attributes),
      line(5, "other-voltage", geometry, { ...attributes, voltage: 10000, voltage_v: 10000 }),
      line(6, "other-source", geometry, { ...attributes, source_ids: '["stedin"]', source_count: 2 }),
      line(7, "other-admission", geometry, { ...attributes, admission_status: "baseline" }),
    ]);
  }, { overview: true });
  const layer = parsed((await f.request(8)).data).layers.lines_lv;
  assert.equal(layer.extent, 4096);
  assert.equal(layer.length, 4, "voltage, provenance and admission remain separate groups");
  let totalFragments = 0;
  for (let index = 0; index < layer.length; index++) {
    const feature = layer.feature(index);
    assert.equal(feature.id, undefined);
    assert.equal(feature.properties.network_overview, true);
    assert.equal(feature.properties.canonical_id, undefined);
    assert.equal(feature.properties.id, undefined);
    assert.equal(feature.properties.name, undefined);
    assert.deepEqual(Object.keys(feature.properties).sort(), [...Object.keys(attributes), "network_overview"].sort());
    const fragments = feature.loadGeometry().map((fragment) => fragment.map(({ x, y }) => [x, y]));
    totalFragments += fragments.length;
    const originalGroup = feature.properties.voltage === 400 && feature.properties.source_ids === '["liander"]'
      && feature.properties.admission_status === "enriched";
    assert.deepEqual(fragments, originalGroup ? [[[0, 0], [25, 0]], [[25, 0], [25, 25]]] : [[[0, 0], [25, 0]]]);
    if (originalGroup) assert.deepEqual(feature.properties, { ...attributes, network_overview: true });
  }
  assert.equal(totalFragments, 5, "a reversed duplicate and zero-length fragment disappear while connected segments survive");
  assert.equal(f.calls.length, 16);
});

test("overview mode leaves native zoom 10 geometry, properties and identity exact", async () => {
  const base = tile("lines_lv", [line(77, "native-detail", [[{ x: 1023, y: 2047 }, { x: 1031, y: 2059 }]], {
    voltage: 400, name: "Detailed cable", source_ids: '["liander"]', admission_status: "enriched",
  })]);
  const f = fixture(base, async () => { throw new Error("Native zoom 10 must not load child tiles"); }, { overview: true });
  assert.equal(await f.request(10), f.response);
  assert.deepEqual(f.calls, []);
});
