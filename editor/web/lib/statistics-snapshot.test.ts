import assert from "node:assert/strict";
import test from "node:test";
import { hasUsableStatSnapshots, type StatSnapshot } from "@/lib/statistics-snapshot";
import { DASHBOARD_HERO_METRICS } from "@/lib/statistics-overview-meta";

function cachedRows(value: number | null) {
  return new Map(DASHBOARD_HERO_METRICS.map((metric) => [metric.id, {
    metricId: metric.id, href: metric.href, label: metric.label, unit: metric.unit,
    value, valueFormatted: String(value), delta: 0, deltaLabel: "24 h", series: [], loading: false,
  } satisfies StatSnapshot]));
}

test("cache rows for all KPI IDs are insufficient when their values are empty", () => {
  assert.equal(hasUsableStatSnapshots(DASHBOARD_HERO_METRICS, cachedRows(null)), false);
  const partial = cachedRows(42);
  partial.delete(DASHBOARD_HERO_METRICS[0].id);
  assert.equal(hasUsableStatSnapshots(DASHBOARD_HERO_METRICS, partial), false);
});

test("zero-valued KPIs are usable, but NaN and failed rows need a source fetch", () => {
  assert.equal(hasUsableStatSnapshots(DASHBOARD_HERO_METRICS, cachedRows(0)), true);
  assert.equal(hasUsableStatSnapshots(DASHBOARD_HERO_METRICS, cachedRows(NaN)), false);
  const errored = new Map<string, StatSnapshot>(cachedRows(42));
  const id = DASHBOARD_HERO_METRICS[0].id;
  errored.set(id, { ...errored.get(id)!, error: "unavailable" });
  assert.equal(hasUsableStatSnapshots(DASHBOARD_HERO_METRICS, errored), false);
});
