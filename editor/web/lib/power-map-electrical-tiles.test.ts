import assert from "node:assert/strict";
import { test } from "node:test";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import networkOverrides from "./map-network-overrides.json";
import { createPowerMapElectricalTileProtocol } from "./power-map-electrical-tiles.ts";

const RID = networkOverrides.release_id;
const ORIGIN = "http://127.0.0.1:8765";
const ARCHIVE = `${ORIGIN}/releases/${RID}/power.pmtiles`;
const MiB = 1024 * 1024;
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));
const cid = (value: number) => `g_${value.toString(16).padStart(24, "0")}`;
const dc = { voltage_v: 320000, current_type: "dc", frequency_hz: 0, frequency_values_hz: "[0]" };
type RetryOptions = {
  now?: () => number;
  waitForRetry?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
};

function line(canonicalId: string, extra: Record<string, unknown> = {}, id = 123): WritableFeature {
  return {
    id, type: 2, properties: { canonical_id: canonicalId, voltage: 320000, source_ids: '["osm"]', name: "Aachen–Lüttich", ...extra },
    loadGeometry: () => [
      [{ x: -17, y: 1023 }, { x: 2053, y: 4091 }, { x: 8203, y: 8197 }],
      [{ x: 87, y: -13 }, { x: 1009, y: 2017 }],
    ],
  };
}

function tile(layers: Record<string, WritableFeature[]>): Uint8Array {
  return fromVectorTileJs({ layers: Object.fromEntries(Object.entries(layers).map(([name, features]) => [name, {
    name, version: 2, extent: 8192, length: features.length, feature: (index: number) => features[index],
  }])) });
}

function parsed(data: unknown): VectorTile {
  assert.ok(data instanceof Uint8Array);
  return new VectorTile(new Pbf(data));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.byteLength; }
  return result;
}

function framed(number: number, payload: Uint8Array): Uint8Array {
  const writer = new Pbf();
  writer.writeBytesField(number, payload);
  return writer.finish();
}

function fields(data: Uint8Array, number?: number) {
  const reader = new Pbf(data);
  const results: { number: number; payload?: Uint8Array; encoded: Uint8Array }[] = [];
  while (reader.pos < reader.length) {
    const start = reader.pos, tag = reader.readVarint();
    const payload = (tag & 7) === 2 ? reader.readBytes() : undefined;
    if (payload === undefined) reader.skip(tag);
    if (number === undefined || (tag >>> 3) === number) results.push({ number: tag >>> 3, payload, encoded: data.subarray(start, reader.pos) });
  }
  return results;
}

function layerFields(data: Uint8Array) {
  return fields(data, 3).map((field) => {
    assert.ok(field.payload);
    const reader = new Pbf(field.payload);
    let name = "";
    reader.readFields((number) => { if (number === 1) name = reader.readString(); });
    return { ...field, payload: field.payload, name };
  });
}

function decorateUnknownFields(data: Uint8Array): Uint8Array {
  const unknown = new Pbf();
  unknown.writeVarintField(99, 98765);
  unknown.writeBytesField(98, new Uint8Array([0, 255, 128, 1]));
  const extra = unknown.finish();
  const layers = layerFields(data).map((layer) => {
    if (layer.name !== "lines_hv") return layer.encoded;
    let index = 0;
    const parts = fields(layer.payload).map((field) => {
      if (field.number !== 2 || index++ !== 0) return field.encoded;
      assert.ok(field.payload);
      return framed(2, concat(field.payload, extra));
    });
    return framed(3, concat(...parts, extra));
  });
  return concat(...layers, extra);
}

function requestedIds(input: Parameters<typeof fetch>[0]): string[] {
  const url = new URL(String(input));
  assert.equal(url.origin, ORIGIN);
  assert.equal(url.pathname, `/releases/${RID}/line-electrical.json`);
  const value = url.searchParams.get("ids");
  assert.ok(value);
  return value.split(",");
}

function payload(ids: string[], entry: unknown = dc): Response {
  return Response.json({ release_id: RID, entries: Object.fromEntries(ids.map((id) => [id, entry])) });
}

