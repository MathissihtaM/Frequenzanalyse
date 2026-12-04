import assert from "node:assert/strict";
import { test } from "node:test";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import networkOverrides from "./map-network-overrides.json";
import { createPowerMapNetworkOverviewProtocol, networkOverviewSource } from "./power-map-network-overview.ts";

const RID = networkOverrides.release_id;
const ORIGIN = "http://127.0.0.1:8765";
const ARCHIVE = `${ORIGIN}/releases/${RID}/power.pmtiles`;
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

function line(id: number, canonicalId: string, properties: Record<string, unknown> = {}): WritableFeature {
  return {
    id, type: 2, properties: { canonical_id: canonicalId, ...properties },
    loadGeometry: () => [[{ x: -7, y: 1023 }, { x: 1019, y: 2047 }, { x: 4107, y: 3001 }]],
  };
}

function tile(features: WritableFeature[]): Uint8Array {
  return fromVectorTileJs({ layers: { lines_lv: {
    name: "lines_lv", version: 2, extent: 4096, length: features.length, feature: (index) => features[index],
  } } });
}

function parsed(data: unknown): VectorTile {
  assert.ok(data instanceof Uint8Array);
  return new VectorTile(new Pbf(data));
}

function response(data = tile([line(7, "cable", { voltage: 400 })])): Response {
  return new Response(data.slice().buffer, { status: 200, headers: { "Content-Type": "application/x-protobuf" } });
}

function fixture(fetch: typeof globalThis.fetch, options: {
  now?: () => number;
  waitForRetry?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
} = {}) {
  const archiveCalls: string[] = [];
  const protocol = {
    get: () => { archiveCalls.push("get"); throw new Error("Overview must not access the main PMTiles archive"); },
    tilev4: async () => { archiveCalls.push("tilev4"); throw new Error("Overview must use an empty base"); },
  } as unknown as Protocol;
  const handler = createPowerMapNetworkOverviewProtocol(protocol, { fetch, ...options });
  const request = (z = 9, x = 2, y = 3, controller = new AbortController()) =>
    handler({ url: `power-network://${ARCHIVE}/${z}/${x}/${y}`, type: "arrayBuffer" }, controller);
  return { handler, request, archiveCalls };
}

test("overview source pins the configured immutable release with inline tiles at zoom 8/9", () => {
  for (const archive of [ARCHIVE, `https://grid.example/releases/${RID}/power.pmtiles`]) {
    const source = networkOverviewSource(archive);
    assert.ok(source);
    assert.equal(source.type, "vector");
    assert.deepEqual(source.tiles, [`power-network://${archive}/{z}/{x}/{y}`]);
    assert.equal(source.minzoom, 8);
    assert.equal(source.maxzoom, 9);
    assert.equal(source.url, undefined, "inline tiles avoid a main-archive TileJSON request");
  }
});

test("overview source rejects other releases, mutable paths and noncanonical archive URLs", () => {
  for (const archive of [
    `${ORIGIN}/releases/other-release/power.pmtiles`, `${ORIGIN}/tiles/power.pmtiles`,
    `${ORIGIN}/releases/${RID}/world.pmtiles`, `${ARCHIVE}?token=value`, `${ARCHIVE}#fragment`,
    `https://user:password@grid.example/releases/${RID}/power.pmtiles`,
    `file:///releases/${RID}/power.pmtiles`, `ftp://grid.example/releases/${RID}/power.pmtiles`,
    `${ORIGIN}/prefix/releases/${RID}/power.pmtiles`, `${ARCHIVE}/`, "not a URL",
    `pmtiles://${ARCHIVE}`,
  ]) assert.equal(networkOverviewSource(archive), null, archive);
});

