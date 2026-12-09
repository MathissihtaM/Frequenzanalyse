import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { getDefaultExplorationById } from "./explorer-defaults";
import { isCatalogEntryAvailableForZone } from "./catalog-zone";
import { getCatalogEntryInfo } from "./data-source-info";

test("platform sources expose provenance and retain their actual fixed area", () => {
  const entries = ENTSOE_CATALOG.filter(e => e.blobPath.startsWith("lokal/ep-"));
  assert.ok(entries.length > 0);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  for (const platform of ["IGCC", "PICASSO", "MARI"]) assert.ok(entries.some(e => e.group?.endsWith(platform)), platform);
  for (const entry of entries) {
    const info = getCatalogEntryInfo(entry.blobPath);
    assert.ok(info?.sourceUrl && info.description, entry.id);
    assert.equal(isCatalogEntryAvailableForZone(entry, "DE_LU"), true);
    assert.equal(isCatalogEntryAvailableForZone(entry, "FR"), false);
  }
});

test("frequency comparisons resolve separate quantities and prices without mixing units", () => {
  for (const [id, unit] of [["igcc-frequenz", "MW"], ["picasso-frequenz", "EUR/MWh"], ["mari-frequenz", "EUR/MWh"]]) {
    const template = getDefaultExplorationById(id!);
    assert.ok(template, id);
    assert.equal(template.config.series.length, 2);
    assert.equal(template.config.series[1]!.sources[0]!.catalogId, "freq");
    const entry = ENTSOE_CATALOG.find(e => e.id === template.config.series[0]!.sources[0]!.catalogId);
    assert.equal(entry?.unit, unit);
    assert.equal(getDefaultExplorationById(id!, "FR"), undefined);
  }
});
