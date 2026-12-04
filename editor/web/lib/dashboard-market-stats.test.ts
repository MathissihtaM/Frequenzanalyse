import assert from "node:assert/strict";
import test from "node:test";

import { dashboardPricePointsFromDoc, summarizeDashboardPrices } from "@/lib/dashboard-market-stats";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { computeTimeRangeView } from "@/lib/time-range-filter";

test("price extrema retain quarter-hour peaks, including negative and zero prices", () => {
  const points = dashboardPricePointsFromDoc({ unit: "EUR/MWh", data: {
    "2026-10-08T12:00:00Z": 80,
    "2026-10-08T11:00:00Z": 0,
    "2026-10-08T10:00:00Z": -120,
    "2026-10-08T10:15:00Z": 40,
    "2026-10-08T10:30:00Z": 0,
    "2026-10-08T10:45:00Z": 0,
  } });
  const summary = summarizeDashboardPrices(points)!;
  assert.equal(points.length, 6);
  assert.equal(points[1].t, Date.parse("2026-10-08T10:15:00Z"));
  assert.equal(points[1].price, 40);
  assert.equal(summary.minimum.price, -120);
  assert.equal(summary.maximum.price, 80);
  assert.equal(summary.spread, 200);
  assert.equal(summary.observedIntervals, 6);
  assert.equal(summary.minimum.t, Date.parse("2026-10-08T10:00:00Z"));
});

test("a custom window can select quarter-hours without including other prices in the same hour", () => {
  const points = dashboardPricePointsFromDoc({ data: {
    "2026-10-08T10:00:00Z": -999,
    "2026-10-08T10:15:00Z": 10,
    "2026-10-08T10:30:00Z": 30,
    "2026-10-08T10:45:00Z": 999,
  } });
  const view = computeTimeRangeView(points, "custom", "2026-10-08T10:15:00Z", "2026-10-08T10:30:00Z");
  const summary = summarizeDashboardPrices(view.filteredPoints)!;
  assert.equal(summary.minimum.price, 10);
  assert.equal(summary.maximum.price, 30);
  assert.equal(summary.spread, 20);
  assert.equal(summary.observedIntervals, 2);
});

test("compatible price units are converted and incompatible units are rejected", () => {
  const data = { "2026-10-08T10:00:00Z": 10 };
  assert.equal(dashboardPricePointsFromDoc({ unit: " ct / kWh ", data })[0].price, 100);
  assert.equal(dashboardPricePointsFromDoc({ unit: "€/kWh", data })[0].price, 10_000);
  assert.equal(dashboardPricePointsFromDoc({ unit: "€/MWh", data })[0].price, 10);
  assert.equal(dashboardPricePointsFromDoc({ data })[0].price, 10);
  assert.deepEqual(dashboardPricePointsFromDoc({ unit: "MW", data }), []);
  assert.deepEqual(dashboardPricePointsFromDoc({ unit: "USD/MWh", data }), []);
});

test("missing and invalid values never invent a price or a zero-valued empty summary", () => {
  const points = dashboardPricePointsFromDoc({ data: {
    "2026-10-08T10:00:00Z": "0",
    "2026-10-08T11:00:00Z": null,
    "2026-10-08T12:00:00Z": "",
    "2026-10-08T13:00:00Z": "not a price",
    invalid: 100,
  } } as unknown as EntsoeScalarSeriesDoc);
  const summary = summarizeDashboardPrices(points)!;
  assert.equal(summary.minimum.price, 0);
  assert.equal(summary.maximum.price, 0);
  assert.equal(summary.spread, 0);
  assert.equal(summary.observedIntervals, 1);
  assert.equal(summarizeDashboardPrices([]), null);
  assert.equal(summarizeDashboardPrices([{ t: 0, price: NaN }, { t: NaN, price: 4 }]), null);
});

test("gaps and coarser sources do not invent quarter-hour observations; ties select the earliest time", () => {
  const points = dashboardPricePointsFromDoc({ data: {
    "2026-10-08T13:00:00Z": 10,
    "2026-10-08T10:00:00Z": 10,
  } });
  const summary = summarizeDashboardPrices(points)!;
  assert.equal(summary.observedIntervals, 2);
  assert.equal(summary.spread, 0);
  assert.equal(summary.minimum.t, Date.parse("2026-10-08T10:00:00Z"));
  assert.equal(summary.maximum.t, summary.minimum.t);
});
