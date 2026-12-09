import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { getDefaultExplorationById } from "./explorer-defaults";
import { isCatalogEntryAvailableForZone } from "./catalog-zone";
import { getCatalogEntryInfo } from "./data-source-info";

test("balancing templates resolve to local documented sources in the German catalog", () => {
  for (const id of ["srl-soll-frequenz", "uenb-frequenz-vergleich", "afrr-abruf-frequenz"]) {
    const template = getDefaultExplorationById(id);
    assert.ok(template, id);
    assert.equal(template.config.series.length, 2);
    assert.equal(getDefaultExplorationById(id, "FR"), undefined);
    for (const source of template.config.series[0]!.sources) {
      const entry = ENTSOE_CATALOG.find(e => e.id === source.catalogId);
      assert.ok(entry?.blobPath.startsWith("lokal/rl-"));
      assert.ok(getCatalogEntryInfo(entry.blobPath)?.sourceUrl);
    }
  }
});

test("fixed official balancing and cooperation datasets cannot be relabelled as another country", () => {
  const entries = ENTSOE_CATALOG.filter(e => /^lokal\/(rl|rm)-/.test(e.blobPath));
  assert.ok(entries.length > 200);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  for (const entry of entries) {
    assert.equal(isCatalogEntryAvailableForZone(entry, "DE_LU"), true);
    assert.equal(isCatalogEntryAvailableForZone(entry, "FR"), false);
    const info = getCatalogEntryInfo(entry.blobPath);
    assert.ok(info?.description && info.sourceUrl, entry.id);
  }
});
