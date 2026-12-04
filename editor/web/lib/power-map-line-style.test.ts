import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { featureFilter, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { FilterSpecification, LayerSpecification } from "maplibre-gl";
import { buildHvdcLineFilter, buildActiveNetworkFilter, POWER_LINE_GEOMETRY_FILTER, POWER_DISTRIBUTION_LV_FILTER, POWER_DISTRIBUTION_MV_FILTER, POWER_KNOWN_CLASS_HV_FILTER } from "./power-map-line-style.ts";
import overrides from "./map-network-overrides.json";
import { gridSourceFilter, gridSupplementFilter } from "./grid-data.ts";
import { DEFAULT_LINE_STYLES, LAYER_GROUP_LINES, LAYER_GROUPS, LAYER_IDS_KARTE_EINSTELLUNGEN, LAYER_LABEL_KEYS } from "../figures/power-grid-config.ts";
import { getLayerLabel } from "./i18n/map-labels-localize.ts";
import { SUPPORTED_LOCALES } from "./i18n/locales.ts";

test("medium and low voltage distribution lines have separate, nonoverlapping filters", () => {
  const low = featureFilter(POWER_DISTRIBUTION_LV_FILTER).filter;
  const medium = featureFilter(POWER_DISTRIBUTION_MV_FILTER).filter;
  for (const [voltage, isLow, isMedium] of [
    [undefined, false, false], [0, false, false], [400, true, false],
    [999, true, false], [1000, false, true], [10000, false, true],
    [20000, false, true], [49999, false, true], [50000, false, false],
  ] as const) {
    for (const key of ["voltage", "voltage_v"]) {
      const feature = { type: 2 as const, properties: { [key]: voltage } };
      assert.equal(low({ zoom: 10 }, feature), isLow, `${key}: ${voltage}`);
      assert.equal(medium({ zoom: 10 }, feature), isMedium, `${key}: ${voltage}`);
    }
  }
});

function distributionMatches(properties: Record<string, unknown>): [boolean, boolean] {
  const feature = { type: 2 as const, properties };
  const low = featureFilter(POWER_DISTRIBUTION_LV_FILTER).filter({ zoom: 10 }, feature);
  const medium = featureFilter(POWER_DISTRIBUTION_MV_FILTER).filter({ zoom: 10 }, feature);
  assert.equal(low && medium, false, "low and medium distribution scopes never overlap");
  return [low, medium];
}

test("explicit low or medium voltage class locates a distribution line without inventing a voltage", () => {
  const medium = { voltage_class: "medium", source_ids: '["enedis"]', country: "FR", name: "French distribution line" };
  const low = { voltage_class: "low", source_ids: '["enedis"]', country: "FR", name: "French distribution cable" };
  assert.deepEqual(distributionMatches(medium), [false, true]);
  assert.deepEqual(distributionMatches(low), [true, false]);
  assert.equal(Object.hasOwn(medium, "voltage"), false);
  assert.equal(Object.hasOwn(medium, "voltage_v"), false);
  assert.equal(Object.hasOwn(low, "voltage"), false);
  assert.equal(Object.hasOwn(low, "voltage_v"), false);
});

test("usable numeric voltage wins over a contradictory class and over secondary voltage_v", () => {
  const cases: [Record<string, unknown>, [boolean, boolean]][] = [
    [{ voltage: 400, voltage_class: "medium" }, [true, false]],
    [{ voltage: 20000, voltage_class: "low" }, [false, true]],
    [{ voltage: 50000, voltage_class: "medium" }, [false, false]],
    [{ voltage: 50000, voltage_class: "low" }, [false, false]],
    [{ voltage: 320000, voltage_class: "medium" }, [false, false]],
    [{ voltage: 320000, voltage_class: "low" }, [false, false]],
    [{ voltage: 400, voltage_v: 20000, voltage_class: "medium" }, [true, false]],
    [{ voltage: 20000, voltage_v: 400, voltage_class: "low" }, [false, true]],
    [{ voltage: 50000, voltage_v: 400, voltage_class: "low" }, [false, false]],
    [{ voltage_v: 400, voltage_class: "medium" }, [true, false]],
    [{ voltage_v: 20000, voltage_class: "low" }, [false, true]],
    [{ voltage_v: 50000, voltage_class: "medium" }, [false, false]],
  ];
  for (const [properties, expected] of cases) assert.deepEqual(distributionMatches(properties), expected);
});

test("malformed primary voltage cannot hide usable voltage_v or enable numeric boolean voltage", () => {
  const invalid = [undefined, null, "unknown", "HTA", 0, -1, false, true, NaN, Infinity, -Infinity];
  for (const voltage of invalid) {
    assert.deepEqual(distributionMatches({ voltage, voltage_v: 400, voltage_class: "medium" }), [true, false]);
    assert.deepEqual(distributionMatches({ voltage, voltage_v: 20000, voltage_class: "low" }), [false, true]);
    assert.deepEqual(distributionMatches({ voltage, voltage_v: 50000, voltage_class: "low" }), [false, false]);
    for (const key of ["voltage", "voltage_v"]) {
      assert.deepEqual(distributionMatches({ [key]: voltage, voltage_class: "medium" }), [false, true]);
      assert.deepEqual(distributionMatches({ [key]: voltage, voltage_class: "low" }), [true, false]);
      assert.deepEqual(distributionMatches({ [key]: voltage }), [false, false]);
    }
  }
});

test("ambiguous classes and provider, country, name or class hints do not imply distribution voltage", () => {
  for (const voltage_class of [undefined, null, "", "unknown", "ambiguous", "HTA/BT", "HTA", "BT", "medium;low", "medium/low", "mv", "lv", "high", "Medium", "LOW", " medium", ["medium"], { type: "low" }]) {
    assert.deepEqual(distributionMatches({ voltage_class, source_ids: '["enedis"]', country: "FR", name: "HTA / BT cable" }), [false, false]);
  }
  for (const properties of [
    { source_ids: '["enedis"]' }, { country: "FR" }, { operator: "Enedis" }, { name: "HTA" },
    { voltage_class_hint: "medium" }, { voltage_class_hint: "low" },
    { source_ids: '["enedis"]', country: "FR", name: "BT", voltage_class_hint: "low" },
  ]) assert.deepEqual(distributionMatches(properties), [false, false]);
});

test("class fallback retains source, admission and geometry predicates without changing feature attributes", () => {
  const sourceSelection = ["enedis"];
  for (const [voltage_class, scope] of [["medium", POWER_DISTRIBUTION_MV_FILTER], ["low", POWER_DISTRIBUTION_LV_FILTER]] as const) {
    const base: FilterSpecification = ["all", POWER_LINE_GEOMETRY_FILTER, scope];
    const snapshot = structuredClone(base);
    const predicate = gridSourceFilter(gridSupplementFilter(base, true), sourceSelection);
    assert.ok(predicate);
    const matches = featureFilter(predicate).filter;
    const properties = Object.freeze({ canonical_id: "g_1234567890abcdef12345678", voltage_class,
      source_ids: '["enedis"]', admission_status: "enriched", country: "FR", name: "Original source name",
      unknown_metadata: { retained: true }, frequency_values_hz: "[50]" });
    const attributes = structuredClone(properties);
    assert.equal(matches({ zoom: 10 }, { type: 2, properties }), true);
    assert.equal(matches({ zoom: 10 }, { type: 2, properties: { ...properties, admission_status: "new_asset" } }), true);
    assert.equal(matches({ zoom: 10 }, { type: 2, properties: { ...properties, admission_status: "baseline" } }), false);
    assert.equal(matches({ zoom: 10 }, { type: 2, properties: { ...properties, source_ids: '["other"]' } }), false);
    assert.equal(matches({ zoom: 10 }, { type: 2, properties: { ...properties, source_ids: '["enedis-other"]' } }), false);
    assert.equal(matches({ zoom: 10 }, { type: 1, properties }), false);
    assert.equal(matches({ zoom: 10 }, { type: 3, properties }), false);
    assert.deepEqual(properties, attributes);
    assert.deepEqual(base, snapshot);
    assert.deepEqual(sourceSelection, ["enedis"]);
  }
});

test("distribution class expressions compile in valid MapLibre line styles", () => {
  const layers: LayerSpecification[] = [
    { id: "distribution-medium", type: "line", source: "power", "source-layer": "lines_lv", minzoom: 10,
      filter: ["all", POWER_LINE_GEOMETRY_FILTER, POWER_DISTRIBUTION_MV_FILTER], paint: { "line-color": "#14b8a6", "line-width": 1.5 } },
    { id: "distribution-low", type: "line", source: "power", "source-layer": "lines_lv", minzoom: 10,
      filter: ["all", POWER_LINE_GEOMETRY_FILTER, POWER_DISTRIBUTION_LV_FILTER], paint: { "line-color": "#22c55e", "line-width": 1.5 } },
  ];
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } }, layers }), []);
});

