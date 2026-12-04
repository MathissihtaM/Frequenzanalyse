import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_EXPLORATIONS, defaultExplorationsForZone, explorationForZone, getDefaultExplorationById } from "./explorer-defaults";
import { catalogEntryById, isDeLuOnlyBlobPath } from "./catalog-zone";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { DEFAULT_ZONE, SYNC_ZONE_CODES } from "./zone-labels";
import { localizedDefaultExploration } from "./i18n/explorer-localize";

test("built-in analytics templates use the selected country for every source", () => {
  for (const zone of SYNC_ZONE_CODES) {
    const templates = defaultExplorationsForZone(zone);
    assert.ok(templates.length > 0, zone);
    for (const template of templates) {
      assert.ok(template.config.series.length >= 2);
      for (const series of template.config.series) {
        for (const source of series.sources) {
          assert.equal(source.zone, zone);
          const entry = catalogEntryById(ENTSOE_CATALOG, source.catalogId, zone);
          assert.ok(entry, `${zone}: ${source.catalogId}`);
          assert.equal(entry.zone, zone);
          if (zone !== DEFAULT_ZONE) assert.equal(isDeLuOnlyBlobPath(entry.blobPath), false);
        }
      }
    }
  }
});

test("price comparison omits the German-only intraday index for Belgium", () => {
  const belgium = getDefaultExplorationById("market-prices", "BE")!;
  assert.equal(belgium.config.series.length, 3);
  assert.ok(!belgium.config.series.some((series) => series.sources.some((source) => source.catalogId.endsWith("mkt.intradayIx"))));
  assert.equal(getDefaultExplorationById("market-prices", "DE_LU")!.config.series.length, 3);
  for (const locale of ["de", "en"] as const) {
    assert.ok(!localizedDefaultExploration(belgium, locale).description.includes("Intraday"));
  }
});

test("country templates do not mutate defaults or saved source pipelines", () => {
  const before = JSON.stringify(DEFAULT_EXPLORATIONS);
  const template = getDefaultExplorationById("load-forecasts", "FR")!;
  template.config.series[0]!.sources[0]!.pipeline.push({ operatorId: "rolling_mean", params: { hours: 24 } });
  assert.equal(JSON.stringify(DEFAULT_EXPLORATIONS), before);
  assert.equal(getDefaultExplorationById("missing", "FR"), undefined);
});

test("dropping unavailable formula slots never silently changes a calculation", () => {
  const original = getDefaultExplorationById("market-prices")!;
  const formulaTemplate = {
    ...original,
    config: { ...original.config, series: [
      { ...original.config.series[0]!, sourceFormula: "s0 - s1", sources: [original.config.series[0]!.sources[0]!, { ...original.config.series[1]!.sources[0]!, catalogId: "mkt.rebap" }] },
      original.config.series[2]!,
    ] },
  };
  assert.equal(explorationForZone(formulaTemplate, "BE"), undefined);
});
