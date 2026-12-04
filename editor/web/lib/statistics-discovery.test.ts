import assert from "node:assert/strict";
import test from "node:test";
import { scoreStatisticsPage } from "./statistics-command-search";
import { STATISTICS_CANONICAL_HREFS, STATISTICS_GLANCE_HREFS } from "./statistics-discovery";
import { flattenStatisticsPages, getStatisticsPageNavEntry, getStatisticsNavGroupsForSection } from "./statistics-sidebar-nav";
import { statisticsMultiDatasetHiddenHrefs } from "./statistics-single-dataset-policy";
import { hiddenStatisticsHrefsForZone } from "./statistics-zone-availability";
import { metricFromHref } from "./statistics-overview-meta";
import { sumAlignedOverviewPoints } from "./statistics-snapshot";
import { chartPowerUnitScale } from "./chart-power-units";
import { statisticsSourceName } from "./statistics-source-names";

test("ordinary questions, old labels and abbreviations find the canonical statistic", () => {
  for (const [query, href] of [
    ["Stromverbrauch", "/statistics/consumption/actual-load"],
    ["boersenpreis", "/statistics/market/day-ahead-price"],
    ["Strompreisindex", "/statistics/market/day-ahead-price"],
    ["ct/kWh", "/statistics/market/day-ahead-price"],
    ["Import", "/statistics/market/net-position"],
    ["Regelenergie", "/statistics/grid/nrv-saldo"],
    ["NTC Woche", "/statistics/international/ntc-week-ahead"],
    ["Redispatch Ereignisse", "/statistics/grid/redispatch-volume"],
    ["VoAA", "/statistics/market/voaa"],
  ]) {
    const page = getStatisticsPageNavEntry(href!);
    assert.ok(page, href);
    assert.ok(scoreStatisticsPage(page, query!, "de") > 0, query);
  }
});

test("duplicate entries disappear while each canonical entry remains discoverable", () => {
  const hrefs = new Set(flattenStatisticsPages().map((p) => p.href));
  for (const [old, canonical] of Object.entries(STATISTICS_CANONICAL_HREFS)) {
    assert.equal(hrefs.has(old), false, old);
    assert.equal(hrefs.has(canonical), true, canonical);
  }
});

test("expert details stay in navigation and search while being grouped separately", () => {
  const all = flattenStatisticsPages();
  const groups = getStatisticsNavGroupsForSection("markt", all.filter((p) => p.section === "markt"));
  assert.ok(groups.find((g) => g.key === "advanced")?.pages.some((p) => p.href.endsWith("/voaa")));
  assert.ok(!groups.filter((g) => g.key !== "advanced").some((g) => g.pages.some((p) => p.href.endsWith("/voaa"))));
});

test("the six everyday entry points are visible for DE-LU; zone exclusions still apply", () => {
  const multi = statisticsMultiDatasetHiddenHrefs("DE_LU");
  const zone = hiddenStatisticsHrefsForZone("DE_LU");
  for (const href of STATISTICS_GLANCE_HREFS) {
    assert.equal(multi.has(href), false, href);
    assert.equal(zone.has(href), false, href);
    assert.ok(getStatisticsPageNavEntry(href), href);
  }
  assert.ok(hiddenStatisticsHrefsForZone("FR").has("/statistics/generation/renewables-share-daily-average"));
  assert.ok(hiddenStatisticsHrefsForZone("DE_LU").has("/statistics/generation/psr-b13"));
  assert.equal(hiddenStatisticsHrefsForZone("ES").has("/statistics/generation/psr-b13"), false);
});

test("wind totals require both components at the same timestamp; missing is not zero", () => {
  const metric = metricFromHref("/statistics/generation/wind", "Wind", "erzeugung")!;
  assert.equal(metric.sumPaths?.length, 2);
  assert.deepEqual(sumAlignedOverviewPoints([
    [{ t: 1, mw: 20 }, { t: 2, mw: 40 }, { t: 3, mw: 0 }],
    [{ t: 1, mw: 3 }, { t: 3, mw: 0 }, { t: 4, mw: 8 }],
  ]), [{ t: 1, mw: 23 }, { t: 3, mw: 0 }]);
  assert.deepEqual(sumAlignedOverviewPoints([[{ t: 1, mw: 20 }], []]), []);
  const share = metricFromHref("/statistics/generation/renewables-share-daily-average", "EE", "erzeugung")!;
  assert.equal(share.series.path, "generation/shares/ren_share_daily_avg.json");
  assert.equal(share.unit, "%");
});

test("switching price units converts the same data, including negative prices", () => {
  const scale = chartPowerUnitScale("EUR/MWh", "ct/kWh");
  assert.equal(100 * scale, 10);
  assert.equal(-50 * scale, -5);
  assert.equal(10 * chartPowerUnitScale("ct/kWh", "€/MWh"), 100);
  assert.equal(chartPowerUnitScale("GW", "MW"), 1000);
});

test("B12 is identified as reservoir hydropower, including source pickers", () => {
  assert.equal(statisticsSourceName("generation/actual/B12.json", "de"), "Speicherwasser – Stromerzeugung");
  assert.equal(statisticsSourceName("generation/actual/B12.json", "en"), "Reservoir hydropower generation");
});
