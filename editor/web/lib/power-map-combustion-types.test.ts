import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { Color, createPropertyExpression, featureFilter, v8 } from "@maplibre/maplibre-gl-style-spec";
import {
  ALL_ENERGY_TYPE_KEYS,
  ENERGY_TYPE_FILTER_KEY,
  ENERGY_TYPE_FILTER_OPTIONS,
  ENERGY_TYPE_FILTER_VERSION_KEY,
  buildEnergyTypeFilterExpr,
  compactVisualOverrides,
  defaultEnergyTypeColors,
  mergeVisualStyles,
  readEnergyTypeActiveKeys,
  writeEnergyTypeActiveKeys,
} from "../figures/power-grid-config.ts";
import { buildEnergyTypeColorExpr } from "./gen-circle-paint.ts";
import { getEnergyTypeLabel } from "./i18n/map-labels-localize.ts";
import { SUPPORTED_LOCALES } from "./i18n/locales.ts";

const FUEL_COLORS = {
  combustion_lignite: "#92400e",
  combustion_coal: "#57534e",
  combustion_gas: "#b87333",
  combustion_oil: "#78350f",
  combustion_waste: "#ea580c",
  combustion_other: "#64748b",
} as const;
const FUEL_KEYS = Object.keys(FUEL_COLORS) as (keyof typeof FUEL_COLORS)[];
const COMBUSTION_KEYS = ["combustion", ...FUEL_KEYS] as const;

function colorExpression(colors = defaultEnergyTypeColors()) {
  const result = createPropertyExpression(buildEnergyTypeColorExpr(colors), v8.paint_circle["circle-color"]);
  if (result.result === "error") throw new Error(JSON.stringify(result.value));
  return result.value;
}

function matches(active: ReadonlySet<string>): (energyType?: string) => boolean {
  const expression = buildEnergyTypeFilterExpr(active);
  if (expression === null) return () => true;
  const compiled = featureFilter(expression).filter;
  return (energyType?: string) => compiled({ zoom: 12 }, { type: 1, properties: energyType === undefined ? {} : { energy_type: energyType } });
}