function fixture(base: Uint8Array, fetchTile: typeof fetch = async () => { throw new Error("No electrical lookup expected"); }, options: RetryOptions = {}) {
  const calls: { url: string; options?: RequestInit }[] = [];
  const baseCalls: { url: string; controller: AbortController }[] = [];
  const response = { data: base, cacheControl: "immutable", expires: "future" };
  const loadBase: Protocol["tilev4"] = async (params, controller) => {
    baseCalls.push({ url: params.url, controller });
    return response;
  };
  const fetch: typeof globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), options: init });
    return fetchTile(input, init);
  };
  const handler = createPowerMapElectricalTileProtocol(loadBase, { fetch, ...options });
  const request = (controller = new AbortController(), x = 2, y = 3, z = 10) => handler({ url: `pmtiles://${ARCHIVE}/${z}/${x}/${y}`, type: "arrayBuffer" }, controller);
  return { handler, request, calls, baseCalls, response };
}

test("DC frequency zero fills only missing attributes while geometry, IDs and unknown protobuf frames stay exact", async () => {
  const base = decorateUnknownFields(tile({
    lines_hv: [line(cid(1)), line(cid(2), { current_type: "dc", frequency_hz: 0 }),
      { ...line(cid(3)), type: 1, loadGeometry: () => [[{ x: 17, y: 29 }]] }, line(cid(4), { voltage: 400 })],
    lines_lv: [line(cid(5))],
    raw_custom: [{ ...line(cid(6)), type: 1, loadGeometry: () => [[{ x: 31, y: 43 }]] }],
  }));
  const snapshot = base.slice();
  const f = fixture(base, async (input) => {
    assert.deepEqual(requestedIds(input), [cid(1)]);
    return payload([cid(1)]);
  });
  const controller = new AbortController();
  const result = await f.request(controller);
  assert.ok(result.data instanceof Uint8Array);
  assert.deepEqual(base, snapshot, "the immutable input buffer cannot be mutated");
  assert.equal(result.cacheControl, "immutable");
  assert.equal(result.expires, "future");
  assert.equal(f.baseCalls[0].controller, controller);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].options?.credentials, "omit");
  assert.ok(f.calls[0].options?.signal instanceof AbortSignal);
  assert.equal(f.calls[0].options?.method ?? "GET", "GET");
  const oldLayers = layerFields(base), newLayers = layerFields(result.data);
  assert.deepEqual(newLayers.map(({ name }) => name), oldLayers.map(({ name }) => name));
  for (const name of ["lines_lv", "raw_custom"]) {
    assert.deepEqual(newLayers.find((layer) => layer.name === name)!.encoded, oldLayers.find((layer) => layer.name === name)!.encoded);
  }
  const oldLayer = oldLayers.find((layer) => layer.name === "lines_hv")!.payload;
  const newLayer = newLayers.find((layer) => layer.name === "lines_hv")!.payload;
  const oldFeatures = fields(oldLayer, 2), newFeatures = fields(newLayer, 2);
  for (let index = 1; index < oldFeatures.length; index++) assert.deepEqual(newFeatures[index].encoded, oldFeatures[index].encoded);
  assert.ok(oldFeatures[0].payload && newFeatures[0].payload);
  assert.deepEqual(fields(newFeatures[0].payload).filter((field) => field.number !== 2).map((field) => field.encoded),
    fields(oldFeatures[0].payload).filter((field) => field.number !== 2).map((field) => field.encoded));
  for (const number of [1, 3, 4, 5, 15, 98, 99]) {
    const originals = fields(oldLayer, number).map((field) => field.encoded);
    assert.deepEqual(fields(newLayer, number).slice(0, originals.length).map((field) => field.encoded), originals);
  }
  for (const number of [98, 99]) assert.deepEqual(fields(result.data, number).map((field) => field.encoded), fields(base, number).map((field) => field.encoded));
  const before = parsed(base).layers.lines_hv.feature(0), after = parsed(result.data).layers.lines_hv.feature(0);
  assert.equal(after.id, before.id);
  assert.equal(after.type, before.type);
  assert.deepEqual(after.loadGeometry(), before.loadGeometry());
  assert.deepEqual(after.properties, { ...before.properties, ...dc });
  assert.deepEqual(after.toGeoJSON(2, 3, 10).geometry, before.toGeoJSON(2, 3, 10).geometry);
});