for (const z of [8, 9]) {
  test(`overview zoom ${z} fetches native z10 lines and groups quantized geometry by provenance and voltage`, async () => {
    const factor = 2 ** (10 - z);
    const fetchCalls: { url: string; options?: RequestInit }[] = [];
    const originals = new Map<string, Uint8Array>();
    const f = fixture(async (input, options) => {
      const url = String(input);
      fetchCalls.push({ url, options });
      const match = /\/network-tiles\/10\/(\d+)\/(\d+)\.pbf$/.exec(url);
      assert.ok(match);
      const x = Number(match[1]), y = Number(match[2]);
      const data = tile([
        line(x * 1000 + y, `${x}/${y}/liander`, {
          source: "Liander", voltage: x % 2 ? 10000 : 400, voltage_label: x % 2 ? "10 kV" : "400 V",
          operator: "Liander N.V.", source_ids: '["liander","osm:123"]', underground: true, circuits: 2,
        }),
        line(x * 1000 + y + 100000, `${x}/${y}/other`, {
          source: "Stedin", voltage: 230, active: false, arbitrary_metadata: "retain all fields", length_m: 1023.25,
        }),
      ]);
      originals.set(`${x}/${y}`, data);
      return response(data);
    });
    const result = await f.request(z);
    const layer = parsed(result.data).layers.lines_lv;
    assert.equal(layer.extent, 4096);
    assert.equal(layer.length, 3);
    assert.equal(fetchCalls.length, factor * factor);
    const expectedUrls = Array.from({ length: factor * factor }, (_, index) =>
      `${ORIGIN}/releases/${RID}/network-tiles/10/${2 * factor + index % factor}/${3 * factor + Math.floor(index / factor)}.pbf`);
    assert.deepEqual(new Set(fetchCalls.map(({ url }) => url)), new Set(expectedUrls));
    for (const { options } of fetchCalls) {
      assert.equal(options?.credentials, "omit");
      assert.ok(options?.signal instanceof AbortSignal);
      assert.equal(options.signal.aborted, false);
    }
    const key = (properties: Record<string, unknown>) => JSON.stringify(Object.entries(properties).sort(([a], [b]) => a.localeCompare(b)));
    const expected = new Map<string, string[]>();
    for (const [coordinates, data] of originals) {
      const [x, y] = coordinates.split("/").map(Number);
      const native = parsed(data).layers.lines_lv;
      for (let index = 0; index < native.length; index++) {
        const feature = native.feature(index);
        const properties = { network_overview: true, voltage: feature.properties.voltage,
          ...(feature.properties.source_ids !== undefined ? { source_ids: feature.properties.source_ids } : {}) };
        const group = key(properties);
        const fragments = expected.get(group) ?? [];
        for (const fragment of feature.loadGeometry()) fragments.push(JSON.stringify(fragment.map(({ x: px, y: py }) => [
          Math.round((px / native.extent + x - 2 * factor) / factor * 4096),
          Math.round((py / native.extent + y - 3 * factor) / factor * 4096),
        ])));
        expected.set(group, fragments);
      }
    }
    for (let index = 0; index < layer.length; index++) {
      const feature = layer.feature(index);
      assert.equal(feature.type, 2);
      assert.equal(feature.id, undefined);
      assert.equal(feature.properties.canonical_id, undefined);
      assert.equal(feature.properties.name, undefined);
      const group = key(feature.properties);
      const fragments = expected.get(group);
      assert.ok(fragments, "only whitelisted overview attributes identify a group");
      assert.deepEqual(feature.loadGeometry().map((fragment) => JSON.stringify(fragment.map(({ x, y }) => [x, y]))).sort(), fragments.sort());
      expected.delete(group);
    }
    assert.equal(expected.size, 0);
    assert.deepEqual(f.archiveCalls, []);
    await f.request(z);
    assert.equal(fetchCalls.length, factor * factor, "the overview reuses its bounded network cache");
  });
}

