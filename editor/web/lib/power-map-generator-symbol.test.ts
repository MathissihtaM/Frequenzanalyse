import assert from "node:assert/strict";
import { test } from "node:test";
import { createPropertyExpression, featureFilter, validateStyleMin, v8, type StylePropertySpecification } from "@maplibre/maplibre-gl-style-spec";
import type { ExpressionSpecification } from "maplibre-gl";
import { buildGenCircleRadiusExpr, buildGeoJsonGenCircleRadiusExpr } from "./gen-circle-paint.ts";
import { buildGeneratorSymbolLayer, ensureGeneratorCircleImage, updateGeneratorSymbolPaint } from "./power-map-generator-symbol.ts";

function compile(value: unknown, specification: StylePropertySpecification) {
  const result = createPropertyExpression(value, specification);
  if (result.result === "error") throw new Error(JSON.stringify(result.value));
  return result.value;
}

test("all existing camera/data radius modes compile as icon-size and preserve the physical diameter", () => {
  for (const mode of ["per_layer", "linear_sqrt", "log_area"] as const) {
    const radii = [
      buildGenCircleRadiusExpr(mode, { id: "gen_large", minzoom: 4, perLayerLinear: { k: 0.026, rMin: 2.5, rMax: 11 } }),
      buildGeoJsonGenCircleRadiusExpr(mode),
    ];
    for (const radius of radii) {
      const layer = buildGeneratorSymbolLayer({ id: "gen_large", source: "power", sourceLayer: "gen_large", radius, color: "#1d4ed8" });
      const original = compile(radius, v8.paint_circle["circle-radius"]);
      const symbol = compile(layer.layout!["icon-size"], v8.layout_symbol["icon-size"]);
      assert.ok(symbol.kind === "composite" || symbol.kind === "camera");
      assert.equal((layer.layout!["icon-size"] as unknown[])[0], "interpolate");
      for (const zoom of [4, 6.5, 9, 11, 13, 16]) {
        for (const power of [100, 500, 1000, 50000, 1000000]) {
          const feature = { type: 1 as const, properties: { power } };
          const expectedDiameter = 2 * original.evaluate({ zoom }, feature);
          const actualDiameter = 32 * symbol.evaluate({ zoom }, feature);
          assert.ok(Math.abs(actualDiameter - expectedDiameter) < 1e-10, `${mode}: zoom ${zoom}, power ${power}`);
        }
      }
      assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } }, layers: [layer] }), []);
    }
  }
});

test("step, constant and feature-only radii remain legal MapLibre layout expressions", () => {
  const radii: (number | ExpressionSpecification)[] = [
    8, ["get", "power"], ["step", ["zoom"], 4, 6, 8, 9, 12],
  ];
  for (const radius of radii) {
    const layer = buildGeneratorSymbolLayer({ id: "plants", source: "power", sourceLayer: "plants", radius, color: ["literal", "#eab308"] });
    const expression = compile(layer.layout!["icon-size"], v8.layout_symbol["icon-size"]);
    const original = compile(radius, v8.paint_circle["circle-radius"]);
    for (const zoom of [4, 7, 10]) {
      const feature = { type: 1 as const, properties: { power: 5 } };
      assert.equal(expression.evaluate({ zoom }, feature) * 32, original.evaluate({ zoom }, feature) * 2);
    }
  }
});

test("polygon/line geometry filters survive one-symbol placement without fill or outline layers", () => {
  const filter: NonNullable<Parameters<typeof buildGeneratorSymbolLayer>[0]["filter"]> = ["!=", ["geometry-type"], "Point"];
  const layer = buildGeneratorSymbolLayer({ id: "plants", source: "power", sourceLayer: "plants", radius: 5, color: "#eab308", filter });
  assert.equal(layer.type, "symbol");
  assert.equal(layer.layout!["symbol-placement"], "point");
  assert.equal(layer.layout!["icon-allow-overlap"], true);
  assert.equal(layer.layout!["icon-ignore-placement"], true);
  assert.equal(layer.paint!["icon-halo-width"], 0);
  assert.equal(layer.filter, filter);
  const matches = featureFilter(layer.filter!).filter;
  assert.equal(matches({ zoom: 4 }, { type: 3, properties: {} }), true);
  assert.equal(matches({ zoom: 4 }, { type: 2, properties: {} }), true);
  assert.equal(matches({ zoom: 4 }, { type: 1, properties: {} }), false);
  const geojson = buildGeneratorSymbolLayer({ id: "geojson-gen-points", source: "geojson-gen-points", radius: 5, color: "#1d4ed8" });
  assert.equal(Object.hasOwn(geojson, "source-layer"), false);
});

test("shared image is recreated once per style and paint updates affect only symbols", () => {
  const images = new Set<string>();
  let additions = 0;
  const fakeImages = { hasImage: (id: string) => images.has(id), addImage: (id: string, image: { width: number; height: number; data: Uint8Array }, options: { sdf: boolean }) => {
    additions++; images.add(id);
    assert.equal(image.width, 64); assert.equal(image.height, 64);
    assert.equal(image.data.length, 64 * 64 * 4);
    assert.equal(options.sdf, true);
  } } as unknown as Parameters<typeof ensureGeneratorCircleImage>[0];
  ensureGeneratorCircleImage(fakeImages); ensureGeneratorCircleImage(fakeImages);
  assert.equal(additions, 1);
  images.clear(); ensureGeneratorCircleImage(fakeImages); assert.equal(additions, 2);
  const writes: unknown[][] = [];
  let type = "circle";
  const map = { getLayer: () => ({ type }), setLayoutProperty: (...args: unknown[]) => writes.push(args), setPaintProperty: (...args: unknown[]) => writes.push(args) } as unknown as Parameters<typeof updateGeneratorSymbolPaint>[0];
  updateGeneratorSymbolPaint(map, "plants", 8, "#123456"); assert.deepEqual(writes, []);
  type = "symbol";
  updateGeneratorSymbolPaint(map, "plants", 8, "#123456");
  assert.deepEqual(writes, [["plants", "icon-size", 0.5], ["plants", "icon-color", "#123456"]]);
});
