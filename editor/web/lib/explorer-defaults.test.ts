import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_EXPLORATIONS, defaultExplorationsForZone, explorationForZone, getDefaultExplorationById } from "./explorer-defaults";
import { catalogEntryById, isDeLuOnlyBlobPath } from "./catalog-zone";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { DEFAULT_ZONE, SYNC_ZONE_CODES } from "./zone-labels";
import { REVIEWED_EXAMPLES } from "./explorer-examples";
import { EXPLORER_MAX_SERIES } from "./explorer-types";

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

test("every shipped local template is selectable; unavailable legacy templates are retired", () => {
  assert.equal(defaultExplorationsForZone(DEFAULT_ZONE).length, DEFAULT_EXPLORATIONS.length);
  for (const id of ["market-prices", "load-forecasts", "renewables-da-vs-intraday"]) assert.equal(getDefaultExplorationById(id), undefined);
});

test("country templates do not mutate defaults or saved source pipelines", () => {
  const before = JSON.stringify(DEFAULT_EXPLORATIONS);
  const template = getDefaultExplorationById("beispiel-nrv-delta")!;
  template.config.series[0]!.sources[0]!.pipeline.push({ operatorId: "rolling_mean", params: { hours: 24 } });
  assert.equal(JSON.stringify(DEFAULT_EXPLORATIONS), before);
  assert.equal(getDefaultExplorationById("missing", "FR"), undefined);
});

test("dropping unavailable formula slots never silently changes a calculation", () => {
  const original = getDefaultExplorationById("pv-frequenz")!;
  const formulaTemplate = {
    ...original,
    config: { ...original.config, series: [
      { ...original.config.series[0]!, sourceFormula: "s0 - s1", sources: [original.config.series[0]!.sources[0]!, { ...original.config.series[1]!.sources[0]!, catalogId: "rl-srl-soll-minute" }] },
      original.config.series[1]!,
    ] },
  };
  assert.equal(explorationForZone(formulaTemplate, "BE"), undefined);
});

test("reviewed examples expose raw and controlled pairs on valid axes and fixed local sources", () => {
  assert.equal(REVIEWED_EXAMPLES.length, 15);
  for (const example of REVIEWED_EXAMPLES) {
    const config = getDefaultExplorationById(example.id)!.config;
    assert.ok(config.series.length <= EXPLORER_MAX_SERIES);
    assert.ok(config.series.some(series => series.variableName === config.xyAxisX));
    assert.ok(config.series.some(series => series.variableName === config.xyAxisY));
    assert.ok(config.series.some(series => series.variableName === "x_raw"));
    assert.ok(config.series.some(series => series.variableName === "x_profile"));
    assert.ok(config.series.some(series => series.variableName === "x_within_day"));
    assert.equal(config.measurementRunIds?.length, 1);
    assert.equal(getDefaultExplorationById(example.id, "FR"), undefined);
    for (const series of config.series) {
      assert.equal(series.sources.length, 1);
      assert.deepEqual(series.sources[0]!.pipeline, []);
      assert.ok(series.sources[0]!.catalogId.startsWith("ex-"));
    }
  }
});
