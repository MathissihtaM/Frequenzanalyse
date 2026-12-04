import assert from "node:assert/strict";
import test from "node:test";

// Import the popup model in isolation: unrelated pages must not supply its labels.
import { buildMapClusterPopupModel, getMastrFieldLabel } from "@/figures/map-cluster-popup-model";
import { loadMessagesForLocale } from "./i18n/messages.generated";
import { translate } from "./i18n/translate";

for (const locale of ["en", "de"] as const) {
  test(`standalone plant popup resolves its labels in ${locale}`, async () => {
    await loadMessagesForLocale(locale);
    const model = buildMapClusterPopupModel({
      properties: { id: "SEE123", name: "Wind turbine", energy_type: "wind", net_kw: 4200 },
      lngLat: [10, 50], isCluster: false, firestoreDetail: null, firestoreClusterRows: null, locale,
    });
    assert.doesNotMatch(model.energyTypeLabel, /^figures\./);
    assert.notEqual(getMastrFieldLabel("hersteller", locale), "figures.field_manufacturer");
    for (const key of ["figures.ratedCapacity", "figures.singlePlant", "figures.close",
      "figures.moreMastrFieldsSuffix", "figures.detailsAndGeneration", "figures.csv", "figures.mastr"] as const) {
      assert.notEqual(translate(key, locale), key, key);
    }
  });
}
