import assert from "node:assert/strict";
import { test } from "node:test";

import { buildMapClusterPopupModel } from "@/figures/map-cluster-popup-model";
import { formatDetailRow } from "@/lib/mastr-detail-display";
import { lookupMastrKatalogDetailed, localizeMastrCatalogValue } from "@/lib/mastr-katalog";
import { MASTR_KATALOG_ID_TO_LABEL } from "@/lib/mastr-katalog.generated";
import { filterFieldsForEnergyType } from "@/lib/thematic-maps/field-registry";
import { energyTypeSelectOptions } from "@/lib/thematic-maps/thematic-config-utils";
import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import { localizeCatalogEntry } from "@/lib/i18n/catalog-labels";
import { getPsrLabel } from "@/lib/generation-source-colors";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { localizeRegionName } from "@/lib/i18n/region-labels";
import { translate } from "@/lib/i18n/translate";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

test("official MaStR catalog values and category hints follow every selected language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const row = formatDetailRow("betriebsstatus", "35", "firestore", locale);
    const meta = lookupMastrKatalogDetailed(35, locale)!;
    assert.equal(row.value, translate("mastr.value_35" as TranslationKey, locale));
    assert.equal(row.label, translate("mastr.field_betriebsstatus" as TranslationKey, locale));
    assert.ok(row.hint?.includes(meta.categoryName!));
    assert.ok(row.hint?.includes("35"));
    assert.equal(localizeMastrCatalogValue("In Betrieb", locale), row.value);
    if (locale !== "de") assert.notEqual(row.value, "In Betrieb", locale);
  }
  assert.equal(MASTR_KATALOG_ID_TO_LABEL[35], "In Betrieb", "original register data is preserved");
});

test("catalog IDs do not replace measurements, postcodes or manufacturer names", () => {
  assert.equal(lookupMastrKatalogDetailed(1571, "en")?.label, "ABB Power-One Italy SpA");
  assert.equal(formatDetailRow("plz", "35", "firestore", "en").value, "35");
  assert.equal(formatDetailRow("nettonennleistungKw", 35, "firestore", "en").hint, undefined);
  assert.match(formatDetailRow("nettonennleistungKw", 35, "firestore", "en").value, /kW$/);
  assert.equal(formatDetailRow("notstromaggregat", 1, "firestore", "en").value, translate("mastr.yes" as TranslationKey, "en"));
  assert.equal(formatDetailRow("notstromaggregat", false, "firestore", "en").value, translate("mastr.no" as TranslationKey, "en"));
});

test("MaStR popup preview and expanded properties use the same localized catalog values", () => {
  const data = {
    mastrNummer: "SEE123", nameStromerzeugungseinheit: "Example plant", technologie: "pv",
    artDerSolaranlage: 853, hauptausrichtung: 699, betriebsstatus: 35,
    nettonennleistungKw: 150, inbetriebnahme: "2024-06-01",
  };
  const model = buildMapClusterPopupModel({
    properties: { id: "SEE123", energy_type: "pv" }, lngLat: [10, 50], isCluster: false,
    firestoreDetail: data, firestoreClusterRows: null, locale: "en",
  });
  assert.equal(model.units[0]?.lage, formatDetailRow("artDerSolaranlage", 853, "firestore", "en").value);
  assert.equal(model.units[0]?.ausrichtung, formatDetailRow("hauptausrichtung", 699, "firestore", "en").value);
  assert.equal(model.units[0]?.rawData, data);
  assert.equal(model.units[0]?.mastrNr, "SEE123");
});

test("thematic field and energy options translate display names while retaining filter values", () => {
  const de = filterFieldsForEnergyType("wind", "de");
  const en = filterFieldsForEnergyType("wind", "en");
  assert.deepEqual(en.map(({ firestore, pmtiles }) => ({ firestore, pmtiles })), de.map(({ firestore, pmtiles }) => ({ firestore, pmtiles })));
  assert.notEqual(en.find((f) => f.firestore === "nabenhoehe")?.label, de.find((f) => f.firestore === "nabenhoehe")?.label);
  assert.deepEqual(energyTypeSelectOptions("en").map((o) => o.value), energyTypeSelectOptions("de").map((o) => o.value));
  assert.notEqual(energyTypeSelectOptions("en").find((o) => o.value === "all")?.label, energyTypeSelectOptions("de").find((o) => o.value === "all")?.label);
});

test("raw country names from OSM and PyPSA use the selected language", () => {
  assert.equal(localizeRegionName("Germany", "fr"), "Allemagne");
  assert.equal(localizeRegionName("Deutschland", "es"), "Alemania");
  assert.equal(formatDetailRow("country", "DE", "tile", "en").value, "Germany");
  assert.equal(localizeRegionName("Private site", "de"), "Private site");
});

test("generated catalog labels and PSR names translate without changing series identities", () => {
  const entry = ENTSOE_CATALOG.find((item) => item.label === "Inst. Leistung Erdgas")!;
  assert.ok(entry, "fixture is present in the generated explorer catalog");
  for (const locale of SUPPORTED_LOCALES) {
    const localized = localizeCatalogEntry(entry, locale);
    assert.equal(localized.id, entry.id);
    assert.equal(localized.blobPath, entry.blobPath);
    assert.equal(localized.zone, entry.zone);
    assert.equal(getPsrLabel("B04", locale), translate("catalog.psr_B04" as TranslationKey, locale));
    if (locale !== "de") assert.ok(!localized.label.includes("Inst. Leistung"), locale);
  }
});