test("the explicit high-voltage class is visible only when both nominal voltage fields are unusable", () => {
  const high = featureFilter(POWER_KNOWN_CLASS_HV_FILTER).filter;
  const matches = (properties: Record<string, unknown>) => high({ zoom: 8 }, { type: 2, properties });
  assert.equal(matches({ voltage_class: "high" }), true);
  const invalid = [undefined, null, "unknown", "HTB", 0, -1, false, true, NaN, Infinity, -Infinity];
  for (const voltage of invalid) {
    for (const key of ["voltage", "voltage_v"]) {
      const properties = { [key]: voltage, voltage_class: "high" };
      assert.equal(matches(properties), true);
      assert.deepEqual(distributionMatches(properties), [false, false]);
    }
  }
  for (const voltage of [400, 20000, 50000, 380000]) {
    for (const key of ["voltage", "voltage_v"]) assert.equal(matches({ [key]: voltage, voltage_class: "high" }), false);
    for (const malformed of invalid) assert.equal(matches({ voltage: malformed, voltage_v: voltage, voltage_class: "high" }), false);
  }
  assert.deepEqual(distributionMatches({ voltage: 400, voltage_class: "high" }), [true, false]);
  assert.deepEqual(distributionMatches({ voltage: 20000, voltage_class: "high" }), [false, true]);
});

