import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { EtagMismatch, Protocol, type Header, type Source } from "pmtiles";
import { createPmtilesHeaderPrewarmer, RecoveringSharedPromiseCache, StartupHeaderSource } from "./power-map-pmtiles.ts";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

/** Empty, valid v3 archive: the same header/root byte range used by the real PMTiles protocol. */
function archiveBytes() {
  const bytes = new Uint8Array(128);
  bytes.set(new TextEncoder().encode("PMTiles"));
  const view = new DataView(bytes.buffer);
  view.setUint8(7, 3);
  view.setUint32(8, 127, true);
  view.setUint32(16, 1, true);
  view.setUint8(97, 1);
  view.setUint8(98, 1);
  view.setUint8(99, 1);
  view.setUint8(101, 14);
  view.setInt32(102, -180e7, true);
  view.setInt32(106, -85e7, true);
  view.setInt32(110, 180e7, true);
  view.setInt32(114, 85e7, true);
  return bytes;
}

function archiveResponse() {
  return new Response(archiveBytes(), { status: 206, headers: { ETag: '"release-1"' } });
}

test("prewarming and the protocol share one real header/root range, including concurrent consumers", async () => {
  const requests: { range: string | null; cache?: RequestCache; signal?: AbortSignal | null }[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  globalThis.fetch = async (_url, options) => {
    requests.push({ range: new Headers(options?.headers).get("range"), cache: options?.cache, signal: options?.signal });
    await pending;
    return archiveResponse();
  };
  const protocol = new Protocol();
  const prewarm = createPmtilesHeaderPrewarmer(protocol);
  const url = "https://grid.example/releases/r1/power.pmtiles";
  const first = prewarm(url);
  const second = prewarm(url);
  const mapSource = protocol.tilev4({ url: `pmtiles://${url}`, type: "json" }, new AbortController());
  assert.equal(first, second);
  assert.equal(requests.length, 1);
  release();
  assert.deepEqual(await first, { ok: true });
  const tileJson = (await mapSource).data;
  assert.ok(tileJson && typeof tileJson === "object" && "maxzoom" in tileJson);
  assert.equal(tileJson.maxzoom, 14);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].range, "bytes=0-16383");
  assert.notEqual(requests[0].cache, "no-store");
  assert.ok(requests[0].signal);
});

test("primary and optional world archives warm concurrently rather than serially", async () => {
  const started: string[] = [];
  const releases: (() => void)[] = [];
  globalThis.fetch = async (url) => {
    started.push(String(url));
    await new Promise<void>((resolve) => { releases.push(resolve); });
    return archiveResponse();
  };
  const prewarm = createPmtilesHeaderPrewarmer(new Protocol());
  const primary = prewarm("https://grid.example/power.pmtiles");
  const world = prewarm("https://grid.example/world.pmtiles");
  assert.equal(started.length, 2);
  releases[0]();
  assert.deepEqual(await primary, { ok: true });
  releases[1]();
  assert.deepEqual(await world, { ok: true });
});

test("a failed header is reported and replaced so a later mount can retry", async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls <= 3 ? new Response(null, { status: 503 }) : archiveResponse();
  const protocol = new Protocol();
  const prewarm = createPmtilesHeaderPrewarmer(protocol, { waitForRetry: async () => {} });
  const url = "https://grid.example/power.pmtiles";
  const failed = await prewarm(url);
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.match(failed.detail, /503/);
  assert.deepEqual(await prewarm(url), { ok: true });
  await protocol.tilev4({ url: `pmtiles://${url}`, type: "json" }, new AbortController());
  assert.equal(calls, 4);
});

test("an HTTP success containing a corrupt archive is a startup failure", async () => {
  globalThis.fetch = async () => new Response(new Uint8Array(128), { status: 206 });
  const prewarm = createPmtilesHeaderPrewarmer(new Protocol());
  const result = await prewarm("https://grid.example/corrupt.pmtiles");
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.detail, /magic number/i);
});

