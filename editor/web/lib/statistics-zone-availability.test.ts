import test from "node:test";
import assert from "node:assert/strict";

import { catalogEntryById, catalogForZone, isDeLuOnlyBlobPath } from "./catalog-zone";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { STATISTICS_NAV_BLOB_REQUIREMENTS } from "./statistics-nav-blob-requirements";
import { statisticsMultiDatasetHiddenHrefs } from "./statistics-single-dataset-policy";
import { DEFAULT_ZONE, SYNC_ZONE_CODES, ZONE_NEIGHBORS, zoneLabel } from "./zone-labels";
import { SUPPORTED_LOCALES } from "./i18n/locales";
import { localizeCatalogEntry } from "./i18n/catalog-labels";
import { hiddenStatisticsHrefsForZone } from "./statistics-zone-availability";

const FRAUNHOFER_MARKERS = [
  "generation/shares/",
  "generation/installed_power/",
  "load/grid_load",
  "international/cbet/",
  "generation/public_power/",
  "generation/total_power/",
  "grid/frequency",
];

function visibleHrefsForZone(zone: string): string[] {
  const zoneHidden = hiddenStatisticsHrefsForZone(zone);
  const multiHidden = statisticsMultiDatasetHiddenHrefs(zone);
  return Object.keys(STATISTICS_NAV_BLOB_REQUIREMENTS)
    .filter((href) => !zoneHidden.has(href) && !multiHidden.has(href))
    .sort();
}

function deOnlyBlobLeaks(zone: string): Array<{ href: string; blob: string }> {
  const leaks: Array<{ href: string; blob: string }> = [];
  for (const href of visibleHrefsForZone(zone)) {
    const req = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
    if (!req || !("blobs" in req) || !req.blobs?.length) continue;
    for (const blob of req.blobs) {
      if (isDeLuOnlyBlobPath(blob)) leaks.push({ href, blob });
    }
  }
  return leaks;
}

test("no DE-only blobs on visible statistics pages for any non-DE_LU zone", () => {
  const failures: string[] = [];
  for (const zone of SYNC_ZONE_CODES) {
    if (zone === DEFAULT_ZONE) continue;
    for (const { href, blob } of deOnlyBlobLeaks(zone)) {
      failures.push(`${zone}: ${href} → ${blob}`);
    }
  }
  assert.equal(failures.length, 0, failures.join("\n"));
});

test("DE_LU has more visible statistics pages than a typical neighbor zone", () => {
  const deCount = visibleHrefsForZone(DEFAULT_ZONE).length;
  const atCount = visibleHrefsForZone("AT").length;
  assert.ok(deCount > atCount, `DE_LU=${deCount} AT=${atCount}`);
});

test("isDeLuOnlyBlobPath: ENTSO-E multi-zone paths stay available", () => {
  assert.equal(isDeLuOnlyBlobPath("generation/actual/B16.json"), false);
  assert.equal(isDeLuOnlyBlobPath("market/balancing/imbalance_volumes.json"), false);
  assert.equal(isDeLuOnlyBlobPath("environment/water_reservoir_hydro_storage.json"), false);
  assert.equal(isDeLuOnlyBlobPath("generation/outages/generation_units.json"), false);
  assert.equal(isDeLuOnlyBlobPath("grid/offshore_grid_outages.json"), false);
});

test("isDeLuOnlyBlobPath: Fraunhofer/SMARD/Netztransparenz paths stay DE-only", () => {
  assert.equal(isDeLuOnlyBlobPath("load/grid_load.json"), true);
  assert.equal(isDeLuOnlyBlobPath("generation/forecast/tso/solar.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/intraday_continuous.json"), true);
  assert.equal(isDeLuOnlyBlobPath("grid/nrv_saldo_operational.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/prices/rebap.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/prices/rebap_over.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/prices/id_aep.json"), true);
});

test("international source pickers exclude German reBAP and AEP variants", () => {
  const paths = catalogForZone(ENTSOE_CATALOG, "BE").map((entry) => entry.blobPath);
  for (const path of ["market/prices/rebap.json", "market/prices/rebap_over.json", "market/prices/aep_estimator.json", "market/prices/id_aep.json"]) {
    assert.ok(!paths.includes(path), path);
    assert.ok(catalogForZone(ENTSOE_CATALOG, DEFAULT_ZONE).some((entry) => entry.blobPath === path), path);
  }
});

test("border sources match every selected zone's actual neighbours and localize their names", () => {
  for (const zone of SYNC_ZONE_CODES) {
    const borders = catalogForZone(ENTSOE_CATALOG, zone)
      .filter((entry) => entry.blobPath.startsWith("international/physical_flows/"));
    assert.equal(borders.length, ZONE_NEIGHBORS[zone].length * 2, zone);
    for (const neighbor of ZONE_NEIGHBORS[zone]) {
      for (const direction of ["export_to", "import_from"]) {
        const path = `international/physical_flows/${direction}_${neighbor}.json`;
        const entry = borders.find((entry) => entry.blobPath === path)!;
        assert.ok(entry, `${zone}: ${path}`);
        assert.equal(catalogEntryById(ENTSOE_CATALOG, entry.id, zone)?.blobPath, path);
        for (const locale of SUPPORTED_LOCALES) {
          assert.ok(localizeCatalogEntry(entry, locale).label.includes(zoneLabel(neighbor, locale)), `${zone}: ${neighbor}: ${locale}`);
        }
      }
    }
  }
  assert.ok(!catalogForZone(ENTSOE_CATALOG, "BE").some((entry) => entry.blobPath.endsWith("export_to_AT.json")));
});

test("no Fraunhofer blob markers on visible pages for non-DE_LU zones", () => {
  const failures: string[] = [];
  for (const zone of SYNC_ZONE_CODES) {
    if (zone === DEFAULT_ZONE) continue;
    for (const href of visibleHrefsForZone(zone)) {
      const req = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
      if (!req || !("blobs" in req) || !req.blobs?.length) continue;
      for (const blob of req.blobs) {
        if (FRAUNHOFER_MARKERS.some((m) => blob.includes(m))) {
          failures.push(`${zone}: ${href} → ${blob}`);
        }
      }
    }
  }
  assert.equal(failures.length, 0, failures.join("\n"));
});
