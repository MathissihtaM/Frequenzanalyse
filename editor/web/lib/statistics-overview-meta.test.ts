import assert from "node:assert/strict";
import test from "node:test";

import { metricFromHref } from "@/lib/statistics-overview-meta";
import type { StatisticsDashboardSection } from "@/lib/statistics-sidebar-nav";

test("overview tiles label unscaled source values with their physical units", () => {
  const cases: [string, StatisticsDashboardSection, string][] = [
    ["market/electricity-price", "markt", "€/MWh"],
    ["market/imbalance-prices-clear", "markt", "€/MWh"],
    ["market/reserve-fcr-price", "markt", "€/MW/h"],
    ["market/market-premium", "markt", "ct/kWh"],
    ["market/negative-price-hours", "markt", "h"],
    ["generation/renewables-share-forecast", "erzeugung", "%"],
    ["consumption/grid-load", "last", "MW"],
    ["consumption/load-forecasts-all", "last", "MW"],
    ["international/offered-capacity-intraday", "international", "MW"],
    ["grid/nrv-saldo", "netz", "MW"],
    ["grid/redispatch-events", "netz", "MWh"],
  ];
  for (const [slug, section, unit] of cases) {
    const metric = metricFromHref(`/statistics/${slug}`, slug, section);
    assert.ok(metric, `${slug} has a preview metric`);
    assert.equal(metric.unit, unit, slug);
  }
});

test("numeric traffic-light signals do not claim to be power or percentages", () => {
  assert.equal(metricFromHref("/statistics/market/gcc-ampel", "GCC", "markt")?.unit, "");
  assert.equal(metricFromHref("/statistics/generation/renewables-traffic-light", "EE", "erzeugung")?.unit, "");
});