test("mixed-frequency evidence remains mixed and receives no invented scalar frequency", async () => {
  const entry = { voltage_v: 320000, current_type: "mixed", frequency_values_hz: "[0,50]" };
  const base = tile({ lines_mv: [line(cid(100))] });
  const f = fixture(base, async (input) => payload(requestedIds(input), entry));
  const result = await f.request();
  const feature = parsed(result.data).layers.lines_mv.feature(0);
  assert.equal(feature.properties.current_type, "mixed");
  assert.equal(feature.properties.frequency_hz, undefined);
  assert.equal(feature.properties.frequency_values_hz, "[0,50]");
  assert.equal(feature.properties.voltage, 320000);
  assert.deepEqual(feature.loadGeometry(), parsed(base).layers.lines_mv.feature(0).loadGeometry());
});

test("compatible partial fields fill their counterpart while existing values remain unchanged", async () => {
  const base = tile({ lines_hvdc: [line(cid(200), { current_type: "dc", voltage_v: 320000 }), line(cid(201), { frequency_hz: 0 })] });
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  const layer = parsed((await f.request()).data).layers.lines_hvdc;
  assert.equal(layer.feature(0).properties.current_type, "dc");
  assert.equal(layer.feature(0).properties.frequency_hz, 0);
  assert.equal(layer.feature(0).properties.voltage_v, 320000);
  assert.equal(layer.feature(1).properties.current_type, "dc");
  assert.equal(layer.feature(1).properties.frequency_hz, 0);
});

test("backend evidence contradicting a partial native current or frequency leaves the original feature exact", async () => {
  const base = tile({ lines_hv: [line(cid(300), { current_type: "ac" }), line(cid(301), { frequency_hz: 50 })] });
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  assert.deepEqual(await f.request(), f.response);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(await f.request(), f.response);
  assert.equal(f.calls.length, 1, "validated evidence can be cached even when native fields prevent an addition");
  assert.equal(f.baseCalls.length, 1, "a finished unchanged tile also skips the base loader");
});

test("native mixed, AC or malformed frequency lists cannot acquire a conflicting DC claim", async () => {
  const base = tile({ lines_hv: [
    line(cid(7000), { frequency_values_hz: "[0,50]" }),
    line(cid(7001), { frequency_values_hz: "[50]" }),
    line(cid(7002), { frequency_values_hz: "not JSON" }),
  ] });
  const snapshot = base.slice();
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  assert.deepEqual(await f.request(), f.response, "conflicting lists retain every original response value");
  assert.deepEqual(base, snapshot);
  assert.equal(f.calls.length, 1);
  const layer = parsed(base).layers.lines_hv;
  for (let index = 0; index < layer.length; index++) {
    assert.equal(layer.feature(index).properties.current_type, undefined);
    assert.equal(layer.feature(index).properties.frequency_hz, undefined);
  }
});

test("future native electrical fields and nonqualifying layers or identities require no lookup", async () => {
  const complete = line(cid(400), { current_type: "dc", frequency_hz: 0 });
  const base = tile({
    lines_hv: [complete, line(cid(401), { voltage: 49999 }), line("not-a-canonical-grid-id"),
      line("g_123"), line(`g_${"A".repeat(24)}`), line(cid(402), { voltage: "unknown" }),
      { ...line(cid(403)), type: 1, loadGeometry: () => [[{ x: 1, y: 2 }]] }],
    lines_lv: [line(cid(404))], lines_custom: [line(cid(405))], substations: [line(cid(406))],
  });
  const f = fixture(base);
  assert.deepEqual(await f.request(), f.response);
  assert.deepEqual(f.calls, []);
});

test("other releases, archive paths and JSON requests return the exact vanilla response", async () => {
  const f = fixture(tile({ lines_hv: [line(cid(500))] }));
  for (const archive of [
    `${ORIGIN}/releases/other-release/power.pmtiles`, `${ORIGIN}/tiles/power.pmtiles`,
    `${ORIGIN}/releases/${RID}/world.pmtiles`, `${ARCHIVE}?token=value`, `${ARCHIVE}#fragment`,
    `https://user:password@grid.example/releases/${RID}/power.pmtiles`,
  ]) assert.equal(await f.handler({ url: `pmtiles://${archive}/10/2/3`, type: "arrayBuffer" }, new AbortController()), f.response);
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}`, type: "json" }, new AbortController()), f.response);
  assert.equal(await f.handler({ url: `pmtiles://${ARCHIVE}/10/2/3`, type: "json" }, new AbortController()), f.response);
  assert.deepEqual(f.calls, []);
});

