import assert from "node:assert/strict";
import test from "node:test";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { catalogEntryById } from "./catalog-zone";
import { buildVariableDisplayName, getCatalogDisplayLabel, localizeCatalogEntry } from "./i18n/catalog-labels";
import { statisticsSourceName } from "./statistics-source-names";
import { explorerSeriesDisplayName } from "./explorer-series-name";
import { normalizeSourceFormula, renameSourceFormulaReferences } from "./explorer-source-formula";
import { evaluateFormulaAt } from "./series-formula";
import { navLabelByHref } from "./i18n/nav-labels.generated";
import { SUPPORTED_LOCALES } from "./i18n/locales";
import mapping from "./statistics-source-names.generated.json";

test("source labels follow current statistics titles despite stale backend titles", () => {
  for (const [id, href] of [
    ["gen.B16", "/statistics/generation/solar"],
    ["gen.B01", "/statistics/generation/biomass"],
    ["load.total", "/statistics/consumption/actual-load"],
    ["grid.nrvMin", "/statistics/grid/nrv-saldo"],
  ]) {
    const entry = ENTSOE_CATALOG.find((entry) => entry.id === id)!;
    assert.ok(entry, id);
    for (const locale of SUPPORTED_LOCALES) {
      const expected = navLabelByHref(href, locale, "missing");
      assert.equal(statisticsSourceName(entry.blobPath, locale), expected);
      assert.equal(localizeCatalogEntry(entry, locale).shortLabel, expected);
      assert.equal(getCatalogDisplayLabel(entry, locale, "OUTDATED BACKEND TITLE"), buildVariableDisplayName(entry, locale));
    }
  }
});

test("combined statistics keep their individual series identifiable", () => {
  assert.equal(statisticsSourceName("generation/forecast/solar_day_ahead.json", "de"), "Prognose Solar (ENTSO-E) · Day-Ahead");
  assert.equal(statisticsSourceName("generation/forecast/solar_intraday.json", "de"), "Prognose Solar (ENTSO-E) · Intraday");
  assert.equal(statisticsSourceName("market/market_premium_monthly.json", "de"), "Marktprämie (EEG) · Monatlich");
  assert.equal(statisticsSourceName("load/load_forecast_day_ahead.json", "de"), "Lastprognosen · Day-Ahead");
  assert.equal(statisticsSourceName("load/load_forecast_week_ahead.json", "de"), "Lastprognosen · Woche");
  assert.notEqual(statisticsSourceName("generation/actual/B18.json", "de"), statisticsSourceName("generation/actual/B19.json", "de"));
});

test("source names retain the selected bidding zone", () => {
  const entry = catalogEntryById(ENTSOE_CATALOG, "gen.B16", "FR")!;
  assert.equal(getCatalogDisplayLabel(entry, "de", "Ist-Erzeugung Solar"), "Solar (FR)");
});

test("all generated mappings resolve instead of exposing translation keys or placeholders", () => {
  for (const path of Object.keys(mapping)) for (const locale of SUPPORTED_LOCALES) {
    const name = statisticsSourceName(path, locale);
    assert.ok(name, `${path}: ${locale}`);
    assert.doesNotMatch(name, /statisticsPages\.|\{(?:zone|name|from|to)\}/, `${path}: ${locale}`);
  }
});

test("automatic variable labels refresh while custom labels are preserved", () => {
  const base = { sources: [{ catalogId: "gen.B16", zone: "DE_LU", pipeline: [] }], sourceFormula: "", variableName: "solar", displayName: "Ist-Erzeugung Solar (DE-LU)", color: "#15803d" };
  assert.equal(explorerSeriesDisplayName(base, "de"), "Solar (DE-LU)");
  assert.equal(explorerSeriesDisplayName({ ...base, displayName: "Meine Dachanlage" }, "de"), "Meine Dachanlage");
});

test("renaming named formula references preserves the numerical calculation", () => {
  const before = ["Ist-Erzeugung Solar", "Last (Ist)"];
  const after = ["Solar", "Last"];
  const updated = renameSourceFormulaReferences("[Ist-Erzeugung Solar] / [Last (Ist)] + a", before, after);
  assert.equal(updated, "[Solar] / [Last] + a");
  assert.equal(evaluateFormulaAt(normalizeSourceFormula(updated, after), { s0: 10, s1: 5 }), 12);
  assert.equal(renameSourceFormulaReferences("[Solar] - [Last]", after, ["Last", "Solar"]), "[Last] - [Solar]");
});