for (const status of [429, 502, 503, 504]) {
  test(`temporary HTTP ${status} retries the same range at most three times`, async () => {
    let calls = 0;
    const waits: number[] = [], ranges: string[] = [];
    globalThis.fetch = async (_url, init) => {
      ranges.push(new Headers(init?.headers).get("range")!);
      return ++calls <= 2 ? new Response(null, { status }) : new Response(new Uint8Array([1, 2, 3]), { status: 206, headers: { ETag: '"same"' } });
    };
    const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async (ms) => { waits.push(ms); });
    assert.equal((await source.getBytes(100, 3, undefined, '"same"')).etag, '"same"');
    assert.equal(calls, 3);
    assert.deepEqual(ranges, ["bytes=100-102", "bytes=100-102", "bytes=100-102"]);
    assert.deepEqual(waits, [300, 900]);
  });
}

test("temporary transport failure recovers before an error escapes to MapLibre", async () => {
  let calls = 0;
  globalThis.fetch = async () => { if (++calls === 1) throw new TypeError("Failed to fetch"); return archiveResponse(); };
  const prewarm = createPmtilesHeaderPrewarmer(new Protocol(), { waitForRetry: async () => {} });
  assert.deepEqual(await prewarm("https://grid.example/power.pmtiles"), { ok: true });
  assert.equal(calls, 2);
});

for (const status of [401, 403, 404, 500]) {
  test(`permanent HTTP ${status} is neither retried nor hidden`, async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response(null, { status }); };
    const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async () => { assert.fail("must not retry"); });
    await assert.rejects(source.getBytes(100, 3), new RegExp(`Bad response code: ${status}`));
    assert.equal(calls, 1);
  });
}

test("ETag mismatch and unsatisfiable non-header range preserve PMTiles invalidation semantics", async () => {
  for (const status of [206, 416]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response(new Uint8Array([1]), { status, headers: { ETag: '"new"' } }); };
    const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async () => { assert.fail("must not retry ETag/range mismatch"); });
    await assert.rejects(source.getBytes(100, 1, undefined, '"old"'), EtagMismatch);
    assert.equal(calls, 1);
  }
});

test("non-network TypeError cannot trigger blind retries", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError("The object can not be cloned."); };
  const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async () => { assert.fail("not a network error"); });
  await assert.rejects(source.getBytes(100, 1), /cloned/);
  assert.equal(calls, 1);
});

test("a cancelled range aborts backoff without a second request", async () => {
  const controller = new AbortController();
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 503 }); };
  const pending = new StartupHeaderSource("https://grid.example/power.pmtiles").getBytes(100, 1, controller.signal);
  const timer = setTimeout(() => controller.abort(), 5);
  await assert.rejects(pending, (error: unknown) => error instanceof DOMException && error.name === "AbortError");
  clearTimeout(timer);
  assert.equal(calls, 1);
});

test("one 15-second startup signal bounds all header attempts and backoff", async () => {
  const originalTimeout = AbortSignal.timeout, controller = new AbortController();
  let deadlineCalls = 0, calls = 0;
  try {
    AbortSignal.timeout = (ms) => { assert.equal(ms, 15_000); deadlineCalls++; return controller.signal; };
    globalThis.fetch = async (_url, init) => { calls++; assert.equal(init?.signal, controller.signal); return new Response(null, { status: 503 }); };
    const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async (_ms, signal) => {
      controller.abort(new DOMException("Startup deadline", "TimeoutError")); signal?.throwIfAborted();
    });
    await assert.rejects(source.getBytes(0, 16384), (error: unknown) => error instanceof DOMException && error.name === "TimeoutError");
    assert.equal(deadlineCalls, 1);
    assert.equal(calls, 1);
  } finally { AbortSignal.timeout = originalTimeout; }
});

test("caller cancellation also bounds a header fetch with its startup deadline", async () => {
  const controller = new AbortController();
  let calls = 0;
  globalThis.fetch = async (_url, init) => {
    calls++;
    return await new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
  };
  const source = new StartupHeaderSource("https://grid.example/power.pmtiles", async () => { assert.fail("must not retry"); });
  const pending = source.getBytes(0, 16384, controller.signal);
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof DOMException && error.name === "AbortError");
  assert.equal(calls, 1);
});

