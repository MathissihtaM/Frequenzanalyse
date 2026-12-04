import test from "node:test";
import assert from "node:assert/strict";
import { loadMapBundle } from "./europe-zone-metric-bundle";

test("failed snapshot requests share a cooldown, then retry and recover", async (t) => {
  let now = Date.parse("2026-11-25T12:00:00Z");
  t.mock.method(Date, "now", () => now);
  let healthy = false;
  const request = t.mock.method(globalThis, "fetch", async () => healthy
    ? Response.json({ recovered: true }) : new Response("missing", { status: 404 }));
  const url = "https://example.invalid/cache-failure-test";
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => loadMapBundle(url)));
  assert.ok(results.every(result => result.status === "rejected"));
  assert.equal(request.mock.callCount(), 1);
  for (let i = 0; i < 10; i++) await assert.rejects(loadMapBundle(url));
  assert.equal(request.mock.callCount(), 1, "zone changes do not download the missing object repeatedly");
  now += 30_001;
  healthy = true;
  assert.deepEqual(await loadMapBundle(url), { recovered: true });
  assert.equal(request.mock.callCount(), 2);
});

test("successful snapshots expire and the retained object cache is bounded", async (t) => {
  let now = Date.parse("2026-11-25T13:00:00Z");
  t.mock.method(Date, "now", () => now);
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({ version: now }));
  const url = "https://example.invalid/cache-success-test";
  assert.deepEqual(await loadMapBundle(url), { version: now });
  await loadMapBundle(url);
  assert.equal(request.mock.callCount(), 1);
  now += 60_001;
  assert.deepEqual(await loadMapBundle(url), { version: now });
  assert.equal(request.mock.callCount(), 2, "expired values are refreshed");
  for (let i = 0; i < 20; i++) await loadMapBundle(`${url}/${i}`);
  await loadMapBundle(`${url}/0`);
  assert.equal(request.mock.callCount(), 23, "older objects are evicted after the 16-entry limit");
});
