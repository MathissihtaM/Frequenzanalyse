import assert from "node:assert/strict";
import test from "node:test";

import { entsoeBlobEntryKey, fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { clearSessionBlobCacheForTests, storeSessionCachedBlobs } from "@/lib/cwv/entsoe-blob-session-cache";

test("entsoeBlobEntryKey scopes path by zone", () => {
  assert.equal(
    entsoeBlobEntryKey("AT", "generation/actual/B16.json"),
    "AT:generation/actual/B16.json",
  );
  assert.equal(
    entsoeBlobEntryKey("FR", "generation/actual/B16.json"),
    "FR:generation/actual/B16.json",
  );
  assert.notEqual(
    entsoeBlobEntryKey("AT", "generation/actual/B16.json"),
    entsoeBlobEntryKey("FR", "generation/actual/B16.json"),
  );
});

test("entsoeBlobEntryKey without zone keeps path-only key", () => {
  assert.equal(entsoeBlobEntryKey(undefined, "generation/actual/B16.json"), "generation/actual/B16.json");
});

test("outages preserve structured history and use one single-blob fallback when Storage fails", async (t) => {
  const path = "generation/outages/production_units.json";
  const document = { title: "Production outages", data: { "event-42": { start: "2020-01-01", unit: "Plant A" } } };
  const requests: URL[] = [];
  let storageAvailable = true;
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.hostname === "firebasestorage.googleapis.com" && !storageAvailable) return new Response(null, { status: 404 });
    return Response.json(document);
  });
  const load = () => fetchEntsoeBlobs([path], { fullDocument: true, from: "2026-01-01", to: "2026-01-02" });
  assert.deepEqual((await load())[0], { path, ok: true, status: 200, json: document });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].hostname, "firebasestorage.googleapis.com");
  assert.match(decodeURIComponent(requests[0].pathname), /\/data\/generation\/outages\/production_units\/production_units\.json$/);

  storageAvailable = false;
  assert.deepEqual((await load())[0], { path, ok: true, status: 200, json: document });
  assert.equal(requests.length, 3);
  assert.equal(requests[1].href, requests[0].href);
  assert.match(requests[2].pathname, /\/blob$/);
  assert.deepEqual(requests[2].searchParams.getAll("path"), [path]);
  assert.ok(!requests[2].searchParams.has("from") && !requests[2].searchParams.has("to"));
});

test("fullDocument cannot reuse a filtered session-cache entry", async (t) => {
  const path = "test/structured.json";
  const range = { from: "2026-09-01T00:00:00Z", to: "2026-09-02T00:00:00Z" };
  storeSessionCachedBlobs([{ path, ok: true, status: 200, json: { data: {} } }], range);
  let requested: URL | undefined;
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    requested = new URL(String(input));
    return Response.json({ results: [{ path, status: 200, json: { title: "Complete document", data: { "2026-08-01": 42 } } }] });
  });
  const result = await fetchEntsoeBlobs([path], { ...range, fullDocument: true });
  assert.equal(requested?.searchParams.has("from"), false);
  assert.equal(result[0].json.title, "Complete document");
});

test("a failed blob is fetched again on the next visit", async (t) => {
  const path = "test/transient.json";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ results: [{ path, status: calls === 1 ? 503 : 200, json: calls === 1 ? { error: "unavailable" } : { data: { "2026-09-01": 42 } } }] });
  });
  const range = { from: "2026-09-01T00:00:00Z", to: "2026-09-02T00:00:00Z" };
  assert.equal((await fetchEntsoeBlobs([path], range))[0].ok, false);
  assert.equal((await fetchEntsoeBlobs([path], range))[0].ok, true);
  assert.equal(calls, 2);
});

test("an empty HTTP 200 response cannot poison subsequent chart loads", async (t) => {
  const path = "test/empty-then-recovered.json";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ results: [{ path, status: 200, json: {
      data: calls === 1 ? {} : { "2026-09-01T00:15:00Z": 0 },
    } }] });
  });
  const range = { from: "2026-09-01T00:00:00Z", to: "2026-09-02T00:00:00Z" };
  assert.deepEqual((await fetchEntsoeBlobs([path], range))[0].json.data, {});
  assert.deepEqual((await fetchEntsoeBlobs([path], range))[0].json.data, { "2026-09-01T00:15:00Z": 0 });
  // Zero is real data, and a healthy response can still be shared by other charts.
  await fetchEntsoeBlobs([path], range);
  assert.equal(calls, 2);
});

