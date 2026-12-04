import assert from "node:assert/strict";
import test from "node:test";
import { thematicPopupMetrics } from "./popup-metrics";
import { getPresetBySlug } from "./presets";
import type { ThematicMapConfig } from "./types";
import { loadMessagesForLocale } from "@/lib/i18n/messages.generated";

test("hub-height map shows the mapped height before and after details load", async () => {
  await loadMessagesForLocale("de");
  const config = getPresetBySlug("wind-hub-height")!;
  const properties = { hub_height: 135.5, power_kw: 4500 };
  const preview = thematicPopupMetrics(config, properties, null, "de");
  assert.deepEqual(preview, [{ label: "Nabenhöhe", value: "135,5 m" }]);
  assert.deepEqual(thematicPopupMetrics(config, properties, { nabenhoehe: 136 }, "de"), preview);
});

test("commissioning-year map displays the year encoded by its colors", () => {
  const metrics = thematicPopupMetrics(getPresetBySlug("wind-year")!, { commissioned: "2019-07-18" }, null, "en");
  assert.equal(metrics[0].value, "2019");
  assert.doesNotMatch(metrics[0].label, /^(mastr|figures)\./);
});

test("color and size metrics are shown once each, with real values and units", () => {
  const config: ThematicMapConfig = {
    energyType: "wind", filterGroups: [], missingData: "default",
    color: { field: "nabenhoehe", scale: "linear" },
    size: { field: "bruttoleistungKw", scale: "log" },
  };
  assert.deepEqual(thematicPopupMetrics(config, { hub_height: 100, power_kw: 4200 }, null, "de")
    .map(metric => metric.value), ["100 m", "4,20 MW"]);
  assert.equal(thematicPopupMetrics({ ...config, size: config.color }, {}, null, "en").length, 1);
});

test("manufacturer map uses a readable category instead of its catalog ID", () => {
  const metrics = thematicPopupMetrics(getPresetBySlug("wind-manufacturer")!, { manufacturer: "ENERCON GmbH" }, null, "en");
  assert.equal(metrics[0].value, "ENERCON GmbH");
  assert.doesNotMatch(metrics[0].label, /^(mastr|figures)\./);
});

test("missing values remain visible as missing; details can fill them, including zero", () => {
  const config = getPresetBySlug("wind-hub-height")!;
  assert.equal(thematicPopupMetrics(config, { hub_height: " " }, null, "de")[0].value, "—");
  assert.equal(thematicPopupMetrics(config, {}, { nabenhoehe: 0 }, "de")[0].value, "0 m");
  assert.equal(thematicPopupMetrics(config, { hub_height: "invalid" }, null, "de")[0].value, "—");
});