function memoryStorage(t: TestContext) {
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage: Storage = {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return storage;
}

test("six fuel categories have distinct map colors and keep generic combustion separate", () => {
  assert.equal(FUEL_KEYS.length, 6);
  assert.equal(new Set(Object.values(FUEL_COLORS)).size, 6);
  for (const key of FUEL_KEYS) {
    const option = ENERGY_TYPE_FILTER_OPTIONS.find((candidate) => candidate.key === key);
    assert.ok(option);
    assert.equal(option.color, FUEL_COLORS[key]);
    assert.deepEqual(option.values, [key]);
  }
  const generic = ENERGY_TYPE_FILTER_OPTIONS.find((option) => option.key === "combustion");
  assert.ok(generic);
  assert.equal(generic.color, "#78716c");
  assert.deepEqual(generic.values, ["combustion"]);
});

test("real MapLibre color expressions render each fuel independently and preserve legacy aliases and unknown fallback", () => {
  const colors = defaultEnergyTypeColors(), compiled = colorExpression(colors);
  for (const key of COMBUSTION_KEYS) {
    for (const value of [key, key.toUpperCase()]) {
      assert.deepEqual(compiled.evaluate({ zoom: 12 }, { type: 1, properties: { energy_type: value } }), Color.parse(colors[key]));
    }
  }
  for (const [value, expected] of [["wind", colors.wind], ["pv", colors.pv], ["solar", colors.pv], ["biomass", colors.biomass], ["hydro", colors.hydro], ["nuclear", colors.nuclear]]) {
    assert.deepEqual(compiled.evaluate({ zoom: 12 }, { type: 1, properties: { energy_type: value } }), Color.parse(expected));
  }
  for (const value of [undefined, "unknown", "combustion_future", 17]) {
    assert.deepEqual(compiled.evaluate({ zoom: 12 }, { type: 1, properties: value === undefined ? {} : { energy_type: value } }), Color.parse("#94a3b8"));
  }
});

test("compiled filters select generic combustion and each individual fuel independently", () => {
  for (const key of COMBUSTION_KEYS) {
    const selected = matches(new Set([key]));
    for (const candidate of COMBUSTION_KEYS) {
      assert.equal(selected(candidate), candidate === key, `${key}: ${candidate}`);
      assert.equal(selected(candidate.toUpperCase()), candidate === key);
    }
    assert.equal(selected("wind"), false);
    assert.equal(selected("unknown"), false);
  }
  const combined = matches(new Set(["combustion_gas", "combustion_waste"]));
  for (const key of COMBUSTION_KEYS) assert.equal(combined(key), key === "combustion_gas" || key === "combustion_waste");
});

test("all and empty type selections preserve the existing unknown behavior", () => {
  const all = new Set(ALL_ENERGY_TYPE_KEYS);
  assert.equal(buildEnergyTypeFilterExpr(all), null);
  for (const value of ["combustion", ...FUEL_KEYS, "wind", "unknown", undefined]) {
    assert.equal(matches(all)(value), true);
    assert.equal(matches(new Set())(value), false);
  }
  assert.equal(matches(new Set(["unrecognized_filter_key"]))("combustion_gas"), false);
  const pv = matches(new Set(["pv"]));
  assert.equal(pv("pv"), true);
  assert.equal(pv("solar"), true);
  assert.equal(pv("combustion_gas"), false);
});

test("individual fuel color overrides compile and compact without changing sibling or generic colors", () => {
  const defaults = defaultEnergyTypeColors();
  assert.deepEqual(compactVisualOverrides(mergeVisualStyles(undefined)), {});
  for (const key of FUEL_KEYS) {
    const styles = mergeVisualStyles({ energyTypes: { [key]: " #12ab34 " } });
    assert.equal(styles.energyTypes[key], "#12ab34");
    for (const other of COMBUSTION_KEYS) if (other !== key) assert.equal(styles.energyTypes[other], defaults[other]);
    const compiled = colorExpression(styles.energyTypes);
    assert.deepEqual(compiled.evaluate({ zoom: 12 }, { type: 1, properties: { energy_type: key } }), Color.parse("#12ab34"));
    const compact = compactVisualOverrides(styles);
    assert.deepEqual(compact, { energyTypes: { [key]: "#12ab34" } });
    assert.deepEqual(mergeVisualStyles(compact).energyTypes, styles.energyTypes);
  }
});

test("all ten map locales contain fuel labels and resolve them without key or default-language fallback", () => {
  assert.equal(SUPPORTED_LOCALES.length, 10);
  for (const locale of SUPPORTED_LOCALES) {
    const dictionary = JSON.parse(readFileSync(new URL(`./i18n/locales/${locale}/map.json`, import.meta.url), "utf8")) as Record<string, unknown>;
    for (const key of COMBUSTION_KEYS) {
      const option = ENERGY_TYPE_FILTER_OPTIONS.find((candidate) => candidate.key === key)!;
      assert.equal(Object.hasOwn(dictionary, option.labelKey), true, `${locale}: ${option.labelKey}`);
      const label = dictionary[option.labelKey];
      assert.equal(typeof label, "string");
      assert.ok((label as string).trim().length > 0);
      assert.equal(getEnergyTypeLabel(key, locale), label);
      assert.notEqual(label, key);
      assert.notEqual(label, option.labelKey);
      assert.notEqual(label, `map.${option.labelKey}`);
    }
  }
});

test("legacy combustion selections enable all six fuels while preserving other selected types", (t) => {
  const storage = memoryStorage(t);
  for (const version of [undefined, "1", "legacy"]) {
    storage.setItem(ENERGY_TYPE_FILTER_KEY, JSON.stringify(["wind", "combustion"]));
    if (version === undefined) storage.removeItem(ENERGY_TYPE_FILTER_VERSION_KEY);
    else storage.setItem(ENERGY_TYPE_FILTER_VERSION_KEY, version);
    assert.deepEqual(readEnergyTypeActiveKeys(), new Set(["wind", "combustion", ...FUEL_KEYS]));
  }
});

test("legacy all-types settings and absent settings include the new fuel categories", (t) => {
  const storage = memoryStorage(t);
  const legacyKeys = ALL_ENERGY_TYPE_KEYS.filter((key) => !key.startsWith("combustion_"));
  storage.setItem(ENERGY_TYPE_FILTER_KEY, JSON.stringify(legacyKeys));
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(ALL_ENERGY_TYPE_KEYS));
  storage.removeItem(ENERGY_TYPE_FILTER_KEY);
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(ALL_ENERGY_TYPE_KEYS));
});

test("an explicit empty selection stays empty during every migration version", (t) => {
  const storage = memoryStorage(t);
  storage.setItem(ENERGY_TYPE_FILTER_KEY, "[]");
  for (const version of [undefined, "1", "2"]) {
    if (version === undefined) storage.removeItem(ENERGY_TYPE_FILTER_VERSION_KEY);
    else storage.setItem(ENERGY_TYPE_FILTER_VERSION_KEY, version);
    assert.equal(readEnergyTypeActiveKeys().size, 0);
  }
});

test("legacy selections without combustion do not acquire unrelated fuel categories", (t) => {
  const storage = memoryStorage(t);
  storage.setItem(ENERGY_TYPE_FILTER_KEY, JSON.stringify(["wind", "pv"]));
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(["wind", "pv"]));
});

test("version 2 keeps an intentional generic-only selection and the writer records that version", (t) => {
  const storage = memoryStorage(t);
  storage.setItem(ENERGY_TYPE_FILTER_KEY, JSON.stringify(["combustion"]));
  storage.setItem(ENERGY_TYPE_FILTER_VERSION_KEY, "2");
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(["combustion"]));
  assert.equal(matches(readEnergyTypeActiveKeys())("combustion"), true);
  for (const key of FUEL_KEYS) assert.equal(matches(readEnergyTypeActiveKeys())(key), false);
  storage.removeItem(ENERGY_TYPE_FILTER_VERSION_KEY);
  writeEnergyTypeActiveKeys(new Set(["combustion", "unknown_filter_key"]));
  assert.equal(storage.getItem(ENERGY_TYPE_FILTER_VERSION_KEY), "2");
  assert.deepEqual(JSON.parse(storage.getItem(ENERGY_TYPE_FILTER_KEY)!), ["combustion"]);
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(["combustion"]));
  writeEnergyTypeActiveKeys(new Set(["combustion_gas"]));
  assert.deepEqual(readEnergyTypeActiveKeys(), new Set(["combustion_gas"]));
});