test("wrong archive, scheme, request type, zoom or coordinate fails before any network request", async () => {
  let fetchCalls = 0;
  const f = fixture(async () => { fetchCalls++; throw new Error("Invalid requests must not fetch"); });
  const invalidUrls = [
    `power-network://${ORIGIN}/releases/other-release/power.pmtiles/9/2/3`,
    `power-network://${ORIGIN}/tiles/power.pmtiles/9/2/3`,
    `power-network://${ORIGIN}/releases/${RID}/world.pmtiles/9/2/3`,
    `power-network://https://user:password@grid.example/releases/${RID}/power.pmtiles/9/2/3`,
    `power-network://${ARCHIVE}?token=value/9/2/3`, `power-network://${ARCHIVE}#fragment/9/2/3`,
    `pmtiles://${ARCHIVE}/9/2/3`, `power-network://file:///releases/${RID}/power.pmtiles/9/2/3`,
    `power-network://${ARCHIVE}/7/2/3`, `power-network://${ARCHIVE}/10/2/3`,
    `power-network://${ARCHIVE}/9/512/3`, `power-network://${ARCHIVE}/9/2/512`,
    `power-network://${ARCHIVE}/9/-1/3`, `power-network://${ARCHIVE}/9/2.5/3`,
    `power-network://${ARCHIVE}`, "not a URL",
  ];
  for (const url of invalidUrls) {
    await assert.rejects(f.handler({ url, type: "arrayBuffer" }, new AbortController()), /Unsupported|unpinned/, url);
  }
  await assert.rejects(f.handler({ url: `power-network://${ARCHIVE}/9/2/3`, type: "json" }, new AbortController()));
  assert.equal(fetchCalls, 0);
  assert.deepEqual(f.archiveCalls, []);
});

test("empty overview responses remain transferable for other tiles and cached repeats", async () => {
  let fetchCalls = 0;
  const f = fixture(async () => {
    fetchCalls++;
    return response(new Uint8Array());
  });
  const buffers: ArrayBuffer[] = [];
  for (const x of [2, 3, 2]) {
    const result = await f.request(9, x, 3);
    assert.ok(result.data instanceof Uint8Array);
    assert.equal(result.data.byteLength, 0);
    const buffer = result.data.buffer;
    assert.ok(buffer instanceof ArrayBuffer);
    assert.ok(!buffers.includes(buffer), "each response owns a fresh transferable buffer");
    const transferred = structuredClone(result, { transfer: [buffer] });
    assert.ok(transferred.data instanceof Uint8Array);
    assert.equal(transferred.data.byteLength, 0);
    assert.throws(() => new Uint8Array(buffer), TypeError, "the zero-byte original buffer was actually detached");
    buffers.push(buffer);
  }
  assert.equal(fetchCalls, 8, "the repeat uses cached empty native chunks instead of refetching");
  assert.deepEqual(f.archiveCalls, []);
});

for (const status of [429, 503]) {
  test(`HTTP ${status} retries a child and retains all lines after success`, async () => {
    const attempts = new Map<string, number>();
    const f = fixture(async (input) => {
      const url = String(input);
      const attempt = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, attempt);
      return attempt === 1 ? new Response(null, { status, headers: { "Retry-After": "0.001" } }) : response();
    });
    const layer = parsed((await f.request()).data).layers.lines_lv;
    assert.equal(layer.length, 1);
    assert.equal(layer.feature(0).loadGeometry().length, 4);
    assert.equal(attempts.size, 4);
    assert.deepEqual([...attempts.values()], [2, 2, 2, 2]);
    assert.deepEqual(f.archiveCalls, []);
  });
}

test("persistent retryable errors fail after at most 24 total attempts per child", async () => {
  const attempts = new Map<string, number>();
  const f = fixture(async (input) => {
    const url = String(input);
    attempts.set(url, (attempts.get(url) ?? 0) + 1);
    return new Response(null, { status: 503, headers: { "Retry-After": "0" } });
  }, { now: () => 0, waitForRetry: async (_milliseconds, signal) => { assert.equal(signal.aborted, false); } });
  await assert.rejects(f.request(), /503|retry|attempt/i);
  await nextTurn();
  assert.equal(Math.max(...attempts.values()), 24);
  assert.ok([...attempts.values()].every((count) => count <= 24));
  assert.deepEqual(f.archiveCalls, []);
});