test("a deferred chart fetches only paths not already in the hero cache", async (t) => {
  clearSessionBlobCacheForTests();
  const actual = "generation/actual/B16.json";
  const forecast = "generation/forecast/solar.json";
  const range = { from: "2026-09-01T00:00:00.000Z", to: "2026-09-09T00:00:00.000Z", zone: "DE_LU" };
  storeSessionCachedBlobs([{ path: actual, ok: true, status: 200, json: { data: { "2026-09-08": 42 } } }], range);
  const requested: string[][] = [];
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const paths = new URL(String(input)).searchParams.getAll("path");
    requested.push(paths);
    return Response.json({ results: paths.map((path) => ({ path, status: 200, json: { data: { "2026-09-08": 43 } } })) });
  });
  const entries = await fetchEntsoeBlobs([forecast, actual], range);
  assert.deepEqual(requested, [[forecast]]);
  assert.deepEqual(entries.map((entry) => entry.path), [forecast, actual]);
  assert.equal(entries[1].json.data?.["2026-09-08"], 42);
  clearSessionBlobCacheForTests();
});

test("a mixed chart shares pending hero data while its extra series loads immediately", async (t) => {
  clearSessionBlobCacheForTests();
  const actual = "test/hero-solar.json";
  const forecast = "test/forecast-solar.json";
  const range = { from: "2026-09-01T00:00:00.000Z", to: "2026-09-09T00:00:00.000Z", zone: "DE_LU" };
  const requested: string[][] = [];
  let respondHero!: (response: Response) => void;
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const paths = new URL(String(input)).searchParams.getAll("path");
    requested.push(paths);
    if (paths.includes(actual)) return new Promise<Response>((resolve) => { respondHero = resolve; });
    return Response.json({ results: paths.map((path) => ({ path, status: 200, json: { data: { "2026-09-08": 43 } } })) });
  });
  const hero = fetchEntsoeBlobs([actual], range);
  const chart = fetchEntsoeBlobs([forecast, actual], range);
  assert.deepEqual(requested, [[actual], [forecast]], "additional data starts without refetching or waiting for the hero");
  respondHero(Response.json({ results: [{ path: actual, status: 200, json: { data: { "2026-09-08": 42 } } }] }));
  const [, entries] = await Promise.all([hero, chart]);
  assert.deepEqual(entries.map((entry) => entry.path), [forecast, actual]);
  assert.equal(entries[1].json.data?.["2026-09-08"], 42);
  clearSessionBlobCacheForTests();
});

test("a failed shared series is retried while healthy additional chart data stays cached", async (t) => {
  clearSessionBlobCacheForTests();
  const actual = "test/shared-transient.json";
  const forecast = "test/healthy-extra.json";
  const range = { from: "2026-09-01T00:00:00.000Z", to: "2026-09-09T00:00:00.000Z", zone: "DE_LU" };
  const requested: string[][] = [];
  let respondHero!: (response: Response) => void;
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const paths = new URL(String(input)).searchParams.getAll("path");
    requested.push(paths);
    if (requested.length === 1) return new Promise<Response>((resolve) => { respondHero = resolve; });
    return Response.json({ results: paths.map((path) => ({ path, status: 200, json: { data: { "2026-09-08": 43 } } })) });
  });
  const hero = fetchEntsoeBlobs([actual], range);
  const chart = fetchEntsoeBlobs([actual, forecast], range);
  respondHero(Response.json({ results: [{ path: actual, status: 503, json: { error: "unavailable" } }] }));
  const [, first] = await Promise.all([hero, chart]);
  assert.deepEqual(first.map((entry) => entry.ok), [false, true]);
  const recovered = await fetchEntsoeBlobs([actual, forecast], range);
  assert.deepEqual(recovered.map((entry) => entry.ok), [true, true]);
  assert.deepEqual(requested, [[actual], [forecast], [actual]]);
  clearSessionBlobCacheForTests();
});
