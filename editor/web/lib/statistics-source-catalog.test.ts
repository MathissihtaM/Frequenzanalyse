import assert from "node:assert/strict";
import test from "node:test";
import { statisticsSourceCatalog, statisticsSourcePathsForPage, seriesUseSelectableSources } from "./statistics-source-catalog";
import { flattenStatisticsPages } from "./statistics-sidebar-nav";
import { hiddenStatisticsHrefsForZone } from "./statistics-zone-availability";
import { statisticsMultiDatasetHiddenHrefs } from "./statistics-single-dataset-policy";
import { SYNC_ZONE_CODES } from "./zone-labels";
import { scheduledExchangeSeries, ntcSeries } from "./international-chart-series";
import { ENTSOE_CATALOG } from "./entsoe-catalog";

test("every selectable source belongs to a visible statistics page in its own zone", () => {
  for (const zone of SYNC_ZONE_CODES) {
    const hidden = hiddenStatisticsHrefsForZone(zone);
    const multi = statisticsMultiDatasetHiddenHrefs(zone);
    const visiblePaths = new Set(flattenStatisticsPages().filter((page) => !hidden.has(page.href) && !multi.has(page.href))
      .flatMap((page) => statisticsSourcePathsForPage(page.href, zone)));
    for (const entry of statisticsSourceCatalog(zone)) {
      assert.equal(entry.zone, zone);
      assert.ok(visiblePaths.has(entry.blobPath), `${zone}: ${entry.blobPath}`);
    }
  }
});

test("extra data and data available only through hidden combined statistics are not selectable", () => {
  const paths = new Set(statisticsSourceCatalog("DE_LU").map((entry) => entry.blobPath));
  assert.ok(paths.has("generation/actual/B16.json"));
  assert.ok(paths.has("load/actual_total_load.json"));
  assert.ok(paths.has("generation/consumption/hydro_pumped_storage.json"));
  for (const path of ["generation/actual/total.json", "market/prices/id_aep.json", "market/prices/aep_estimator.json", "generation/forecast/solar_intraday.json", "generation/installed_power/solar_ac.json"]) {
    assert.ok(!paths.has(path), path);
  }
  // Reading older saved analyses still uses the full catalog.
  assert.ok(ENTSOE_CATALOG.some((entry) => entry.blobPath === "generation/actual/total.json"));
});

test("configured hidden pages remove their sources and shared sources retain another visible owner", () => {
  const solarHidden = statisticsSourceCatalog("DE_LU", new Set(["/statistics/generation/solar"]));
  assert.ok(!solarHidden.some((entry) => entry.blobPath === "generation/actual/B16.json"));
  const totalHidden = new Set(["/statistics/international/flows/total"]);
  assert.ok(statisticsSourceCatalog("DE_LU", totalHidden).some((entry) => entry.blobPath === "international/physical_flows/export_to_FR.json"));
  totalHidden.add("/statistics/international/border-flows");
  assert.ok(!statisticsSourceCatalog("DE_LU", totalHidden).some((entry) => entry.blobPath === "international/physical_flows/export_to_FR.json"));
  assert.deepEqual(statisticsSourceCatalog("DE_LU", new Set(flattenStatisticsPages().map((page) => page.href))), []);
});

test("dynamically constructed international series use the same paths as their statistics charts", () => {
  assert.deepEqual(statisticsSourcePathsForPage("/statistics/international/ntc-week-ahead", "DE_LU"), ntcSeries("week_ahead", "de", "DE_LU").map((series) => series.path));
  assert.deepEqual(statisticsSourcePathsForPage("/statistics/international/scheduled-imports", "DE_LU"), scheduledExchangeSeries("import", "de", "DE_LU").map((series) => series.path));
});

test("the selected picker zone controls availability and composite source IDs", () => {
  const french = statisticsSourceCatalog("FR");
  assert.ok(french.some((entry) => entry.id === "FR.gen.B16"));
  assert.ok(french.every((entry) => entry.zone === "FR"));
  assert.ok(!french.some((entry) => entry.category === "international" || entry.category === "netz"));
});

test("shortcuts cannot add extra sources or silently drop them", () => {
  const catalog = statisticsSourceCatalog("DE_LU");
  const row = { sources: [{ catalogId: "gen.B16", zone: "DE_LU", pipeline: [] }], sourceFormula: "", variableName: "solar", displayName: "Solar", color: "#15803d" };
  assert.equal(seriesUseSelectableSources([row], catalog), true);
  assert.equal(seriesUseSelectableSources([{ ...row, sources: [...row.sources, { catalogId: "gen.actual.total", zone: "DE_LU", pipeline: [] }] }], catalog), false);
  assert.equal(seriesUseSelectableSources([row], []), false);
});