test("nonretryable endpoint errors throw instead of returning an empty tile", async () => {
  const attempts = new Map<string, number>();
  const f = fixture(async (input) => {
    const url = String(input);
    attempts.set(url, (attempts.get(url) ?? 0) + 1);
    return new Response(null, { status: 404 });
  });
  await assert.rejects(f.request(), /404/);
  assert.ok([...attempts.values()].every((count) => count === 1));
  assert.deepEqual(f.archiveCalls, []);
});

test("Retry-After is clamped to three seconds", async () => {
  let clock = 0;
  const waits: number[] = [];
  const attempts = new Map<string, number>();
  const f = fixture(async (input) => {
    const url = String(input);
    const attempt = (attempts.get(url) ?? 0) + 1;
    attempts.set(url, attempt);
    return attempt === 1 ? new Response(null, { status: 503, headers: { "Retry-After": "3600" } }) : response();
  }, {
    now: () => clock,
    waitForRetry: async (milliseconds, signal) => {
      assert.equal(signal.aborted, false);
      waits.push(milliseconds);
      clock += milliseconds;
    },
  });
  const layer = parsed((await f.request()).data).layers.lines_lv;
  assert.equal(layer.length, 1);
  assert.equal(layer.feature(0).loadGeometry().length, 4);
  assert.deepEqual(waits, [3000, 3000, 3000, 3000]);
  assert.deepEqual([...attempts.values()], [2, 2, 2, 2]);
});

test("abort during Retry-After cancels the wait and starts no retry or queued child fetch", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls: RequestInit[] = [];
  const f = fixture(async (_input, options) => {
    calls.push(options ?? {});
    return new Response(null, { status: 503, headers: { "Retry-After": "3600" } });
  });
  const controller = new AbortController();
  const pending = f.request(9, 2, 3, controller);
  await nextTurn();
  assert.equal(calls.length, 2);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.ok(calls.every(({ signal }) => signal?.aborted));
  t.mock.timers.tick(10000);
  await nextTurn();
  assert.equal(calls.length, 2);
  assert.deepEqual(f.archiveCalls, []);
});

test("abort reaches active endpoint fetches and an already aborted request does not fetch", async () => {
  const signals: AbortSignal[] = [];
  const f = fixture(async (_input, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    const signal = options.signal;
    signals.push(signal);
    signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
  }));
  const controller = new AbortController();
  const pending = f.request(9, 2, 3, controller);
  await nextTurn();
  assert.equal(signals.length, 2);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.ok(signals.every((signal) => signal.aborted));
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(f.request(9, 2, 3, cancelled), { name: "AbortError" });
  assert.equal(signals.length, 2);
  assert.deepEqual(f.archiveCalls, []);
});

test("prolonged server contention recovers after ten retryable failures per child", async () => {
  let clock = 0;
  const waits: number[] = [];
  const attempts = new Map<string, number>();
  const f = fixture(async (input) => {
    const url = String(input);
    const attempt = (attempts.get(url) ?? 0) + 1;
    attempts.set(url, attempt);
    return attempt <= 10 ? new Response(null, { status: 429, headers: { "Retry-After": "1" } }) : response();
  }, {
    now: () => clock,
    waitForRetry: async (milliseconds, signal) => {
      assert.equal(signal.aborted, false);
      waits.push(milliseconds);
      clock += milliseconds;
    },
  });
  const layer = parsed((await f.request()).data).layers.lines_lv;
  assert.equal(layer.length, 1);
  assert.equal(layer.feature(0).loadGeometry().length, 4);
  assert.equal(attempts.size, 4);
  assert.ok([...attempts.values()].every((count) => count === 11));
  assert.equal(waits.length, 40);
  assert.ok(clock > 15000, "the recovery budget exceeds a 15-second native tile preparation");
  assert.deepEqual(f.archiveCalls, []);
});