test("high-voltage class filtering accepts no unreviewed raw aliases, ambiguous classes or provider hints", () => {
  const high = featureFilter(POWER_KNOWN_CLASS_HV_FILTER).filter;
  for (const voltage_class of [undefined, null, "", "unknown", "mixed", "ambiguous", "HTB", "THT", "EHV", "HV", "extra_high", "high;medium", "high/low", "High", "HIGH", ["high"], { value: "high" }]) {
    assert.equal(high({ zoom: 8 }, { type: 2, properties: { voltage_class, country: "FR", source_ids: '["rte"]', name: "THT EHV line" } }), false);
  }
  for (const properties of [
    { country: "FR" }, { source_ids: '["rte"]' }, { name: "HTB" }, { voltage_class_hint: "high" },
    { country: "US", operator: "Transmission operator", name: "500 kV EHV", voltage_class_hint: "high" },
  ]) assert.equal(high({ zoom: 8 }, { type: 2, properties }), false);
  for (const voltage_class of ["medium", "low"]) assert.equal(high({ zoom: 8 }, { type: 2, properties: { voltage_class } }), false);
});

test("known high class retains canonical IDs, source, admission, active-state and geometry predicates", () => {
  const base: FilterSpecification = ["all", POWER_LINE_GEOMETRY_FILTER, POWER_KNOWN_CLASS_HV_FILTER, buildActiveNetworkFilter(overrides.release_id)];
  const snapshot = structuredClone(base);
  const predicate = gridSourceFilter(gridSupplementFilter(base, true), ["osm"]);
  assert.ok(predicate);
  const matches = featureFilter(predicate).filter;
  const properties = Object.freeze({ canonical_id: "g_1234567890abcdef12345678", id: "grid:original",
    voltage_class: "high", source_ids: '["osm"]', admission_status: "enriched", country: "FR",
    name: "Original HV route", current_type: "ac", frequency_hz: 50, original_metadata: { untouched: true } });
  const attributes = structuredClone(properties);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties }), true);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties: { ...properties, admission_status: "new_asset" } }), true);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties: { ...properties, admission_status: "baseline" } }), false);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties: { ...properties, source_ids: '["other"]' } }), false);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties: { ...properties, source_ids: '["osm-other"]' } }), false);
  assert.equal(matches({ zoom: 8 }, { type: 2, properties: { ...properties, canonical_id: overrides.excluded_planned_canonical_ids[0] } }), false);
  assert.equal(matches({ zoom: 8 }, { type: 1, properties }), false);
  assert.equal(matches({ zoom: 8 }, { type: 3, properties }), false);
  assert.deepEqual(properties, attributes);
  assert.deepEqual(base, snapshot);
});

test("the class-only HV layer belongs to map lines/settings and compiles at zoom 8 with its default color", () => {
  const id = "lines_voltage_class";
  assert.ok(LAYER_GROUPS.find((group) => group.groupKey === LAYER_GROUP_LINES)?.ids.includes(id));
  assert.ok(LAYER_IDS_KARTE_EINSTELLUNGEN.includes(id));
  assert.equal(LAYER_GROUPS.filter((group) => group.ids.includes(id)).length, 1);
  assert.equal(DEFAULT_LINE_STYLES[id]?.color, "#9a86c9");
  assert.ok(Number.isFinite(DEFAULT_LINE_STYLES[id]?.width) && DEFAULT_LINE_STYLES[id].width > 0);
  const layer: LayerSpecification = { id, type: "line", source: "power", "source-layer": id, minzoom: 8,
    filter: ["all", POWER_LINE_GEOMETRY_FILTER, POWER_KNOWN_CLASS_HV_FILTER],
    paint: { "line-color": DEFAULT_LINE_STYLES[id].color, "line-width": DEFAULT_LINE_STYLES[id].width } };
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } }, layers: [layer] }), []);
});

