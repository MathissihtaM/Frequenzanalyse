import assert from "node:assert/strict";
import { test } from "node:test";

import { OVERVIEW_BLOB_PATHS } from "@/lib/dashboard-overview";
import { loadDashboardPrices, loadDashboardSnapshot, pricesAt, snapshotEntries, type DashboardPrices, type DashboardSnapshot, type DashboardEarlyData } from "@/lib/dashboard-snapshot";

const NOW = Date.parse("2026-11-18T10:20:00Z");

function snapshot(overrides: Partial<DashboardSnapshot> = {}): DashboardSnapshot {
  const series = Object.fromEntries(OVERVIEW_BLOB_PATHS.slice(1).map((p) => [p, {
    "2026-11-16T23:00:00Z": 1, "2026-11-18T10:00:00Z": 2, "2026-11-20T00:00:00Z": 3,
  }]));
  return {
    v: 1, zone: "BE", builtAt: "2026-11-18T10:07:00Z", from: "2026-11-11T10:00:00Z", to: "2026-11-20T12:00:00Z",
    series, absent: [OVERVIEW_BLOB_PATHS[0]!], ...overrides,
  };
}

test("snapshot entries match the API shape and window", () => {
  const from = Date.parse("2026-11-17T00:00:00Z");
  const to = Date.parse("2026-11-19T23:00:00Z");
  const entries = snapshotEntries(snapshot(), OVERVIEW_BLOB_PATHS, from, to, NOW)!;
  assert.equal(entries.length, OVERVIEW_BLOB_PATHS.length);
  assert.deepEqual(entries[0], { path: OVERVIEW_BLOB_PATHS[0], ok: false, status: 404, json: { error: "not_found" } });
  assert.deepEqual(entries[1]!.json.data, { "2026-11-18T10:00:00Z": 2 });
});

test("stale, too narrow or incomplete snapshots are not used", () => {
  const from = Date.parse("2026-11-17T00:00:00Z");
  const to = Date.parse("2026-11-19T23:00:00Z");
  assert.equal(snapshotEntries(snapshot({ builtAt: "2026-11-18T09:00:00Z" }), OVERVIEW_BLOB_PATHS, from, to, NOW), null);
  assert.equal(snapshotEntries(snapshot({ to: "2026-11-19T12:00:00Z" }), OVERVIEW_BLOB_PATHS, from, to, NOW), null);
  assert.equal(snapshotEntries(snapshot({ absent: [] }), OVERVIEW_BLOB_PATHS, from, to, NOW), null);
  assert.equal(snapshotEntries(null, OVERVIEW_BLOB_PATHS, from, to, NOW), null);
});

test("neighbour prices use the last value of the current hour, highest first", () => {
  const prices: DashboardPrices = {
    v: 1, builtAt: "2026-11-18T10:07:00Z", from: "2026-11-18T04:00:00Z", to: "2026-11-20T02:00:00Z",
    zones: {
      BE: { "2026-11-18T10:00:00Z": 96.66, "2026-11-18T10:15:00Z": 97, "2026-11-18T10:30:00Z": 99 },
      NL: { "2026-11-18T10:15:00Z": 101.5 },
      FR: { "2026-11-18T08:00:00Z": 50 },
    },
  };
  assert.deepEqual(pricesAt(prices, ["BE", "NL", "FR", "GB"], NOW, NOW), [
    { zone: "NL", price: 101.5 },
    { zone: "BE", price: 97 },
  ]);
  assert.equal(pricesAt({ ...prices, builtAt: "2026-11-18T08:00:00Z" }, ["BE"], NOW, NOW), null);
});

test("consumers publish and reuse their requests if hydration beats the async bootstrap", async (t) => {
  let now = NOW;
  t.mock.method(Date, "now", () => now);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousFetch = globalThis.fetch;
  const host: { __pmDash?: DashboardEarlyData } = {};
  const calls: string[] = [];
  Object.defineProperty(globalThis, "window", { value: host, configurable: true, writable: true });
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    const builtAt = new Date(now).toISOString();
    const value = url.endsWith("/prices.json")
      ? { v: 1, builtAt, from: builtAt, to: builtAt, zones: {} }
      : snapshot({ builtAt });
    return new Response(JSON.stringify(value), { status: 200 });
  };
  try {
    const snap = loadDashboardSnapshot("BE");
    const prices = loadDashboardPrices();
    assert.equal(host.__pmDash?.snap, snap);
    assert.equal(host.__pmDash?.prices, prices);
    assert.equal(await host.__pmDash?.zone, "BE");
    assert.equal(loadDashboardSnapshot("BE"), snap);
    assert.equal(loadDashboardPrices(), prices);
    assert.ok(await snap);
    assert.ok(await prices);
    assert.equal(calls.length, 2);

    await t.test("concurrent consumers refresh each file once at the 15-minute boundary", async () => {
      now += 15 * 60_000 - 1;
      assert.equal(loadDashboardSnapshot("BE"), snap);
      assert.equal(loadDashboardPrices(), prices);
      assert.equal(calls.length, 2);

      now += 1;
      const nextSnapshot = loadDashboardSnapshot("BE");
      const nextPrices = loadDashboardPrices();
      assert.equal(loadDashboardSnapshot("BE"), nextSnapshot);
      assert.equal(loadDashboardPrices(), nextPrices);
      const builtAt = new Date(now).toISOString();
      assert.equal((await nextSnapshot)?.builtAt, builtAt);
      assert.equal((await nextPrices)?.builtAt, builtAt);
      assert.deepEqual(calls.slice(2), calls.slice(0, 2));
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
