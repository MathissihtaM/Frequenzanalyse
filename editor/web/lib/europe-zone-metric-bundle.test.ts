import test from "node:test";
import assert from "node:assert/strict";
import { currentMetricFromBundle, fetchCurrentMetricBundle, metricBundleUrl } from "./europe-zone-metric-bundle";
import { SYNC_ZONE_CODES, type SyncZoneCode } from "./zone-registry.generated";
import { aggregateScalarDocAtReferenceTime, findMapCurrentReferenceTimeFromZoneSeries } from "./zone-map-values-aggregate";

const now = Date.parse("2026-11-11T14:15:00Z");
const path = "market/prices/day_ahead.json";
const options = { blobPath: path, unit: "EUR/MWh" };
function bundle(series: Partial<Record<SyncZoneCode, [number, number][]>> = {}) {
  return {
    schemaVersion: 1, blobPath: path, generatedAt: new Date(now).toISOString(),
    from: new Date(now - 7 * 86_400_000).toISOString(), to: new Date(now + 2 * 86_400_000).toISOString(),
    unit: "EUR/MWh", series: Object.fromEntries(SYNC_ZONE_CODES.map((zone) => [zone, series[zone] ?? []])),
  };
}

test("compact data matches API current aggregation, including zeros, negative prices and absent zones", () => {
  const source = bundle({
    DE_LU: [[now - 900_000, -10], [now, 0], [now + 900_000, 500]],
    AT: [[now - 900_000, 40], [now, 50]],
    FR: [[now - 3_600_000, 20]],
  });
  const requested: SyncZoneCode[] = ["DE_LU", "AT", "FR", "CH"];
  const result = currentMetricFromBundle(source, { ...options, zones: requested }, now)!;
  const docs = requested.map((zone) => ({ zone, points: source.series[zone]!.filter(([t]) => t <= now).map(([t, mw]) => ({ t, mw })) }));
  const reference = findMapCurrentReferenceTimeFromZoneSeries(docs)!;
  assert.equal(Date.parse(result.valueAt!), reference);
  for (const { zone, points } of docs) {
    const doc = { data: Object.fromEntries(points.map(({ t, mw }) => [new Date(t).toISOString(), mw])) };
    const value = aggregateScalarDocAtReferenceTime(doc, reference, {});
    assert.equal(result.values[zone] ?? null, value);
  }
  assert.deepEqual(result.missingZones, ["CH"]);
});

test("one downloaded price bundle advances at the next delivery interval and uses the requested scope", () => {
  const source = bundle({ DE_LU: [[now, -20], [now + 900_000, 100]], AT: [[now - 900_000, 50]] });
  assert.deepEqual(currentMetricFromBundle(source, { ...options, zones: ["DE_LU"] }, now)?.values, { DE_LU: -20 });
  assert.deepEqual(currentMetricFromBundle(source, { ...options, zones: ["DE_LU"] }, now + 900_000)?.values, { DE_LU: 100 });
  assert.equal(Date.parse(currentMetricFromBundle(source, { ...options, zones: ["DE_LU", "AT"] }, now)!.valueAt!), now - 900_000);
});

test("incomplete, expired or malformed snapshots do not masquerade as current data", () => {
  const source = bundle({ DE_LU: [[now, 42]] });
  const scoped = { ...options, zones: ["DE_LU"] as SyncZoneCode[] };
  assert.equal(currentMetricFromBundle(source, scoped, now + 21 * 60_000), null);
  assert.equal(currentMetricFromBundle({ ...source, blobPath: "load/actual_total_load.json" }, scoped, now), null);
  assert.equal(currentMetricFromBundle({ ...source, series: {} }, scoped, now), null);
  assert.equal(currentMetricFromBundle({ ...source, series: { DE_LU: [[now, null]] } }, scoped, now), null);
  assert.equal(currentMetricFromBundle({ ...source, series: { DE_LU: [[now, 1], [now - 1, 2]] } }, scoped, now), null);
  assert.deepEqual(currentMetricFromBundle(bundle(), scoped, now)?.missingZones, ["DE_LU"]);
});

test("Europe and focus-zone requests share one compact download, history stays on the API", async (t) => {
  t.mock.method(Date, "now", () => now);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(bundle({ DE_LU: [[now, 42]] })));
  const [europe, zone] = await Promise.all([
    fetchCurrentMetricBundle(options), fetchCurrentMetricBundle({ ...options, zones: ["DE_LU"] }),
  ]);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(europe?.values.DE_LU, 42);
  assert.deepEqual(zone?.values, { DE_LU: 42 });
  assert.equal(await fetchCurrentMetricBundle({ ...options, stat: "mean", from: "2026-11-01" }), null);
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(metricBundleUrl(path), /data%2Fmaps%2Fzone-metrics%2Fmarket%2Fprices%2Fday_ahead.json/);
});