test("default retry backoff grows from 100 ms and remains capped at three seconds", async () => {
  let clock = 0;
  const attempts = new Map<string, number>();
  const signalUrls = new Map<AbortSignal, string>();
  const waits = new Map<string, number[]>();
  const f = fixture(async (input, options) => {
    const url = String(input);
    assert.ok(options?.signal);
    signalUrls.set(options.signal, url);
    const attempt = (attempts.get(url) ?? 0) + 1;
    attempts.set(url, attempt);
    return attempt <= 7 ? new Response(null, { status: 503 }) : response();
  }, {
    now: () => clock,
    waitForRetry: async (milliseconds, signal) => {
      const url = signalUrls.get(signal);
      assert.ok(url);
      const delays = waits.get(url) ?? [];
      delays.push(milliseconds);
      waits.set(url, delays);
      clock += milliseconds;
    },
  });
  assert.equal(parsed((await f.request()).data).layers.lines_lv.length, 1);
  assert.equal(waits.size, 4);
  for (const delays of waits.values()) assert.deepEqual(delays, [100, 200, 400, 800, 1600, 3000, 3000]);
  assert.ok([...attempts.values()].every((count) => count === 8));
});

test("the 60-second child deadline prevents any further HTTP attempt", async () => {
  let clock = 0;
  const requestTimes: number[] = [];
  const f = fixture(async () => {
    requestTimes.push(clock);
    return new Response(null, { status: 503, headers: { "Retry-After": "3600" } });
  }, {
    now: () => clock,
    waitForRetry: async (milliseconds, signal) => {
      assert.equal(signal.aborted, false);
      assert.ok(milliseconds >= 0 && milliseconds <= 3000);
      clock += milliseconds;
    },
  });
  await assert.rejects(f.request(), /deadline|60.?000|60.second|timed? ?out|budget/i);
  assert.ok(clock >= 60000);
  assert.ok(requestTimes.length > 4);
  assert.ok(requestTimes.every((time) => time < 60000), "deadline exhaustion fails before fetching again");
  assert.deepEqual(f.archiveCalls, []);
});

test("an injected retry wait aborts promptly and starts no subsequent fetch", async () => {
  let fetchCalls = 0;
  const waitingSignals: AbortSignal[] = [];
  const f = fixture(async () => {
    fetchCalls++;
    return new Response(null, { status: 429, headers: { "Retry-After": "1" } });
  }, {
    now: () => 0,
    waitForRetry: async (_milliseconds, signal) => new Promise((_resolve, reject) => {
      waitingSignals.push(signal);
      signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
    }),
  });
  const controller = new AbortController();
  const pending = f.request(9, 2, 3, controller);
  await nextTurn();
  assert.equal(fetchCalls, 2);
  assert.equal(waitingSignals.length, 2);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await nextTurn();
  assert.ok(waitingSignals.every((signal) => signal.aborted));
  assert.equal(fetchCalls, 2);
});

test("the real 60-second watchdog aborts active fetches independently of caller cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const signals: AbortSignal[] = [];
  const f = fixture(async (_input, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    const signal = options.signal;
    signals.push(signal);
    signal.addEventListener("abort", () => reject(new DOMException("fetch aborted", "AbortError")), { once: true });
  }));
  const controller = new AbortController();
  const pending = f.request(9, 2, 3, controller);
  await nextTurn();
  assert.equal(signals.length, 2);
  t.mock.timers.tick(59999);
  await nextTurn();
  assert.ok(signals.every((signal) => !signal.aborted));
  const rejection = assert.rejects(pending, /deadline|60.?000|60.second|timed? ?out|budget/i);
  t.mock.timers.tick(1);
  await rejection;
  await nextTurn();
  assert.ok(signals.every((signal) => signal.aborted));
  assert.equal(controller.signal.aborted, false);
  assert.equal(signals.length, 2, "the watchdog failure prevents queued children from fetching");
  assert.deepEqual(f.archiveCalls, []);
});
