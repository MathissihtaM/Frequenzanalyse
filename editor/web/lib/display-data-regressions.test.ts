import assert from "node:assert/strict";
import { it } from "node:test";
import { seriesPointsFromDoc, type EntsoeScalarSeriesDoc } from "./entsoe-series";
import { fetchEntsoeBlobs } from "./fetch-entsoe-blobs";
import { filterRedispatchEventsByRange, type RedispatchEvent } from "./redispatch-events";
import { chartPowerUnitScale } from "./chart-power-units";
import { zoneBlobPath } from "./zone-blob-path";

it("isolates zone storage paths without double prefixes", () => {
  assert.equal(zoneBlobPath("market/prices/day_ahead.json", "DE_LU"), "market/prices/day_ahead.json");
  assert.equal(zoneBlobPath("market/prices/day_ahead.json", "PL"), "zones/PL/market/prices/day_ahead.json");
  assert.equal(zoneBlobPath("zones/PL/market/prices/day_ahead.json", "PL"), "zones/PL/market/prices/day_ahead.json");
  assert.throws(() => zoneBlobPath("market/prices/day_ahead.json", "BAD"));
});

it("missing and structured values do not become zero measurements", () => {
  const values = [null, "", " ", false, {}, [], 0, "12.5", -9];
  const data = Object.fromEntries(values.map((v, i) => [`2026-01-01T${String(i).padStart(2, "0")}:00:00Z`, v]));
  assert.deepEqual(seriesPointsFromDoc({ data } as EntsoeScalarSeriesDoc).map(p => p.mw), [0, 12.5, -9]);
});

it("redispatch range includes measures crossing midnight and excludes end boundaries", () => {
  const events = [
    { begin: "2026-01-01T23:00:00Z", end: "2026-01-02T02:00:00Z", plant: "crossing" },
    { begin: "2026-01-01T22:00:00Z", end: "2026-01-02T00:00:00Z", plant: "ended" },
    { begin: "2026-01-03T00:00:00Z", plant: "later" },
  ] as RedispatchEvent[];
  assert.deepEqual(filterRedispatchEventsByRange(events, "2026-01-02T00:00:00Z", "2026-01-03T00:00:00Z").map(e => e.plant), ["crossing"]);
});

it("a failed batch preserves healthy series through isolated reads", async () => {
  const original = globalThis.fetch;
  const calls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname.endsWith("/blobs")) return new Response("broken", { status: 500 });
    const good = url.searchParams.get("path")?.endsWith("good.json");
    return Response.json(good ? { data: { "2026-01-01T00:00:00Z": 42 } } : { error: "not_found" }, { status: good ? 200 : 404 });
  };
  try {
    const rows = await fetchEntsoeBlobs(["good.json", "missing.json"], { zone: "PL", from: "2026-01-01T00:00:00Z", to: "2026-01-02T00:00:00Z" });
    assert.equal(rows.find(r => r.path === "good.json")?.ok, true);
    assert.equal(rows.find(r => r.path === "missing.json")?.status, 404);
    assert.ok(calls.every(u => u.searchParams.getAll("path").every(p => p.startsWith("zones/PL/"))));
  } finally { globalThis.fetch = original; }
});

it("GW storage capacity is converted to a MW axis", () => {
  assert.equal(chartPowerUnitScale("GW", "MW"), 1000);
  assert.equal(chartPowerUnitScale("MW", "GW"), 0.001);
  assert.equal(chartPowerUnitScale("EUR/MWh", "MW"), 1);
});

it("structured outage documents are fetched once without monthly history requests", async () => {
  const original = globalThis.fetch;
  const calls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    return Response.json({ results: [{ path: "outages.json", status: 200, json: { data: { event: { start: "2026-01-01" } } } }] });
  };
  try {
    const rows = await fetchEntsoeBlobs(["outages.json"], { fullDocument: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.searchParams.has("from"), false);
    assert.equal(calls[0]!.searchParams.has("to"), false);
    assert.equal(rows[0]?.ok, true);
    assert.deepEqual(rows[0]?.json.data, { event: { start: "2026-01-01" } });
  } finally { globalThis.fetch = original; }
});
