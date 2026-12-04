import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { BLOB_SESSION_CACHE_TTL_MS, clearSessionBlobCacheForTests, getSessionCachedBlobs, storeSessionCachedBlobs } from "./entsoe-blob-session-cache";

const options = { from: "2026-09-01T00:00:00Z", to: "2026-09-17T00:00:00Z" };
const entry = { path: "load/actual_total_load.json", ok: true, status: 200, json: { data: { "2026-09-16T12:00:00Z": 0 } } };
afterEach(clearSessionBlobCacheForTests);

test("transient errors are not retained when revisiting a chart", () => {
  storeSessionCachedBlobs([{ ...entry, ok: false, status: 502 }], options);
  assert.equal(getSessionCachedBlobs([entry.path], options), null);
});

test("empty successes cannot suppress a later source request", () => {
  storeSessionCachedBlobs([{ ...entry, json: { data: {} } }], options);
  assert.equal(getSessionCachedBlobs([entry.path], options), null);
});

test("both exact and covering ranges expire so fresh data can load", (t) => {
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  storeSessionCachedBlobs([entry], options);
  const subset = { ...options, from: "2026-09-15T00:00:00Z" };
  assert.deepEqual(getSessionCachedBlobs([entry.path], subset), [entry]);
  now += BLOB_SESSION_CACHE_TTL_MS;
  assert.equal(getSessionCachedBlobs([entry.path], subset), null);
  assert.equal(getSessionCachedBlobs([entry.path], options), null);
});
