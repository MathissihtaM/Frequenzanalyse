import assert from "node:assert/strict";
import { test } from "node:test";
import { featureFilter, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { buildGenerationPowerFilter, buildRetiredMapEntityFilter, isRetiredMapEntity, mapReleaseId } from "./power-map-generation-visibility.ts";
import inactiveOverrides from "./map-inactive-overrides.json";
import { gridSourceFilter, gridSupplementFilter } from "./grid-data.ts";

test("actual MapLibre filters implement every inclusive power threshold and reject unknown power", () => {
  const predicate = buildGenerationPowerFilter();
  assert.deepEqual(validateStyleMin({ version: 8, sources: { power: { type: "vector", tiles: ["https://example.org/{z}/{x}/{y}.pbf"] } },
    layers: [{ id: "generation", type: "circle", source: "power", "source-layer": "gen_small", filter: predicate }] }), []);
  const matches = featureFilter(predicate).filter;
  for (const [zoom, minimum] of [[4, 100000], [5, 50000], [6, 10000], [7, 5000], [8, 1000], [9, 500], [10, 100]]) {
    for (const type of [1, 2, 3] as const) {
      assert.equal(matches({ zoom }, { type, properties: { power: minimum } }), true, `${zoom}/${type}: exact threshold`);
      assert.equal(matches({ zoom }, { type, properties: { power: minimum - 1 } }), false);
      assert.equal(matches({ zoom: zoom + 0.9 }, { type, properties: { power: minimum - 1 } }), false);
    }
  }
  assert.equal(matches({ zoom: 3.9 }, { type: 1, properties: { power: 2e6 } }), false);
  assert.equal(matches({ zoom: 11 }, { type: 1, properties: { power: 0.01 } }), true);
  for (const properties of [{}, { power: null }, { power: "unknown" }, { power: 0 }, { power: -50 }]) {
    assert.equal(matches({ zoom: 16 }, { type: 1, properties }), false);
  }
});

test("retirement overrides cannot leak to another release or erase source and geometry filters", () => {
  const cid = inactiveOverrides.excluded_canonical_ids[0];
  assert.ok(cid);
  const release = inactiveOverrides.release_id;
  assert.equal(mapReleaseId(`http://localhost/releases/${release}/power.pmtiles`), release);
  assert.equal(isRetiredMapEntity(cid, release), true);
  assert.equal(isRetiredMapEntity(cid, "a-new-release"), false);
  assert.equal(buildRetiredMapEntityFilter("a-new-release"), null);
  const lifecycle = buildRetiredMapEntityFilter(release);
  assert.ok(lifecycle);
  const base = ["all", ["==", ["geometry-type"], "Point"], buildGenerationPowerFilter(), lifecycle] as const;
  const predicate = gridSourceFilter(gridSupplementFilter(base as unknown as Parameters<typeof gridSourceFilter>[0], true), ["osm"]);
  const matches = featureFilter(predicate!).filter;
  const properties = { power: 100000, admission_status: "new_asset", source_ids: '["osm"]', canonical_id: "active-foreign-nuclear-unit", energy_type: "nuclear" };
  assert.equal(matches({ zoom: 4 }, { type: 1, properties }), true);
  assert.equal(matches({ zoom: 4 }, { type: 1, properties: { ...properties, canonical_id: cid } }), false);
  assert.equal(matches({ zoom: 4 }, { type: 1, properties: { ...properties, source_ids: '["other"]' } }), false);
  assert.equal(matches({ zoom: 4 }, { type: 3, properties }), false);
});

test("Firebase media object paths retain release-aware active-generation filtering", () => {
  const release = inactiveOverrides.release_id;
  const url = `https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/tiles%2Fpower-${release}.pmtiles?alt=media`;
  assert.equal(mapReleaseId(url), release);
  assert.equal(isRetiredMapEntity(inactiveOverrides.excluded_canonical_ids[0], mapReleaseId(url)), true);
  assert.equal(mapReleaseId(url + "&token=untrusted"), undefined);
});