test("unique canonical IDs across layers are requested in batches of at most 256", async () => {
  const ids = Array.from({ length: 257 }, (_, index) => cid(1000 + index));
  const base = tile({ lines_hv_plus: ids.map((id) => line(id)), lines_mv_high: [line(ids[0]), line(ids[256])] });
  const batches: string[][] = [];
  const f = fixture(base, async (input) => {
    const batch = requestedIds(input);
    batches.push(batch);
    return payload(batch);
  });
  const result = await f.request();
  assert.equal(batches.length, 2);
  assert.deepEqual(batches.map((batch) => batch.length).sort((a, b) => a - b), [1, 256]);
  assert.deepEqual(new Set(batches.flat()), new Set(ids));
  assert.equal(batches.flat().length, 257);
  for (const name of ["lines_hv_plus", "lines_mv_high"]) {
    const layer = parsed(result.data).layers[name];
    for (let index = 0; index < layer.length; index++) assert.equal(layer.feature(index).properties.frequency_hz, 0);
  }
});

test("both positive evidence and explicit null are cached across tile requests", async () => {
  const first = cid(2000), missing = cid(2001);
  const base = tile({ lines_hv: [line(first), line(missing)] });
  const f = fixture(base, async (input) => Response.json({ release_id: RID,
    entries: Object.fromEntries(requestedIds(input).map((id) => [id, id === first ? dc : null])) }));
  const initial = await f.request();
  assert.equal(parsed(initial.data).layers.lines_hv.feature(0).properties.current_type, "dc");
  assert.equal(parsed(initial.data).layers.lines_hv.feature(1).properties.current_type, undefined);
  f.response.data = tile({ lines_hv: [line(missing), line(first, { name: "Current native name" }, 456)] });
  const next = parsed((await f.request(new AbortController(), 3)).data).layers.lines_hv;
  assert.equal(next.feature(0).properties.current_type, undefined);
  assert.equal(next.feature(1).properties.current_type, "dc");
  assert.equal(next.feature(1).properties.name, "Current native name");
  assert.equal(next.feature(1).id, 456);
  assert.equal(f.calls.length, 1);
});

