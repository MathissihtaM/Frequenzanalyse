import assert from "node:assert/strict";
import { test } from "node:test";
import { featureFilter, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { FilterSpecification, LayerSpecification } from "maplibre-gl";
import { gridSourceFilter, gridSupplementFilter } from "./grid-data.ts";
import { withPowerLayerZoom } from "./power-map-layer-zoom.ts";
import { buildSubstationSymbolLayer } from "./power-map-infrastructure.ts";

test("station geometry and auxiliary outlines share zoom 12 without dropping source filters", () => {
  const shapes: { id: string; type: "circle" | "fill" | "line"; geometry: "Point" | "Polygon"; code: 1 | 3 }[] = [
    { id: "substations", type: "circle", geometry: "Point", code: 1 },
    { id: "substations-fill", type: "fill", geometry: "Polygon", code: 3 },
    { id: "substations-line", type: "line", geometry: "Polygon", code: 3 },
    { id: "substations-admission-ring", type: "circle", geometry: "Point", code: 1 },
    { id: "substations-related-outline", type: "line", geometry: "Polygon", code: 3 },
  ];
  const layers = shapes.map(({ id, type, geometry, code }) => {
    const filter = gridSourceFilter(gridSupplementFilter(["==", ["geometry-type"], geometry], true), ["osm", "liander"]);
    const before = { id, type, source: "power", "source-layer": "substations", minzoom: 0, filter,
      ...(type === "circle" ? { paint: { "circle-stroke-color": "#059669", "circle-stroke-width": 2.5 } } : {}) } as LayerSpecification;
    const after = withPowerLayerZoom(before);
    assert.equal(after.minzoom, 12, id);
    assert.equal(before.minzoom, 0, "the original shared layer definition must not be mutated");
    assert.ok("filter" in after && "filter" in before);
    assert.deepEqual(after.filter, before.filter);
    assert.deepEqual(after.paint, before.paint, "rings and custom appearance must be retained");
    const matches = featureFilter(after.filter as FilterSpecification).filter;
    assert.equal(matches({ zoom: 12 }, { type: code, properties: { admission_status: "enriched", source_ids: '["liander"]' } }), true);
    assert.equal(matches({ zoom: 12 }, { type: code, properties: { admission_status: "baseline", source_ids: '["liander"]' } }), false);
    assert.equal(matches({ zoom: 12 }, { type: code, properties: { admission_status: "enriched", source_ids: '["other"]' } }), false);
    return after;
  });
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } }, layers }), []);
});

test("existing transformer thresholds and stricter station zooms remain unchanged", () => {
  for (const minzoom of [0, 10, 12]) {
    const transformer: LayerSpecification = { id: "transformers", source: "power", "source-layer": "transformers", type: "circle", minzoom };
    assert.equal(withPowerLayerZoom(transformer), transformer);
    const substation: LayerSpecification = { id: "custom-station", source: "power", "source-layer": "substations", type: "circle", minzoom: 14 };
    assert.equal(withPowerLayerZoom(substation).minzoom, 14);
  }
  const legacy: LayerSpecification = { id: "world-substations", source: "power-world", "source-layer": "substations", type: "circle", minzoom: 10 };
  assert.equal(withPowerLayerZoom(legacy).minzoom, 12);
});

test("cabinet squares start at 12 while the mixed infrastructure layer keeps its earlier threshold", () => {
  const mixed: LayerSpecification = { id: "infrastructure_other", source: "power", "source-layer": "infrastructure_other", type: "circle", minzoom: 9 };
  assert.equal(withPowerLayerZoom(mixed), mixed);
  const filter: FilterSpecification = ["==", ["get", "entity_type"], "cabinet"];
  const cabinet = buildSubstationSymbolLayer({ id: "distribution-cabinets", source: "power", sourceLayer: "infrastructure_other", color: "#6366f1", radius: 2, filter, minzoom: 9 });
  assert.equal(cabinet.minzoom, 12);
  assert.equal(cabinet["source-layer"], "infrastructure_other");
  assert.equal(cabinet.paint?.["icon-halo-width"], 0);
  assert.equal(withPowerLayerZoom({ ...cabinet, minzoom: 0 }).minzoom, 12);
  const matches = featureFilter(cabinet.filter!).filter;
  assert.equal(matches({ zoom: 12 }, { type: 1, properties: { entity_type: "cabinet" } }), true);
  assert.equal(matches({ zoom: 12 }, { type: 1, properties: { entity_type: "switch" } }), false);
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } }, layers: [cabinet] }), []);
  for (const sourceLayer of ["cabinet", "cabinets"]) {
    assert.equal(withPowerLayerZoom({ id: sourceLayer, source: "power", "source-layer": sourceLayer, type: "circle", minzoom: 0 }).minzoom, 12);
  }
});
