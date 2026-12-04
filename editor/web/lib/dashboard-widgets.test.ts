import assert from "node:assert/strict";
import test from "node:test";

import {
  dashboardStatisticsHref,
  dashboardStatPagesForZone,
  defaultDashboardStatWidgets,
  getStatWidgetDefByHref,
  isDashboardStatAvailableForZone,
  localizedDashboardStatWidget,
  statWidgetPickerSubtitle,
} from "@/lib/dashboard-widgets";
import { listStatisticsPagesForDashboard } from "@/lib/statistics-sidebar-nav";
import { ZONE_NEIGHBORS } from "@/lib/zone-labels";

test("German defaults include neighbor prices without EE daily share or redispatch", () => {
  const ids = defaultDashboardStatWidgets("DE_LU").map((def) => def.id);
  assert.equal(ids[0], "day-ahead-preis");
  for (const id of ["net-position", "nachbar-da-mittel"]) assert.ok(ids.includes(id));
  for (const id of ["ee-anteil", "redispatch-volumen"]) assert.ok(!ids.includes(id));
  // The old Intraday index was withdrawn because its source was misidentified.
  assert.ok(!ids.includes("intraday-continuous"));
  assert.equal(new Set(ids).size, ids.length);
});

test("neighbor prices have one distinct localized series per connected bidding zone", () => {
  const def = getStatWidgetDefByHref("/statistics/market/neighbor-prices")!;
  const series = localizedDashboardStatWidget(def, "de", "DE_LU").series;
  assert.deepEqual(series.map((s) => s.path), ZONE_NEIGHBORS.DE_LU.map((zone) => `zones/${zone}/market/prices/day_ahead.json`));
  assert.equal(new Set(series.map((s) => s.dataKey)).size, series.length);
  assert.equal(new Set(series.map((s) => s.color)).size, series.length);
  assert.ok(series.some((s) => s.label === "Österreich"));
  assert.ok(series.some((s) => s.path.includes("/SE_4/")));
  assert.ok(series.every((s) => !s.path.includes("average") && !s.label.includes("Ø")));
  assert.ok(localizedDashboardStatWidget(def, "en", "DE_LU").series.some((s) => s.label === "Austria"));
});

test("international defaults omit German-only sources before requesting data", () => {
  for (const zone of ["BE", "FR", "NL"]) {
    const ids = defaultDashboardStatWidgets(zone).map((def) => def.id);
    assert.ok(ids.includes("day-ahead-preis"));
    assert.ok(ids.includes("net-position"));
    for (const id of ["ee-anteil", "nachbar-da-mittel", "redispatch-volumen"]) assert.ok(!ids.includes(id));
  }
});

test("the Belgian picker offers Belgian data and excludes German-only sources", () => {
  const hrefs = dashboardStatPagesForZone(listStatisticsPagesForDashboard(), "BE").map((entry) => entry.href);
  assert.ok(hrefs.includes("/statistics/market/day-ahead-price"));
  assert.ok(hrefs.includes("/statistics/generation/solar"));
  for (const href of ["/statistics/generation/battery-storage", "/statistics/grid/nrv-saldo", "/statistics/market/rebap"]) {
    assert.ok(!hrefs.includes(href), href);
  }
});

test("dashboard choices follow the shared hidden-page policy", () => {
  const hiddenHref = "/statistics/generation/solar";
  const pages = dashboardStatPagesForZone(listStatisticsPagesForDashboard(), "BE", new Set([hiddenHref]));
  assert.ok(!pages.some((entry) => entry.href === hiddenHref));
});

test("saved German widgets are unavailable when the dashboard country changes", () => {
  const href = "/statistics/market/rebap";
  assert.equal(isDashboardStatAvailableForZone(href, "DE_LU"), true);
  assert.equal(isDashboardStatAvailableForZone(href, "BE"), false);
});

test("dashboard widget titles and series follow the language without mutating definitions", () => {
  const def = getStatWidgetDefByHref("/statistics/generation/solar")!;
  const originalTitle = def.title;
  const originalLabel = def.series[0].label;
  const localized = localizedDashboardStatWidget(def, "en", "BE");
  assert.match(localized.title, /\(BE\)/);
  assert.match(localized.series[0].label, /Solar/);
  assert.doesNotMatch(localized.series[0].label, /Ist/);
  assert.doesNotMatch(statWidgetPickerSubtitle(def, "en"), /Ist/);
  assert.equal(def.title, originalTitle);
  assert.equal(def.series[0].label, originalLabel);
});

test("dashboard links preserve the selected country and unrelated query parameters", () => {
  const href = dashboardStatisticsHref("/statistics/generation/solar?zone=DE_LU&view=week", "BE");
  const url = new URL(href, "https://powermonitor.net");
  assert.equal(url.searchParams.get("zone"), "BE");
  assert.equal(url.searchParams.get("view"), "week");
});
