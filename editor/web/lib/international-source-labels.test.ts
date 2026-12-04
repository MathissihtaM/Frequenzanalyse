import assert from "node:assert/strict";
import test from "node:test";
import { catalogForZone, ENTSOE_CATALOG } from "./entsoe-catalog";
import { getCatalogDisplayLabel } from "./i18n/catalog-labels";
import { statisticsSourceName } from "./statistics-source-names";
import { lookupEntsoeSeriesMeta } from "./entsoe-series-metadata";
import { getCatalogEntryInfo, SOURCE_ENTSOE, SOURCE_ENTSOE_URL } from "./data-source-info";
import { sourceProviderLabel } from "./source-provider-label";
import { SUPPORTED_LOCALES } from "./i18n/locales";
import { ZONE_NEIGHBORS } from "./zone-labels";

test("border metadata retains the counterpart country for every German neighbour", () => {
  for (const neighbor of ZONE_NEIGHBORS.DE_LU) for (const direction of ["export_to", "import_from"]) {
    const path = `international/physical_flows/${direction}_${neighbor}.json`;
    const info = lookupEntsoeSeriesMeta(path)!;
    assert.ok(info.titleDe.length > "Physikalischer Export nach ".length, path);
    assert.doesNotMatch(info.descriptionDe, /nach\s*\(|aus\s+nach|\{neighbor\}/, path);
    assert.ok(getCatalogEntryInfo(path, "de", "DE_LU")?.description.includes(info.titleDe.split(/nach |aus /)[1]!), path);
  }
  assert.match(lookupEntsoeSeriesMeta("international/transfer_capacities/ntc_week_ahead_DK_1.json")!.titleDe, /Dänemark.*DK1/);
});

test("stale cached titles cannot erase border names and every direction stays distinct", () => {
  const entries = catalogForZone(ENTSOE_CATALOG, "DE_LU").filter((entry) => entry.blobPath.startsWith("international/physical_flows/"));
  for (const locale of SUPPORTED_LOCALES) {
    const labels = entries.map((entry) => getCatalogDisplayLabel(entry, locale, "Physikalischer Export nach"));
    assert.equal(new Set(labels).size, entries.length, locale);
    assert.ok(labels.every((name) => name !== "Physikalischer Export nach"), locale);
  }
  assert.match(statisticsSourceName("international/physical_flows/export_to_AT.json", "de")!, /Österreich/);
  assert.match(statisticsSourceName("international/physical_flows/import_from_DK_1.json", "en")!, /Denmark.*DK1/);
});

test("international source families include their country and keep their meaning", () => {
  assert.equal(statisticsSourceName("international/cbet/at.json", "de"), "Kommerzieller Grenzstromhandel (CBET) · Österreich");
  assert.match(statisticsSourceName("international/cbet/dk.json", "de")!, /Dänemark/);
  assert.match(statisticsSourceName("international/cbet/no.json", "de")!, /Norwegen/);
  assert.match(statisticsSourceName("international/scheduled_exchanges/import_from_AT.json", "de")!, /Handelsprogramm Import.*Österreich/);
  assert.match(statisticsSourceName("international/transfer_capacities/ntc_week_ahead_AT.json", "de")!, /NTC Week-Ahead.*Österreich/);
});

test("short provider captions preserve the full source information", () => {
  const info = { description: "Measured flow", source: SOURCE_ENTSOE, sourceUrl: SOURCE_ENTSOE_URL };
  assert.equal(sourceProviderLabel(info), "ENTSO-E");
  assert.equal(info.source, "ENTSO-E Transparency Platform");
  assert.equal(sourceProviderLabel({ ...info, sourceUrl: "https://www.energy-charts.info/" }), "Fraunhofer ISE");
});
