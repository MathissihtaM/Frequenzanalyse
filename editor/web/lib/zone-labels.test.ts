import test from "node:test";
import assert from "node:assert/strict";

import {
  catalogForZone,
  isDeLuOnlyBlobPath,
  catalogIdForZone,
} from "./catalog-zone.ts";
import { ENTSOE_CATALOG } from "./entsoe-catalog.ts";
import {
  formatZoneCode,
  zoneLabel,
  zoneSlug,
  resolveZoneBlobPath,
} from "./zone-labels.ts";

test("formatZoneCode replaces underscores with hyphens", () => {
  assert.equal(formatZoneCode("DE_LU", "de"), "DE-LU");
  assert.equal(formatZoneCode("IT_NORD", "en"), "IT-NORD");
});

test("zoneSlug is ascii lowercase", () => {
  assert.equal(zoneSlug("DE_LU"), "de_lu");
  assert.equal(zoneSlug("AT"), "at");
});

test("zoneLabel is localized", () => {
  assert.equal(zoneLabel("AT", "de"), "Österreich");
  assert.equal(zoneLabel("AT", "en"), "Austria");
});

test("resolveZoneBlobPath prefixes non-DE_LU zones", () => {
  assert.equal(resolveZoneBlobPath("generation/actual/B16.json", "AT"), "zones/AT/generation/actual/B16.json");
  assert.equal(resolveZoneBlobPath("generation/actual/B16.json", "DE_LU"), "generation/actual/B16.json");
});

test("isDeLuOnlyBlobPath detects SMARD, Fraunhofer and Netztransparenz paths", () => {
  assert.equal(isDeLuOnlyBlobPath("grid/frequency.json"), true);
  assert.equal(isDeLuOnlyBlobPath("grid/nrv_saldo_operational.json"), true);
  assert.equal(isDeLuOnlyBlobPath("generation/actual/B16.json"), false);
  assert.equal(isDeLuOnlyBlobPath("load/grid_load.json"), true);
  assert.equal(isDeLuOnlyBlobPath("generation/installed_power/battery_storage_power.json"), true);
  assert.equal(isDeLuOnlyBlobPath("generation/shares/solar_share.json"), true);
  assert.equal(isDeLuOnlyBlobPath("international/cbet/total.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/intraday_continuous.json"), true);
  assert.equal(isDeLuOnlyBlobPath("generation/forecast/tso/solar.json"), true);
  assert.equal(isDeLuOnlyBlobPath("market/balancing/imbalance_volumes.json"), false);
  assert.equal(isDeLuOnlyBlobPath("environment/water_reservoir_hydro_storage.json"), false);
  assert.equal(isDeLuOnlyBlobPath("grid/offshore_grid_outages.json"), false);
});

test("catalogForZone filters DE-only entries for AT", () => {
  const atCatalog = catalogForZone(ENTSOE_CATALOG, "AT");
  const deCatalog = catalogForZone(ENTSOE_CATALOG, "DE_LU");
  assert.ok(atCatalog.length < deCatalog.length);
  assert.ok(atCatalog.every((e) => e.zone === "AT"));
  assert.ok(!atCatalog.some((e) => isDeLuOnlyBlobPath(e.blobPath)));
});

test("catalogIdForZone prefixes zone", () => {
  assert.equal(catalogIdForZone("gen.B16", "AT"), "AT.gen.B16");
  assert.equal(catalogIdForZone("gen.B16", "DE_LU"), "gen.B16");
});
