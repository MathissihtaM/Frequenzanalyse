import assert from "node:assert/strict";
import { test } from "node:test";
import type { Map as MapLibreMap } from "maplibre-gl";
import { applyLocalizedBasemapLabels, localizedNameTextField } from "./basemap-german-labels";
import { SUPPORTED_LOCALES } from "./i18n/locales";

test("every supported locale prefers both OSM and OpenMapTiles language fields", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const expression = localizedNameTextField(locale);
    assert.deepEqual(expression.slice(0, 3), ["coalesce", ["get", `name:${locale}`], ["get", `name_${locale}`]]);
    assert.ok(JSON.stringify(expression).includes('"name"'));
  }
});

test("switching language updates existing place labels without changing infrastructure or house numbers", () => {
  const layers = [
    { id: "cities", type: "symbol", layout: { "text-field": "{name_en}" } },
    { id: "house-numbers", type: "symbol", layout: { "text-field": "{housenumber}" } },
    { id: "power-labels", type: "symbol", layout: { "text-field": ["get", "name"] } },
    { id: "roads", type: "line" },
  ];
  const updates: string[] = [];
  const map = {
    getStyle: () => ({ layers }),
    getLayer: (id: string) => layers.find((layer) => layer.id === id),
    setLayoutProperty: (id: string, property: string, value: unknown) => {
      updates.push(id);
      const layer = layers.find((entry) => entry.id === id)!;
      (layer.layout as Record<string, unknown>)[property] = value;
    },
  } as unknown as MapLibreMap;
  const skip = new Set(["power-labels"]);
  applyLocalizedBasemapLabels(map, "en", skip);
  assert.deepEqual(updates, ["cities"]);
  assert.deepEqual(layers[0].layout?.["text-field"], localizedNameTextField("en"));
  applyLocalizedBasemapLabels(map, "de", skip);
  assert.deepEqual(updates, ["cities", "cities"]);
  assert.deepEqual(layers[0].layout?.["text-field"], localizedNameTextField("de"));
});