test("the voltage-class HV layer has explicit labels in all ten map locales and resolves them at runtime", () => {
  const id = "lines_voltage_class", key = "layer_lines_voltage_class";
  assert.equal(LAYER_LABEL_KEYS[id], key);
  assert.equal(SUPPORTED_LOCALES.length, 10);
  for (const locale of SUPPORTED_LOCALES) {
    const dictionary = JSON.parse(readFileSync(new URL(`./i18n/locales/${locale}/map.json`, import.meta.url), "utf8")) as Record<string, unknown>;
    assert.equal(Object.hasOwn(dictionary, key), true, locale);
    const label = dictionary[key];
    assert.equal(typeof label, "string");
    assert.ok((label as string).trim().length > 0);
    assert.equal(getLayerLabel(id, locale), label);
    assert.notEqual(label, id);
    assert.notEqual(label, key);
    assert.notEqual(label, `map.${key}`);
  }
  assert.equal(getLayerLabel(id, "de"), "Hochspannung (ohne Voltwert)");
});

test("HGÜ requires pure DC and high voltage; missing Hz never becomes zero", () => {
  const predicate = buildHvdcLineFilter();
  const matches = featureFilter(predicate).filter;
  for (const props of [{ frequency_hz: 0 }, { frequency: "0" }, { frequency: "0 Hz" }, { current_type: "dc" }, { frequency: "0;0" }]) {
    assert.equal(matches({ zoom: 6 }, { type: 2, properties: { voltage: 525000, ...props } }), true);
  }
  for (const props of [{}, { frequency: "50" }, { frequency: "16.7" }, { frequency: "50;0" },
    { current_type: "mixed", frequency_hz: 0 }, { current_type: "ac", frequency_hz: 0 }, { current_type: "dc", frequency: 50 }]) {
    assert.equal(matches({ zoom: 6 }, { type: 2, properties: { voltage: 525000, ...props } }), false);
  }
  assert.equal(matches({ zoom: 12 }, { type: 2, properties: { frequency: "0", voltage: 750 } }), false);
  assert.equal(matches({ zoom: 12 }, { type: 1, properties: { frequency: "0", voltage: 525000 } }), false);
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } },
    layers: [{ id: "hvdc", type: "line", source: "power", "source-layer": "lines_hv_plus", filter: predicate,
      paint: { "line-color": "#dc2626", "line-dasharray": [2, 1.2] } }] }), []);
});

test("reviewed old archive IDs are release-specific and retain source/admission predicates", () => {
  const cid = overrides.hvdc_canonical_ids[0];
  assert.ok(cid);
  const props = { canonical_id: cid, voltage: 525000, source_ids: '["osm"]', admission_status: "enriched" };
  const native = featureFilter(buildHvdcLineFilter(overrides.release_id)).filter;
  assert.equal(native({ zoom: 6 }, { type: 2, properties: props }), true);
  assert.equal(featureFilter(buildHvdcLineFilter("new-release")).filter({ zoom: 6 }, { type: 2, properties: props }), false);
  const predicate = gridSourceFilter(gridSupplementFilter(["all", buildHvdcLineFilter(overrides.release_id), buildActiveNetworkFilter(overrides.release_id)], true), ["osm"]);
  const matches = featureFilter(predicate!).filter;
  assert.equal(matches({ zoom: 6 }, { type: 2, properties: props }), true);
  assert.equal(matches({ zoom: 6 }, { type: 2, properties: { ...props, source_ids: '["liander"]' } }), false);
});

test("confirmed uncommissioned segments are hidden without treating unreviewed lines as planned", () => {
  const planned = overrides.excluded_planned_canonical_ids;
  assert.ok(planned.length);
  const active = featureFilter(buildActiveNetworkFilter(overrides.release_id)).filter;
  assert.equal(active({ zoom: 6 }, { type: 2, properties: { canonical_id: planned[0] } }), false);
  assert.equal(active({ zoom: 6 }, { type: 2, properties: { canonical_id: overrides.hvdc_canonical_ids[0] } }), true);
  assert.equal(active({ zoom: 6 }, { type: 2, properties: { canonical_id: "unreviewed-line" } }), true);
  assert.equal(featureFilter(buildActiveNetworkFilter("new-release")).filter({ zoom: 6 }, { type: 2, properties: { canonical_id: planned[0] } }), true);
});