test("cached electrical evidence produces a fresh transferable enriched buffer on every request", async () => {
  const base = tile({ lines_hv: [line(cid(9000))] });
  const snapshot = base.slice();
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  const buffers: ArrayBuffer[] = [];
  for (let index = 0; index < 3; index++) {
    const result = await f.request();
    assert.ok(result.data instanceof Uint8Array);
    assert.equal(result.cacheControl, "immutable");
    assert.equal(result.expires, "future");
    const buffer = result.data.buffer;
    assert.ok(buffer instanceof ArrayBuffer);
    assert.ok(!buffers.includes(buffer));
    const transferred = structuredClone(result, { transfer: [buffer] });
    assert.equal(parsed(transferred.data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
    assert.throws(() => new Uint8Array(buffer), TypeError);
    assert.deepEqual(base, snapshot, "transferring an enriched response cannot detach the native input");
    buffers.push(buffer);
  }
  assert.equal(f.calls.length, 1);
  assert.equal(f.baseCalls.length, 1, "warm finished tiles bypass the base loader and input scan");
});

test("cached null evidence preserves fresh transferable buffers supplied by the vanilla loader", async () => {
  const base = tile({ lines_hv: [line(cid(9001))] });
  let fetchCalls = 0;
  let baseCalls = 0;
  const loadBase: Protocol["tilev4"] = async () => { baseCalls++; return { data: base.slice() }; };
  const handler = createPowerMapElectricalTileProtocol(loadBase, { fetch: async (input) => {
    fetchCalls++;
    return payload(requestedIds(input), null);
  } });
  for (let index = 0; index < 3; index++) {
    const result = await handler({ url: `pmtiles://${ARCHIVE}/10/2/3`, type: "arrayBuffer" }, new AbortController());
    assert.ok(result.data instanceof Uint8Array);
    assert.deepEqual(result.data, base);
    const buffer = result.data.buffer;
    assert.ok(buffer instanceof ArrayBuffer);
    const transferred = structuredClone(result, { transfer: [buffer] });
    assert.deepEqual(transferred.data, base);
    assert.throws(() => new Uint8Array(buffer), TypeError);
  }
  assert.equal(fetchCalls, 1);
  assert.equal(baseCalls, 1);
});

test("finished native tiles own private bytes and metadata independent of input and returned-buffer mutations", async () => {
  const base = tile({ lines_hv: [line(cid(9100), { current_type: "dc", frequency_hz: 0 })] });
  const snapshot = base.slice(), f = fixture(base);
  const first = await f.request();
  assert.notEqual(first, f.response);
  assert.ok(first.data instanceof Uint8Array);
  assert.notEqual(first.data.buffer, base.buffer);
  assert.deepEqual(first.data, snapshot);
  base.fill(0);
  first.data.fill(255);
  f.response.cacheControl = "changed";
  f.response.expires = "changed";
  const second = await f.request();
  assert.ok(second.data instanceof Uint8Array);
  assert.deepEqual(second.data, snapshot);
  assert.equal(second.cacheControl, "immutable");
  assert.equal(second.expires, "future");
  second.data.fill(254);
  const third = await f.request();
  assert.ok(third.data instanceof Uint8Array);
  assert.deepEqual(third.data, snapshot);
  assert.notEqual(third.data.buffer, second.data.buffer);
  assert.equal(f.baseCalls.length, 1);
  assert.deepEqual(f.calls, []);
});

test("the finished-tile cache uses full z/x/y URLs and evicts at 32 entries with LRU refresh", async () => {
  const f = fixture(new Uint8Array());
  for (let x = 0; x < 32; x++) await f.request(new AbortController(), x, 0);
  assert.equal(f.baseCalls.length, 32);
  await f.request(new AbortController(), 0, 0);
  await f.request(new AbortController(), 32, 0);
  await f.request(new AbortController(), 0, 0);
  assert.equal(f.baseCalls.length, 33, "recently touched tile survives the 33rd insertion");
  await f.request(new AbortController(), 1, 0);
  assert.equal(f.baseCalls.length, 34, "the oldest untouched tile was evicted");
  await f.request(new AbortController(), 1, 1);
  await f.request(new AbortController(), 1, 1, 11);
  assert.equal(f.baseCalls.length, 36, "different y and z values cannot reuse another tile's bytes");
  assert.deepEqual(f.calls, []);
});

function paddedTile(size: number, native: Uint8Array = new Uint8Array()): Uint8Array {
  // Unknown field 99 is valid protobuf and needs no feature/geometry decoding.
  let paddingLength = size - native.byteLength - 6;
  let header: Uint8Array;
  for (;;) {
    const writer = new Pbf();
    writer.writeVarint((99 << 3) | 2);
    writer.writeVarint(paddingLength);
    header = writer.finish();
    const adjusted = size - native.byteLength - header.byteLength;
    if (adjusted === paddingLength) break;
    paddingLength = adjusted;
  }
  const result = new Uint8Array(size);
  result.set(native);
  result.set(header, native.byteLength);
  return result;
}

test("the finished-tile cache evicts at 64 MiB before reaching its entry-count limit", async () => {
  const f = fixture(paddedTile(24 * MiB));
  for (let x = 0; x < 3; x++) {
    const result = await f.request(new AbortController(), x, 0);
    assert.ok(result.data instanceof Uint8Array);
    assert.equal(result.data.byteLength, 24 * MiB);
  }
  assert.equal(f.baseCalls.length, 3);
  await f.request(new AbortController(), 2, 0);
  assert.equal(f.baseCalls.length, 3, "newest 24-MiB tile is cached");
  await f.request(new AbortController(), 0, 0);
  assert.equal(f.baseCalls.length, 4, "three 24-MiB tiles exceed the byte limit");
  assert.deepEqual(f.calls, []);
});

test("a successful enriched output over 64 MiB is fresh and skips finished-tile caching", async () => {
  const native = tile({ lines_hv: [line(cid(9200))] });
  const base = paddedTile(64 * MiB, native);
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  for (let index = 0; index < 2; index++) {
    const result = await f.request();
    assert.ok(result.data instanceof Uint8Array);
    assert.ok(result.data.byteLength > 64 * MiB);
    assert.notEqual(result.data.buffer, base.buffer);
    assert.equal(parsed(result.data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
  }
  assert.equal(f.baseCalls.length, 2, "outputs above the finished-cache byte budget are not retained");
  assert.equal(f.calls.length, 1, "the smaller electrical evidence remains reusable");
});

test("the electrical evidence cache evicts old entries after 8192 canonical IDs", async () => {
  const ids = Array.from({ length: 8193 }, (_, index) => cid(100000 + index));
  const f = fixture(tile({ lines_hv: ids.map((id) => line(id)) }), async (input) => payload(requestedIds(input), null));
  assert.deepEqual(await f.request(), f.response);
  assert.equal(f.calls.length, 33);
  f.response.data = tile({ lines_hv: [line(ids.at(-1)!)] });
  assert.deepEqual(await f.request(new AbortController(), 3), f.response);
  assert.equal(f.calls.length, 33);
  f.response.data = tile({ lines_hv: [line(ids[0])] });
  assert.deepEqual(await f.request(new AbortController(), 4), f.response);
  assert.equal(f.calls.length, 34, "the oldest of 8193 entries cannot remain cached");
});

test("invalid response releases or electrical values fail safely and never poison the cache", async () => {
  const invalid = [
    { voltage_v: 49999, current_type: "dc", frequency_hz: 0 },
    { voltage_v: 320000, current_type: "invalid" },
    { voltage_v: 320000, current_type: ["dc"] },
    { voltage_v: 320000, current_type: "dc", frequency_hz: 50 },
    { voltage_v: 320000, current_type: "ac", frequency_hz: 0 },
    { voltage_v: 320000, current_type: "mixed", frequency_hz: 50 },
    { voltage_v: 320000, frequency_hz: -1 },
    { voltage_v: 320000, frequency_hz: "0" },
    { voltage_v: 320000, frequency_values_hz: "not JSON" },
    { voltage_v: 320000, frequency_values_hz: "[]" },
    { voltage_v: 320000, frequency_values_hz: JSON.stringify(Array(65).fill(0)) },
    { voltage_v: 320000, frequency_values_hz: `[0${" ".repeat(2048)}]` },
  ];
  for (let index = 0; index < invalid.length + 2; index++) {
    const id = cid(3000 + index), base = tile({ lines_hv: [line(id)] });
    const snapshot = base.slice();
    let attempt = 0;
    const f = fixture(base, async (input) => {
      if (++attempt > 1) return payload(requestedIds(input));
      if (index === invalid.length) return Response.json({ release_id: "wrong-release", entries: { [id]: dc } });
      if (index === invalid.length + 1) return Response.json({ release_id: RID, entries: {} });
      return payload([id], invalid[index]);
    });
    await assert.rejects(f.request(), /electrical|payload|invalid|release|frequency|voltage|entry|missing|JSON/i);
    assert.deepEqual(base, snapshot);
    assert.equal(parsed((await f.request()).data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
    assert.equal(f.calls.length, 2, "invalid evidence must not be cached as a miss");
  }
});

test("at most two HTTP lookups run globally across electrical wrapper instances", async () => {
  let active = 0, maximum = 0;
  const fetchTile: typeof fetch = async (input) => {
    maximum = Math.max(maximum, ++active);
    try {
      await new Promise((resolve) => setTimeout(resolve, 2));
      return payload(requestedIds(input));
    } finally { active--; }
  };
  const fixtures = [4000, 4001, 4002].map((id) => fixture(tile({ lines_hv: [line(cid(id))] }), fetchTile));
  await Promise.all(fixtures.map((f) => f.request()));
  assert.equal(maximum, 2);
  assert.equal(active, 0);
  assert.equal(fixtures.reduce((sum, f) => sum + f.calls.length, 0), 3);
});

test("concurrent consumers share one lookup and cancelling one does not abort the other", async () => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  const f = fixture(tile({ lines_hv: [line(cid(4500))] }), async (input, options) => {
    await ready;
    assert.equal(options?.signal?.aborted, false);
    return payload(requestedIds(input));
  });
  const firstController = new AbortController();
  const first = f.request(firstController);
  const second = f.request();
  await nextTurn();
  assert.equal(f.calls.length, 1);
  firstController.abort();
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(f.calls[0].options?.signal?.aborted, false);
  release();
  assert.equal(parsed((await second).data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
  await f.request();
  assert.equal(f.calls.length, 1);
});

test("cancelling every shared consumer aborts the lookup and a later request can retry", async () => {
  let attempt = 0;
  const f = fixture(tile({ lines_hv: [line(cid(4600))] }), async (input, options) => {
    if (++attempt > 1) return payload(requestedIds(input));
    return new Promise((_resolve, reject) => {
      assert.ok(options?.signal);
      options.signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
    });
  });
  const controllers = [new AbortController(), new AbortController()];
  const pending = controllers.map((controller) => f.request(controller).then(() => undefined, (error: unknown) => error));
  await nextTurn();
  assert.equal(f.calls.length, 1);
  for (const controller of controllers) controller.abort();
  for (const error of await Promise.all(pending)) assert.equal((error as Error).name, "AbortError");
  await nextTurn();
  assert.equal(f.calls[0].options?.signal?.aborted, true);
  assert.equal(parsed((await f.request()).data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
  assert.equal(f.calls.length, 2);
});

test("aborting a queued electrical request consumes no HTTP slot and active requests receive abort", async () => {
  const blocking: typeof fetch = async (_input, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    options.signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
  });
  const first = fixture(tile({ lines_hv: [line(cid(5000))] }), blocking);
  const second = fixture(tile({ lines_hv: [line(cid(5001))] }), blocking);
  const queued = fixture(tile({ lines_hv: [line(cid(5002))] }));
  const controllers = [new AbortController(), new AbortController(), new AbortController()];
  const pending = [first.request(controllers[0]), second.request(controllers[1])].map((request) => request.then(() => undefined, (error: unknown) => error));
  await nextTurn();
  assert.equal(first.calls.length + second.calls.length, 2);
  const queuedRequest = queued.request(controllers[2]);
  await nextTurn();
  assert.equal(queued.calls.length, 0);
  controllers[2].abort();
  await assert.rejects(queuedRequest, { name: "AbortError" });
  controllers[0].abort(); controllers[1].abort();
  for (const error of await Promise.all(pending)) assert.equal((error as Error).name, "AbortError");
  assert.ok([...first.calls, ...second.calls].every(({ options }) => options?.signal?.aborted));
  await nextTurn();
  assert.equal(queued.calls.length, 0);
  const cancelled = new AbortController(); cancelled.abort();
  await assert.rejects(first.request(cancelled), { name: "AbortError" });
  assert.equal(first.calls.length, 1);
});

test("HTTP 429 contention can recover after ten failures within the child deadline", async () => {
  let clock = 0, attempts = 0;
  const f = fixture(tile({ lines_hv: [line(cid(6000))] }), async (input) => {
    attempts++;
    return attempts <= 10 ? new Response(null, { status: 429, headers: { "Retry-After": "1" } }) : payload(requestedIds(input));
  }, { now: () => clock, waitForRetry: async (milliseconds, signal) => {
    assert.equal(signal.aborted, false);
    assert.ok(milliseconds >= 0 && milliseconds <= 3000);
    clock += milliseconds;
  } });
  assert.equal(parsed((await f.request()).data).layers.lines_hv.feature(0).properties.frequency_hz, 0);
  assert.equal(attempts, 11);
  assert.ok(clock > 15000);
});

test("persistent retries stop at 24 attempts and real HTTP 404 errors fail immediately", async () => {
  const f = fixture(tile({ lines_hv: [line(cid(6100))] }), async () => new Response(null, { status: 503 }),
    { now: () => 0, waitForRetry: async () => {} });
  await assert.rejects(f.request(), /503|retry|attempt/i);
  assert.equal(f.calls.length, 24);
  const missing = fixture(tile({ lines_hv: [line(cid(6101))] }), async () => new Response(null, { status: 404 }));
  await assert.rejects(missing.request(), /404/);
  assert.equal(missing.calls.length, 1);
});

test("the 60-second retry deadline fails before another electrical HTTP request", async () => {
  let clock = 0;
  const times: number[] = [];
  const f = fixture(tile({ lines_hv: [line(cid(6200))] }), async () => {
    times.push(clock);
    return new Response(null, { status: 503, headers: { "Retry-After": "3600" } });
  }, { now: () => clock, waitForRetry: async (milliseconds) => { clock += milliseconds; } });
  await assert.rejects(f.request(), /deadline|60.second|timed? ?out|budget/i);
  assert.equal(clock, 60000);
  assert.ok(times.every((time) => time < 60000));
  assert.ok(f.calls.length <= 24);
});

test("the 60-second watchdog aborts a hung electrical lookup without aborting its caller", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture(tile({ lines_hv: [line(cid(6300))] }), async (_input, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    options.signal.addEventListener("abort", () => reject(new DOMException("fetch aborted", "AbortError")), { once: true });
  }));
  const controller = new AbortController(), pending = f.request(controller);
  await nextTurn();
  assert.equal(f.calls.length, 1);
  const rejection = assert.rejects(pending, /deadline|60.second|timed? ?out|budget/i);
  t.mock.timers.tick(60000);
  await rejection;
  assert.equal(f.calls[0].options?.signal?.aborted, true);
  assert.equal(controller.signal.aborted, false);
});

test("pinned binary inputs exceeding 64 MiB fail before parsing or HTTP lookup", async () => {
  const f = fixture(new Uint8Array(64 * MiB + 1));
  await assert.rejects(f.request(), /64 MiB|input|size|large/i);
  assert.deepEqual(f.calls, []);
  assert.equal(await f.handler({ url: "pmtiles://https://example.org/other.pmtiles/10/2/3", type: "arrayBuffer" }, new AbortController()), f.response);
});

function growthLimitTile(): Uint8Array {
  const id = `g_${"a".repeat(24)}`;
  const metadata = new Pbf();
  metadata.writeVarintField(15, 2);
  metadata.writeStringField(1, "lines_hv");
  metadata.writeVarintField(5, 4096);
  for (let index = 0; index < 16384; index++) metadata.writeStringField(3, index === 0 ? "canonical_id" : index === 1 ? "voltage" : `unused_${index}`);
  for (let index = 0; index < 16384; index++) {
    const value = new Pbf();
    if (index === 0) value.writeStringField(1, id);
    else value.writeVarintField(5, index === 1 ? 320000 : 1000000 + index);
    metadata.writeBytesField(4, value.finish());
  }
  const feature = new Pbf();
  feature.writeVarintField(1, 7);
  feature.writePackedVarint(2, [0, 0, 1, 1]);
  feature.writeVarintField(3, 2);
  feature.writePackedVarint(4, [9, 0, 0, 10, 2, 2]);
  const frame = framed(2, feature.finish()), layerMetadata = metadata.finish(), count = 800000;
  const header = new Pbf();
  header.writeVarint(26);
  header.writeVarint(layerMetadata.byteLength + count * frame.byteLength);
  const prefix = concat(header.finish(), layerMetadata);
  const result = new Uint8Array(prefix.byteLength + count * frame.byteLength);
  result.set(prefix);
  result.set(frame, prefix.byteLength);
  let filled = frame.byteLength;
  while (filled < count * frame.byteLength) {
    const copy = Math.min(filled, count * frame.byteLength - filled);
    result.copyWithin(prefix.byteLength + filled, prefix.byteLength, prefix.byteLength + copy);
    filled += copy;
  }
  return result;
}

test("additional attribute bytes exceeding 16 MiB fail explicitly without returning partial enrichment", async () => {
  // Large existing dictionaries make each newly appended key/value index three bytes.
  // 800,000 tiny valid features stay below 64 MiB but grow by at least 17.6 MB.
  const base = growthLimitTile();
  assert.ok(base.byteLength < 64 * MiB);
  assert.equal(parsed(base).layers.lines_hv.length, 800000);
  const f = fixture(base, async (input) => payload(requestedIds(input)));
  await assert.rejects(f.request(), /16 MiB|output|augment|grow|size/i);
  assert.equal(f.calls.length, 1);
});
