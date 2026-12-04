import test from "node:test";
import assert from "node:assert/strict";

import {
  colorForMetric,
  computeMetricDomain,
  formatMetricValue,
  lightenMetricColor,
  paletteLabelForId,
} from "@/lib/border-flows-choropleth";

test("computeMetricDomain returns min/max span", () => {
  const domain = computeMetricDomain({ AT: 10, DE_LU: 30, FR: 20 });
  assert.deepEqual(domain, { min: 10, max: 30 });
});

test("computeMetricDomain handles flat values", () => {
  const domain = computeMetricDomain({ AT: 5, FR: 5 });
  assert.ok(domain);
  assert.equal(domain!.min, 5);
  assert.ok(domain!.max > domain!.min);
});

test("colorForMetric interpolates across domain", () => {
  const domain = { min: 0, max: 100 };
  const low = colorForMetric(0, domain, "viridis");
  const high = colorForMetric(100, domain, "viridis");
  assert.notEqual(low, high);
});

test("lightenMetricColor brightens base color", () => {
  const base = "#440154";
  const lighter = lightenMetricColor(base, 0.2);
  assert.notEqual(base, lighter);
});

test("formatMetricValue includes unit", () => {
  const s = formatMetricValue(1234.5, "MW");
  assert.match(s, /MW$/);
  assert.match(s, /1[.,]?235/);
});

test("paletteLabelForId returns label", () => {
  assert.equal(paletteLabelForId("viridis"), "Viridis");
});

test("palette labels and number formatting follow an explicit selected language", () => {
  assert.equal(paletteLabelForId("blues", "en"), "Blue");
  assert.equal(paletteLabelForId("blues", "fr"), "Bleu");
  assert.equal(paletteLabelForId("greens", "de"), "Grün");
  assert.equal(paletteLabelForId("ylorrd", "it"), "Giallo–Rosso");
  assert.equal(formatMetricValue(12.5, "MW", "en"), "12.5 MW");
  assert.equal(formatMetricValue(12.5, "MW", "de"), "12,5 MW");
});
