import test from "node:test";
import assert from "node:assert/strict";

import {
  europeMetricCacheKey,
  europeMetricZoneScopeCacheKey,
  mergeZoneMetricValues,
  normalizeEuropeMetricCacheEntry,
  subsetZoneMetricValues,
  fetchEuropeZoneMetric,
  getCachedEuropeZoneMetric,
} from "./fetch-europe-zone-metric.ts";

test("europeMetricCacheKey combines path, stat, and optional range", () => {
  const sep = "\0";
  assert.equal(europeMetricCacheKey("day_ahead_price", "latest"), `day_ahead_price${sep}latest${sep}${sep}`);
  assert.equal(
    europeMetricCacheKey("day_ahead_price", "mean", "2024-01-01", "2024-01-31"),
    `day_ahead_price${sep}mean${sep}2024-01-01${sep}2024-01-31`,
  );
});

test("subsetZoneMetricValues keeps only requested zones with finite values", () => {
  const values = { DE_LU: 10, FR: 20, AT: NaN, CH: 5 };
  assert.deepEqual(subsetZoneMetricValues(values, ["DE_LU", "AT", "CH"]), { DE_LU: 10, CH: 5 });
  assert.deepEqual(subsetZoneMetricValues(undefined, ["DE_LU"]), {});
});

test("normalizeEuropeMetricCacheEntry accepts structured and legacy maps", () => {
  assert.deepEqual(
    normalizeEuropeMetricCacheEntry({ values: { DE_LU: 1 }, complete: true }),
    { values: { DE_LU: 1 }, complete: true, valueAt: undefined },
  );
  assert.deepEqual(normalizeEuropeMetricCacheEntry({ DE_LU: 2, FR: 3 }), {
    values: { DE_LU: 2, FR: 3 },
    complete: false,
  });
  assert.equal(normalizeEuropeMetricCacheEntry(undefined), undefined);
});

test("europeMetricZoneScopeCacheKey is stable for zone set order", () => {
  const a = europeMetricZoneScopeCacheKey("generation/actual/total.json", ["PL", "DE_LU", "CZ"]);
  const b = europeMetricZoneScopeCacheKey("generation/actual/total.json", ["CZ", "PL", "DE_LU"]);
  assert.equal(a, b);
  assert.ok(a.includes("CZ,DE_LU,PL"));
});

test("mergeZoneMetricValues overlays patch onto base", () => {
  assert.deepEqual(mergeZoneMetricValues({ DE_LU: 1, FR: 2 }, { FR: 9, AT: 3 }), {
    DE_LU: 1,
    FR: 9,
    AT: 3,
  });
});

test("loader and panel share one request, then reuse the fresh result", async (t) => {
  let finish!: (response: Response) => void;
  const fetch = t.mock.method(globalThis, "fetch", () => new Promise<Response>((resolve) => { finish = resolve; }));
  const options = { blobPath: "test/shared.json", unit: "MW", zones: ["DE_LU", "AT"] as const };
  const first = fetchEuropeZoneMetric({ ...options, zones: [...options.zones] });
  const second = fetchEuropeZoneMetric({ ...options, zones: ["AT", "DE_LU"] });
  await Promise.resolve();
  assert.equal(fetch.mock.callCount(), 1);
  finish(Response.json({ values: { DE_LU: 42, AT: 0 }, unit: "MW", valueAt: "2026-11-11T14:00:00Z", missingZones: [] }));
  assert.deepEqual(await first, await second);
  await fetchEuropeZoneMetric({ ...options, zones: [...options.zones] });
  assert.equal(fetch.mock.callCount(), 1);
});

test("zone-scoped results never satisfy Europe or another zone, including ranges", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ values: { DE_LU: 42 }, unit: "MW", missingZones: [] }));
  const options = { blobPath: "test/scope.json", unit: "MW", from: "2026-11-01", to: "2026-11-02", stat: "mean" as const };
  await fetchEuropeZoneMetric({ ...options, zones: ["DE_LU"] });
  assert.equal(getCachedEuropeZoneMetric(options), undefined);
  await fetchEuropeZoneMetric(options);
  await fetchEuropeZoneMetric({ ...options, zones: ["FR"] });
  assert.equal(fetch.mock.callCount(), 3);
});

test("current cache expires after one minute and at the delivery interval boundary", async (t) => {
  let now = Date.parse("2026-11-11T14:13:00Z");
  t.mock.method(Date, "now", () => now);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ values: { DE_LU: 42 }, unit: "EUR/MWh", missingZones: [] }));
  const options = { blobPath: "test/expiry.json", unit: "EUR/MWh" };
  await fetchEuropeZoneMetric(options);
  now += 60_000;
  assert.equal(getCachedEuropeZoneMetric(options), undefined);
  now = Date.parse("2026-11-11T14:14:50Z");
  await fetchEuropeZoneMetric(options);
  now += 10_000;
  await fetchEuropeZoneMetric(options);
  assert.equal(fetch.mock.callCount(), 3);
});

test("failed requests are shared but do not block the next retry", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => ++calls === 1
    ? Response.json({ error: "temporary" }, { status: 503 })
    : Response.json({ values: { DE_LU: 7 }, unit: "MW", missingZones: [] }));
  const options = { blobPath: "test/retry.json", unit: "MW" };
  await assert.rejects(fetchEuropeZoneMetric(options), /temporary/);
  assert.equal(getCachedEuropeZoneMetric(options), undefined);
  assert.equal((await fetchEuropeZoneMetric(options)).values.DE_LU, 7);
});
