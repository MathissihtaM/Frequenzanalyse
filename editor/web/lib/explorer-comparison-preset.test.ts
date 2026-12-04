import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPLORER_PRESETS } from "./entsoe-catalog";
import { comparisonSeriesForPreset } from "./explorer-comparison-preset";
import { catalogEntryById } from "./catalog-zone";
import { ENTSOE_CATALOG } from "./entsoe-catalog";

test("solar and wind comparison shortcuts preserve actual and forecast as separate variables", () => {
  for (const id of ["preset.solar_ist_vs_prog", "preset.wind_ist_vs_prog"]) {
    const preset = EXPLORER_PRESETS.find((item) => item.id === id)!;
    const configs = comparisonSeriesForPreset(preset, "DE_LU", new Set(), "de");
    assert.equal(configs.length, 2);
    assert.ok(configs[0]!.sources.every((source) => !source.catalogId.includes("fc")));
    assert.ok(configs[1]!.sources.every((source) => source.catalogId.includes("fc")));
    assert.deepEqual(configs.flatMap((item) => item.sources.map((source) => source.catalogId)), preset.catalogIds);
  }
});

test("price and load retain their separate physical units", () => {
  const preset = EXPLORER_PRESETS.find((item) => item.id === "preset.preis_und_last")!;
  const configs = comparisonSeriesForPreset(preset, "BE", new Set(["preis_da"]), "en");
  assert.equal(configs.length, 2);
  assert.equal(configs[0]!.variableName, "preis_da_2");
  assert.deepEqual(configs.map((item) => {
    assert.equal(item.sources.length, 1);
    const source = item.sources[0]!;
    assert.equal(source.zone, "BE");
    return catalogEntryById(ENTSOE_CATALOG, source.catalogId, source.zone)?.unit;
  }), ["EUR/MWh", "MW"]);
  assert.notEqual(configs[0]!.color, configs[1]!.color);
});

test("comparison shortcuts respect the eight-variable limit", () => {
  const preset = EXPLORER_PRESETS.find((item) => item.id === "preset.preis_und_last")!;
  assert.deepEqual(comparisonSeriesForPreset(preset, "DE_LU", new Set(Array.from({ length: 7 }, (_, index) => `v${index}`)), "de"), []);
});