test("failed shared leaf-directory promises are evicted and a later viewport can recover", async () => {
  let calls = 0;
  let fail!: (error: Error) => void;
  const first = new Promise<never>((_resolve, reject) => { fail = reject; });
  const source: Source = { getKey: () => "https://grid.example/power.pmtiles", getBytes: async () => {
    if (++calls === 1) return await first;
    return { data: new Uint8Array([1, 0, 1, 1, 1]).buffer };
  } };
  const cache = new RecoveringSharedPromiseCache(), header = { etag: '"same"', internalCompression: 1 } as Header;
  const a = cache.getDirectory(source, 100, 5, header), b = cache.getDirectory(source, 100, 5, header);
  const rejected = Promise.allSettled([a, b]);
  fail(new Error("Bad response code: 503"));
  assert.deepEqual((await rejected).map((result) => result.status), ["rejected", "rejected"]);
  assert.equal(calls, 1);
  assert.deepEqual(await cache.getDirectory(source, 100, 5, header), [{ tileId: 0, offset: 0, length: 1, runLength: 1 }]);
  await cache.getDirectory(source, 100, 5, header);
  assert.equal(calls, 2);
});

test("failed shared header promises are evicted while the next successful header stays cached", async () => {
  let calls = 0;
  const source: Source = { getKey: () => "https://grid.example/power.pmtiles", getBytes: async () => {
    if (++calls === 1) throw new Error("Bad response code: 503");
    return { data: archiveBytes().buffer as ArrayBuffer };
  } };
  const cache = new RecoveringSharedPromiseCache();
  await assert.rejects(cache.getHeader(source), /503/);
  assert.equal((await cache.getHeader(source)).maxZoom, 14);
  await cache.getHeader(source);
  assert.equal(calls, 2);
});

test("failed invalidation releases its slot and later invalidations fetch a fresh shared header", async () => {
  let calls = 0;
  let fail!: (error: Error) => void;
  const firstRead = new Promise<never>((_resolve, reject) => { fail = reject; });
  const source: Source = { getKey: () => "https://grid.example/power.pmtiles", getBytes: async () => {
    if (++calls === 1) return await firstRead;
    return { data: archiveBytes().buffer as ArrayBuffer, etag: `"revision-${calls}"` };
  } };
  const cache = new RecoveringSharedPromiseCache();
  const first = cache.invalidate(source), joined = cache.invalidate(source);
  assert.equal(first, joined, "concurrent consumers share one invalidation promise");
  const outcomes = Promise.allSettled([first, joined]);
  fail(new Error("Bad response code: 503"));
  assert.deepEqual((await outcomes).map((result) => result.status), ["rejected", "rejected"]);
  assert.equal(cache.invalidations.size, 0);
  assert.equal(calls, 1);

  assert.equal((await cache.getHeader(source)).etag, '"revision-2"');
  const next = cache.invalidate(source), nextJoined = cache.invalidate(source);
  assert.equal(next, nextJoined);
  await next;
  assert.equal(calls, 3, "another ETag change must refresh, not replay the stale rejection");
  assert.equal((await cache.getHeader(source)).etag, '"revision-3"');
  assert.equal(cache.invalidations.size, 0);
});

test("an ignored upstream invalidation failure is handled and does not poison future recovery", async () => {
  let calls = 0;
  const source: Source = { getKey: () => "https://grid.example/power.pmtiles", getBytes: async () => {
    if (++calls === 1) throw new Error("Startup deadline");
    return { data: archiveBytes().buffer as ArrayBuffer };
  } };
  const cache = new RecoveringSharedPromiseCache();
  // Match PMTiles.getZxy's fire-and-forget call. node:test would fail on an
  // unhandled rejection even though no consumer explicitly awaits this call.
  void cache.invalidate(source);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(cache.invalidations.size, 0);
  await cache.invalidate(source);
  assert.equal(calls, 2);
});

test("completion of an older invalidation cannot remove a newer source slot", async () => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  const source: Source = { getKey: () => "https://grid.example/power.pmtiles", getBytes: async () => {
    await wait;
    return { data: archiveBytes().buffer as ArrayBuffer };
  } };
  const cache = new RecoveringSharedPromiseCache();
  const old = cache.invalidate(source);
  const replacement = Promise.resolve();
  cache.invalidations.set(source.getKey(), replacement);
  release();
  await old;
  assert.equal(cache.invalidations.get(source.getKey()), replacement);
});
