import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import type { FilterSpecification } from "maplibre-gl";
import {
  fetchGridEntity, fetchGridRelease, getGridDataBaseUrl, gridCanonicalId, gridEntityUrl,
  gridEntityOrigins, gridSourceFilter, gridSourceIds, gridSourceMatches, gridSupplementFilter,
  gridFeatureHasDetailDocument, gridTileSourceCredits, parseGridSourceSelection, safeGridSourceUrl, searchGridEntities,
} from "./grid-data.ts";
import { getPowerPmtilesUrl, getPowerWorldPmtilesUrl } from "./power-pmtiles-url.ts";
import { hasGridNetworkGeometryTransport } from "./grid-network-geometry.ts";

const originalFetch = globalThis.fetch;
const originalBase = process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL;
const originalFirestore = process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
beforeEach(() => { process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = "http://127.0.0.1:8765/"; delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID; });
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalBase === undefined) delete process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL;
  else process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = originalBase;
  if (originalFirestore === undefined) delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
  else process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = originalFirestore;
});

test("an optional full-network descriptor is registered only for the exact immutable release without eager geometry requests", async () => {
  const rid = "network-opt-in-release", base = `/map-data/releases/${rid}`;
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = base;
  const transport = { kind: "static-network-geometry", manifest: "network-geometry/manifest.json", bytes: 1000, sha256: "a".repeat(64) };
  const tile_transport = { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${rid}.pmtiles` };
  let requests = 0;
  globalThis.fetch = (async (url) => {
    requests++; assert.equal(url, base + "/manifest.json");
    return Response.json({ release_id: rid, tile_transport, network_geometry_transport: transport });
  }) as typeof fetch;
  assert.equal(hasGridNetworkGeometryTransport(rid), false);
  assert.equal((await fetchGridRelease()).release_id, rid);
  assert.equal(hasGridNetworkGeometryTransport(rid), true); assert.equal(requests, 1);
  globalThis.fetch = (async () => Response.json({ release_id: rid, tile_transport,
    network_geometry_transport: { ...transport, manifest: "../manifest.json" } })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /invalid_transport/);
  globalThis.fetch = (async () => Response.json({ release_id: "foreign-release", tile_transport,
    network_geometry_transport: transport })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /release_path_mismatch/);
  assert.equal(hasGridNetworkGeometryTransport("foreign-release"), false);
  const absent = "network-descriptor-absent";
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = `/map-data/releases/${absent}`;
  globalThis.fetch = (async () => Response.json({ release_id: absent, tile_transport: { ...tile_transport, object: `tiles/power-${absent}.pmtiles` } })) as typeof fetch;
  await fetchGridRelease(); assert.equal(hasGridNetworkGeometryTransport(absent), false);
});

test("only-additions filter preserves geometry, voltage and technology rules for every geometry type", () => {
  for (const [geometry, type] of [["Point", 1], ["LineString", 2], ["Polygon", 3]] as const) {
    const base: FilterSpecification = ["all", ["==", ["geometry-type"], geometry], [">=", ["get", "voltage"], 20000], ["==", ["get", "energy_type"], "pv"]];
    const filtered = gridSupplementFilter(base, true);
    assert.deepEqual(gridSupplementFilter(filtered, true), filtered);
    assert.deepEqual(gridSupplementFilter(filtered, false), base);
    const matches = featureFilter(filtered).filter;
    const properties = { voltage: 20000, energy_type: "pv" };
    for (const admission_status of ["new_asset", "enriched"]) {
      assert.equal(matches({ zoom: 12 }, { type, properties: { ...properties, admission_status } }), true);
      assert.equal(matches({ zoom: 12 }, { type, properties: { ...properties, admission_status, voltage: 400 } }), false);
      assert.equal(matches({ zoom: 12 }, { type, properties: { ...properties, admission_status, energy_type: "wind" } }), false);
    }
    for (const admission_status of ["baseline", "review", undefined]) assert.equal(matches({ zoom: 12 }, { type, properties: { ...properties, admission_status } }), false);
  }
  assert.equal(gridSupplementFilter(gridSupplementFilter(null, true), false), null);
  assert.equal(gridSupplementFilter(gridSupplementFilter(false, true), false), false);
});

test("data origins include named observations and separately attached enrichment donors", () => {
  assert.deepEqual(gridEntityOrigins({ observations: [
    { source_id: "osm-nl", source_record_id: "1", source_name: "OpenStreetMap" },
    { source_id: "liander", source_record_id: "42", source_name: "Liander" },
    { source_id: "liander", source_record_id: "43", source_name: "Liander" },
  ], admission: { status: "enriched", map_eligible: true, added_fields: { rated_kva: { source_id: "liander", value: 400 }, manufacturer: { source_id: "operator-extra", value: "X" } }, conflicts: [], reasons: [], display_properties: {} } }),
  [{ id: "osm-nl", label: "OpenStreetMap" }, { id: "liander", label: "Liander" }, { id: "operator-extra", label: "operator-extra" }]);
});

test("source filter compiles in MapLibre, ORs exact JSON IDs and retains every existing predicate", () => {
  for (const [geometry, type] of [["Point", 1], ["LineString", 2], ["Polygon", 3]] as const) {
    const base: FilterSpecification = ["all", ["==", ["geometry-type"], geometry], [">=", ["get", "voltage"], 20000]];
    const supplemented = gridSupplementFilter(base, true);
    const filtered = gridSourceFilter(supplemented, ["osm", "mastr"]);
    assert.deepEqual(gridSourceFilter(filtered, ["mastr", "osm", "osm"]), filtered);
    assert.deepEqual(gridSourceFilter(filtered, []), supplemented);
    assert.deepEqual(gridSupplementFilter(gridSourceFilter(filtered, []), false), base);
    const matches = featureFilter(filtered).filter;
    const props = { voltage: 20000, admission_status: "enriched", source_ids: '["prior-map","mastr"]' };
    assert.equal(matches({ zoom: 12 }, { type, properties: props }), true);
    assert.equal(matches({ zoom: 12 }, { type, properties: { ...props, source_ids: '["osm-region-nl","osm"]' } }), true);
    for (const source_ids of ['["osm-region-nl"]', '["not-mastr"]', '["prior-map"]', "", undefined]) {
      assert.equal(matches({ zoom: 12 }, { type, properties: { ...props, source_ids } }), false);
    }
    assert.equal(matches({ zoom: 12 }, { type, properties: { ...props, voltage: 400 } }), false);
    assert.equal(matches({ zoom: 12 }, { type, properties: { ...props, admission_status: "baseline" } }), false);
    assert.equal(matches({ zoom: 12 }, { type: type === 1 ? 2 : 1, properties: props }), false);
    const allAdmissions = featureFilter(gridSupplementFilter(filtered, false)).filter;
    assert.equal(allAdmissions({ zoom: 12 }, { type, properties: { ...props, admission_status: "baseline" } }), true);
    assert.equal(allAdmissions({ zoom: 12 }, { type, properties: { ...props, source_ids: '["wrong"]' } }), false);
    const replaced = featureFilter(gridSourceFilter(filtered, ["liander"])).filter;
    assert.equal(replaced({ zoom: 12 }, { type, properties: props }), false);
    assert.equal(replaced({ zoom: 12 }, { type, properties: { ...props, source_ids: '["liander"]' } }), true);
  }
  assert.equal(gridSourceFilter(gridSourceFilter(null, ["osm"]), []), null);
  assert.equal(gridSourceFilter(gridSourceFilter(false, ["osm"]), []), false);
});

test("source query IDs are safe, deterministic and never inferred from labels", () => {
  assert.deepEqual(parseGridSourceSelection("mastr,osm,osm,liander--bbox-abc"), ["liander--bbox-abc", "mastr", "osm"]);
  assert.deepEqual(parseGridSourceSelection(null), []);
  assert.deepEqual(gridSourceIds(['osm', 'Open Street Map', '"osm"', 'x\\"osm', {}, null, '<script>']), ['osm']);
  assert.equal(gridSourceMatches(['osm-region-nl'], ['osm']), false);
  assert.equal(gridSourceMatches(['osm-region-nl', 'osm'], ['mastr', 'osm']), true);
  assert.equal(gridSourceMatches([], []), true);
});

test("unified mode overrides legacy tile URLs and disables the Europe-excluding world overlay", () => {
  assert.equal(getPowerPmtilesUrl(), "http://127.0.0.1:8765/tiles/power.pmtiles");
  assert.equal(getPowerWorldPmtilesUrl(), null);
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = "";
  assert.equal(getGridDataBaseUrl(), null);
  assert.notEqual(getPowerPmtilesUrl(), "http://127.0.0.1:8765/tiles/power.pmtiles");
  assert.notEqual(getPowerWorldPmtilesUrl(), null);
});

test("canonical IDs remain intact, namespaced tile IDs are distinguishable from MaStR IDs", () => {
  assert.equal(gridCanonicalId({ id: "grid:rw:trafo/1" }), "rw:trafo/1");
  assert.equal(gridCanonicalId({ canonical_id: "ch:ä #1", id: "grid:old" }), "ch:ä #1");
  assert.equal(gridCanonicalId({ id: "SEE123" }), null);
  assert.equal(gridCanonicalId({ id: "ppm:123" }), null);
  assert.equal(gridCanonicalId({ id: "grid:" }), null);
  assert.equal(gridEntityUrl("ch:ä/../#1"), "http://127.0.0.1:8765/entities/ch%3A%C3%A4%2F..%2F%231.json");
});

test("source URLs reject executable protocols and embedded credentials", () => {
  assert.equal(safeGridSourceUrl("javascript:alert(1)"), null);
  assert.equal(safeGridSourceUrl("data:text/html,unsafe"), null);
  assert.equal(safeGridSourceUrl("https://secret@example.org/"), null);
  assert.equal(safeGridSourceUrl("https://regulator.example/data"), "https://regulator.example/data");
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = "https://user:password@example.org";
  assert.throws(getGridDataBaseUrl);
});

test("entity lookup omits credentials, preserves all source records and forwards cancellation", async () => {
  const controller = new AbortController();
  const observations = [
    { source_id: "official", source_record_id: "42", license: "unknown", raw: { voltage: 400 }, properties: { voltage_unit: "unverified" } },
    { source_id: "osm", source_record_id: "node/5", license: "ODbL", raw: { voltage: "400" } },
  ];
  globalThis.fetch = (async (url, init) => {
    assert.equal(url, "http://127.0.0.1:8765/entities/asset%3A42.json");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.signal, controller.signal);
    return Response.json({ canonical_id: "asset:42", name: "Trafo", entity_type: "transformer", geometry: null, properties: {}, observations, quality_flags: ["voltage_unit_unverified"], matches: [] });
  }) as typeof fetch;
  const entity = await fetchGridEntity("asset:42", controller.signal);
  assert.deepEqual(entity.observations, observations);
  assert.deepEqual(entity.quality_flags, ["voltage_unit_unverified"]);
  assert.deepEqual(entity.related_entities, []);
  assert.equal(entity.admission, null);
});

test("admission preserves added-field provenance and baseline display values", async () => {
  const details = { map_eligible: true, added_fields: { capacity_kw: { value: 5, source_id: "official", source_record_id: "001" } },
    conflicts: [{ field: "voltage_v", baseline: 20000, incoming: 11000 }], reasons: ["baseline_match"], display_properties: { voltage_v: 20000, capacity_kw: 5 } };
  for (const admission of [{ status: "enriched", ...details }, { status: "enriched", details }]) {
    globalThis.fetch = (async () => Response.json({ canonical_id: "asset:42", properties: { voltage_v: 11000 }, observations: [], admission })) as typeof fetch;
    const entity = await fetchGridEntity("asset:42");
    assert.deepEqual(entity.admission, { status: "enriched", ...details });
  }
});

test("field selections preserve every source value, original units and each source geometry", async () => {
  const display_provenance = {
    capacity_kw: { value: 4200, source_id: "mastr", source_record_id: "SEE42", selection_reason: "authoritative_register", conflict: true,
      context: { capacity_basis: "net" }, alternatives: [
        { value: 4000, source_id: "osm", source_record_id: "way/5", role: "baseline", selected: false, raw_field: "plant:output:electricity", raw_value: "4 MW" },
        { value: 4200, source_id: "mastr", source_record_id: "SEE42", role: "register", selected: true, context: { capacity_basis: "net" } },
      ] },
    net_capacity_kw: { selection_reason: "unresolved_equal_authority", conflict: false, context_difference: true, alternatives: [
      { value: 4200, source_id: "registry-a", source_record_id: "a", selected: false, context: { year: 2025 } },
      { value: 4300, source_id: "registry-b", source_record_id: "b", selected: false, context: { year: 2026 } },
    ] },
  };
  const observations = [
    { source_id: "osm", source_record_id: "way/5", properties: { capacity_kw: 4000 }, geometry: { type: "Point", coordinates: [6.1234, 50.4321] } },
    { source_id: "mastr", source_record_id: "SEE42", properties: { capacity_kw: 4200 }, geometry: { type: "Point", coordinates: [6.12, 50.43] } },
    { source_id: "registry-a", source_record_id: "a", properties: { capacity_kw: 4200 }, geometry: null },
    { source_id: "registry-b", source_record_id: "b", properties: { capacity_kw: 4300 } },
  ];
  for (const nested of [false, true]) {
    const details = { map_eligible: true, display_provenance, policy_version: "field-precedence-v1" };
    globalThis.fetch = (async () => Response.json({ canonical_id: "asset:42", properties: { capacity_kw: 4200 }, observations,
      admission: nested ? { status: "enriched", details } : { status: "enriched", ...details } })) as typeof fetch;
    const entity = await fetchGridEntity("asset:42");
    assert.deepEqual(entity.admission?.display_provenance, display_provenance);
    assert.equal(entity.admission?.policy_version, "field-precedence-v1");
    assert.equal(Object.hasOwn(entity.admission!.display_provenance!.net_capacity_kw, "value"), false);
    assert.equal(Object.hasOwn(entity.admission!.display_provenance!.net_capacity_kw, "source_id"), false);
    assert.deepEqual(entity.observations, observations);
    assert.equal(Object.hasOwn(entity.observations[3], "geometry"), false);
  }
});

test("malformed field provenance cannot invent selected sources or alternative values", async () => {
  globalThis.fetch = (async () => Response.json({ canonical_id: "asset:42", properties: {}, observations: [], admission: {
    status: "enriched", display_provenance: {
      invalid: { value: 1 },
      voltage_v: { source_id: null, source_record_id: null, conflict: "true", context_difference: "true", alternatives: [
        null, { source_id: "missing-value", source_record_id: "1" }, { value: 400, source_id: "missing-record" },
        { value: 0, source_id: "zero", source_record_id: "2", selected: "true" },
      ] },
    },
  } })) as typeof fetch;
  const entity = await fetchGridEntity("asset:42");
  assert.deepEqual(entity.admission?.display_provenance, {
    voltage_v: { selection_reason: "", conflict: false, alternatives: [{ value: 0, source_id: "zero", source_record_id: "2", selected: false }] },
  });
});

test("shared identifiers expose separate records through pinned local URLs without inheriting parameters", async () => {
  const related = { canonical_id: "model:line/42", name: "Model segment", entity_type: "line", shared_identifiers: [{ namespace: "eic", value: "11T-SHARED-LINE" }] };
  globalThis.fetch = (async () => Response.json({ canonical_id: "asset:42", properties: { voltage_v: 400000 }, observations: [], related_entities: [
    { ...related, properties: { reactance: 12 }, url: "https://untrusted.example/" },
    { canonical_id: "asset:42", shared_identifiers: related.shared_identifiers },
    { canonical_id: "invalid", shared_identifiers: [{ namespace: "eic", value: null }] },
    null,
  ] })) as typeof fetch;
  const entity = await fetchGridEntity("asset:42", undefined, "selected-release");
  assert.deepEqual(entity.related_entities, [related]);
  assert.deepEqual(entity.properties, { voltage_v: 400000 });
  assert.equal(gridEntityUrl(entity.related_entities[0].canonical_id, "selected-release"), "http://127.0.0.1:8765/entities/model%3Aline%2F42.json?release=selected-release");
});

test("entity identity mismatch and HTTP failures cannot appear as valid provenance", async () => {
  globalThis.fetch = (async () => Response.json({ canonical_id: "different", properties: {}, observations: [] })) as typeof fetch;
  await assert.rejects(fetchGridEntity("asset:42"), /invalid_response/);
  globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
  await assert.rejects(fetchGridEntity("asset:42"), /http_404/);
});

test("only immutable release-qualified entity details use the browser cache", async () => {
  const calls: { url: string; cache: RequestCache | undefined }[] = [];
  globalThis.fetch = (async (url, options) => {
    calls.push({ url: String(url), cache: options?.cache });
    assert.equal(options?.credentials, "omit");
    return Response.json({ canonical_id: "asset:42", properties: {}, observations: [] });
  }) as typeof fetch;
  await fetchGridEntity("asset:42");
  await fetchGridEntity("asset:42", undefined, "release-one");
  await fetchGridEntity("asset:42", undefined, "release-two");
  await fetchGridEntity("asset:42", undefined, "../invalid");
  assert.deepEqual(calls.map(({ cache }) => cache), ["no-store", "force-cache", "force-cache", "no-store"]);
  assert.notEqual(calls[1].url, calls[2].url);
});

test("native block groups retain exact member identities and source badges without inventing observations", async () => {
  const id = `rg_${"a".repeat(64)}`;
  const render_group = { member_count: 2, offset: 0, limit: 100, has_more: false, members: [
    { canonical_id: "g_block1", name: "Block G", power_kw: 663000, energy_type: "combustion_coal", source_ids: ["osm"] },
    { canonical_id: "g_block2", name: "Block H", power_kw: 656000, energy_type: "combustion_coal", source_ids: ["official", "osm"] },
  ], sources: [{ source_id: "official", source_name: "Register", license: "Open" }, { source_id: "osm", source_name: "OpenStreetMap" }] };
  globalThis.fetch = (async () => Response.json({ canonical_id: id, entity_type: "aggregate", properties: { power: 1319000 }, observations: [], render_group })) as typeof fetch;
  const group = await fetchGridEntity(id);
  assert.deepEqual(group.render_group, render_group);
  assert.deepEqual(group.observations, []);
  assert.deepEqual(group.related_entities, []);
  assert.deepEqual(gridEntityOrigins(group), [{ id: "official", label: "Register" }, { id: "osm", label: "OpenStreetMap" }]);
});

test("parent-site provenance stays separate from the register unit's observations and selected capacity", async () => {
  const parent = { canonical_id: "osm_site", name: "Solarpark", power_kw: 650000, energy_type: "pv",
    relationship: "site_contains_generation_units", source_coverage_scope: "parent_site_only",
    capacity_evidence: { basis_match: "gross_sum_equal", member_selected_capacity_kw: 447160 },
    sources: [{ source_id: "osm-region-europe", source_name: "OpenStreetMap" }] };
  const observations = [{ source_id: "de-mastr", source_record_id: "SEE1", source_name: "MaStR" }];
  globalThis.fetch = (async () => Response.json({ canonical_id: "unit", properties: { capacity_kw: 21740 }, observations, site_parents: [parent] })) as typeof fetch;
  const unit = await fetchGridEntity("unit");
  assert.deepEqual(unit.site_parents, [parent]);
  assert.deepEqual(unit.observations, observations);
  assert.deepEqual(gridEntityOrigins(unit), [{ id: "de-mastr", label: "MaStR" }]);
  assert.equal(unit.properties.capacity_kw, 21740);
  assert.equal(gridEntityUrl(unit.site_parents![0].canonical_id, "pinned"), "http://127.0.0.1:8765/entities/osm_site.json?release=pinned");
  for (const changed of [{ ...parent, canonical_id: "unit" }, { ...parent, source_coverage_scope: "same_unit" }]) {
    globalThis.fetch = (async () => Response.json({ canonical_id: "unit", properties: {}, observations: [], site_parents: [changed] })) as typeof fetch;
    await assert.rejects(fetchGridEntity("unit"), /invalid_site_parents/);
  }
});

test("member pagination stays pinned to the release and cannot request unbounded lists", async () => {
  const id = `rg_${"b".repeat(64)}`;
  globalThis.fetch = (async (url) => {
    assert.equal(String(url), `http://127.0.0.1:8765/entities/${id}.json?release=pinned&members_offset=100&members_limit=100`);
    return Response.json({ canonical_id: id, properties: {}, observations: [], render_group: {
      member_count: 101, offset: 100, limit: 100, has_more: false,
      members: [{ canonical_id: "last_block", name: "Last", power_kw: 1000, energy_type: "nuclear", source_ids: ["official"] }], sources: [],
    } });
  }) as typeof fetch;
  const group = await fetchGridEntity(id, undefined, "pinned", { offset: 100, limit: 100 });
  assert.equal(group.render_group?.members[0].canonical_id, "last_block");
  for (const page of [{ offset: -1, limit: 100 }, { offset: 0, limit: 201 }, { offset: 0.5, limit: 10 }]) {
    await assert.rejects(fetchGridEntity(id, undefined, "pinned", page), /invalid_members_page/);
  }
});

test("malformed group membership fails instead of hiding missing blocks or enabling recursive groups", async () => {
  const id = `rg_${"c".repeat(64)}`;
  const member = { canonical_id: "unit", name: "Unit", power_kw: 100, energy_type: "hydro", source_ids: [] };
  for (const render_group of [
    { member_count: 2, offset: 0, limit: 100, has_more: false, members: [member], sources: [] },
    { member_count: 2, offset: 0, limit: 100, has_more: false, members: [member, member], sources: [] },
    { member_count: 2, offset: 0, limit: 100, has_more: false, members: [member, { ...member, canonical_id: id }], sources: [] },
    { member_count: 2, offset: 0, limit: 100, has_more: true, members: [member, { ...member, canonical_id: "other" }], sources: [] },
  ]) {
    globalThis.fetch = (async () => Response.json({ canonical_id: id, properties: {}, observations: [], render_group })) as typeof fetch;
    await assert.rejects(fetchGridEntity(id), /invalid_render_group/);
  }
});

test("local search accepts geometry or coordinates and excludes invalid geography", async () => {
  globalThis.fetch = (async (url) => {
    const parsed = new URL(String(url));
    assert.equal(parsed.searchParams.get("q"), "A & B");
    assert.equal(parsed.searchParams.get("limit"), "20");
    return Response.json({ results: [
      { canonical_id: "rw:1", name: "RUHWA", entity_type: "transformer", geometry: { type: "Point", coordinates: [29.03, -2.73] }, properties: { capacity_kva: 100 } },
      { canonical_id: "ch:2", name: "Station", lon: 8.3, lat: 47.1 },
      { canonical_id: "missing", geometry: null },
      { canonical_id: "invalid", lon: 500, lat: 42 },
    ] });
  }) as typeof fetch;
  const hits = await searchGridEntities(" A & B ");
  assert.deepEqual(hits.map((hit) => hit.canonical_id), ["rw:1", "ch:2"]);
  assert.equal(hits[0].properties.capacity_kva, 100);
});

test("source-filtered search sends repeated IDs and excludes stale/unmatched backend hits", async () => {
  globalThis.fetch = (async (input) => {
    const url = new URL(String(input));
    assert.deepEqual(url.searchParams.getAll("source"), ['mastr', 'osm']);
    assert.equal(url.searchParams.get('release'), 'pinned');
    return Response.json({ results: [
      { canonical_id: 'osm-hit', lon: 6, lat: 50, source_ids: ['osm', 'official'] },
      { canonical_id: 'mastr-hit', lon: 7, lat: 50, source_ids: ['mastr'] },
      { canonical_id: 'prefix-only', lon: 6, lat: 50, source_ids: ['osm-other'] },
      { canonical_id: 'old-backend', lon: 6, lat: 50 },
    ] });
  }) as typeof fetch;
  const hits = await searchGridEntities('station', undefined, 'pinned', ['osm', 'mastr', 'osm']);
  assert.deepEqual(hits.map((hit) => hit.canonical_id), ['osm-hit', 'mastr-hit']);
  assert.deepEqual(hits[0].source_ids, ['official', 'osm']);
});

test("release source choices preserve zero counts and reject invalid IDs/counts", async () => {
  globalThis.fetch = (async () => Response.json({ release_id: 'one', source_filters: [
    { id: 'osm', name: 'OpenStreetMap', feature_count: 3 },
    { id: 'mastr', name: 'MaStR', feature_count: 0 },
    { id: 'bad count', name: 'Invalid ID', feature_count: 2 },
    { id: 'negative', name: 'Invalid count', feature_count: -1 },
    { id: 'fraction', name: 'Fractional count', feature_count: 1.2 },
    { id: 'osm', name: 'OpenStreetMap', feature_count: 3 }, null,
  ] })) as typeof fetch;
  const release = await fetchGridRelease();
  assert.deepEqual(release.source_filters, [
    { id: 'osm', name: 'OpenStreetMap', feature_count: 3 },
    { id: 'mastr', name: 'MaStR', feature_count: 0 },
  ]);
});

test("release manifest resolves an immutable same-origin archive and its coverage", async () => {
  globalThis.fetch = (async (url) => {
    assert.equal(url, "http://127.0.0.1:8765/manifest.json");
    return Response.json({ release_id: "20260922-release1", tile_url: "/releases/20260922-release1/power.pmtiles", sources: [{ id: "fixture", partial: true }],
      admission: { entities: 12, map_eligible_entities: 4, by_status: { new_asset: 2, enriched: 2, baseline: 1 } },
      counts: { withheld_entities: 8, map_by_admission_status: { new_asset: 2, enriched: 1, baseline: 1 } } });
  }) as typeof fetch;
  const release = await fetchGridRelease();
  assert.equal(release.tile_url, "http://127.0.0.1:8765/releases/20260922-release1/power.pmtiles");
  assert.equal(release.source_count, 1);
  assert.equal(release.partial, true);
  assert.deepEqual(release.admission, { new_assets: 2, enriched_entities: 1, withheld_entities: 8 });
  assert.equal(gridEntityUrl("asset:42", release.release_id), "http://127.0.0.1:8765/entities/asset%3A42.json?release=20260922-release1");
});

test("mutable aliases and foreign archives cannot replace a pinned release", async () => {
  for (const tile_url of ["/tiles/power.pmtiles", "https://example.org/releases/one/power.pmtiles", "/releases/two/power.pmtiles",
    "/releases/one/power.pmtiles?", "/releases/one/power.pmtiles#"]) {
    globalThis.fetch = (async () => Response.json({ release_id: "one", tile_url })) as typeof fetch;
    await assert.rejects(fetchGridRelease(), /mutable_or_foreign/);
  }
});

test("only a complete supported native render contract is retained for the verified release", async () => {
  const nativeProfile = { version: 1, electrical: "native", point_symbols: "native", visibility: "native",
    areas: false, generation_unknown_power: false, substations_minzoom: 12, distribution_minzoom: 10 };
  globalThis.fetch = (async () => Response.json({ release_id: "native-v1", map_render_profile: nativeProfile })) as typeof fetch;
  const native = await fetchGridRelease();
  assert.equal(native.tile_url, "http://127.0.0.1:8765/releases/native-v1/power.pmtiles");
  assert.deepEqual(native.map_render_profile, nativeProfile);

  for (const profile of [undefined, null, { ...nativeProfile, version: 2 }, { ...nativeProfile, point_symbols: false },
    { ...nativeProfile, generation_unknown_power: true }, { ...nativeProfile, distribution_minzoom: 8 }]) {
    globalThis.fetch = (async () => Response.json({ release_id: "legacy", map_render_profile: profile })) as typeof fetch;
    assert.equal(Object.hasOwn(await fetchGridRelease(), "map_render_profile"), false);
  }
  globalThis.fetch = (async () => Response.json({ release_id: "native-v1", map_render_profile: nativeProfile,
    tile_url: "https://foreign.example/releases/native-v1/power.pmtiles" })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /mutable_or_foreign/);
});

test("detail and search requests stay on the selected release", async () => {
  const requests: URL[] = [];
  globalThis.fetch = (async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    return Response.json(url.pathname === "/search" ? [] : { canonical_id: "asset:42", properties: {}, observations: [] });
  }) as typeof fetch;
  await fetchGridEntity("asset:42", undefined, "previous-release");
  await searchGridEntities("asset", undefined, "previous-release");
  assert.equal(requests.length, 2);
  assert.ok(requests.every((url) => url.searchParams.get("release") === "previous-release"));
});

test("tile-only network details retain every exact source credit and opt in only rich documents", () => {
  const registry = [{ id: "osm", name: "OpenStreetMap", license: "ODbL", evidence_urls: ["https://osm.org"] },
    { id: "operator", name: "Network operator", attribution: "Operator", evidence_urls: [] }];
  assert.deepEqual(gridTileSourceCredits({ source_ids: '["operator","osm","unknown","operator"]' }, registry), [registry[1], registry[0], { id: "unknown", name: "unknown", evidence_urls: [] }]);
  for (const entity_type of ["line", "cable", "substation", "transformer", "cabinet"]) {
    assert.equal(gridFeatureHasDetailDocument({ entity_type }), false);
    assert.equal(gridFeatureHasDetailDocument({ entity_type, detail_document: true }), true);
  }
  for (const entity_type of ["generator", "plant", "storage"]) assert.equal(gridFeatureHasDetailDocument({ entity_type }), true);
  for (const legacy_entity_type of ["generator", "plant", "storage"]) {
    assert.equal(gridFeatureHasDetailDocument({ entity_type: "aggregate", legacy_entity_type }), true);
  }
  assert.equal(gridFeatureHasDetailDocument({ entity_type: "aggregate", legacy_entity_type: "substation" }), false);
  assert.equal(gridFeatureHasDetailDocument({ canonical_id: `rg_${"a".repeat(64)}` }), true);
  const actualProviders = [{ id: "osm-region-europe", name: "OSM Europe", evidence_urls: [] },
    { id: "de-mastr-full-public-export", name: "MaStR", evidence_urls: [] }];
  assert.deepEqual(gridTileSourceCredits({ source_ids: '["osm","osm-region-europe","mastr","de-mastr-full-public-export"]' }, actualProviders),
    [actualProviders[1], actualProviders[0]]);
  assert.deepEqual(gridTileSourceCredits({ source_ids: '["osm"]' }, []), [{ id: "osm", name: "osm", evidence_urls: [] }]);
});

test("the existing manifest supplies all source names, licenses and links without a second lookup", async () => {
  let requests = 0;
  const source = { id: "osm", name: "OpenStreetMap", license: { name: "ODbL" }, attribution: "Contributors", evidence_urls: ["https://osm.org"], observed_at: "2026-10-19" };
  globalThis.fetch = (async () => { requests++; return Response.json({ release_id: "release-1", sources: [source] }); }) as typeof fetch;
  assert.deepEqual((await fetchGridRelease()).source_registry, [source]);
  assert.equal(requests, 1);
});

test("Firestore details remain release-pinned, page complete groups locally and never fall back to SQL", async () => {
  process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = "entsomonitor";
  const id = `rg_${"a".repeat(64)}`;
  const members = Array.from({ length: 205 }, (_, i) => ({ canonical_id: `g_${i}`, name: `Unit ${i}`, power_kw: 1000, energy_type: "hydro", source_ids: ["official"] }));
  const payload = { canonical_id: id, properties: { power: 205000 }, observations: [], render_group: { member_count: 205, offset: 0, limit: 205, has_more: false, members, sources: [] } };
  const json = JSON.stringify(payload);
  let calls = 0;
  globalThis.fetch = (async (input) => {
    calls++;
    assert.ok(String(input).startsWith("https://firestore.googleapis.com/v1/"));
    assert.ok(String(input).endsWith(`/map_detail_releases/pinned/grid_map_entities/${id}`));
    return Response.json({ fields: { schema_version: { integerValue: "1" }, canonical_id: { stringValue: id }, release_id: { stringValue: "pinned" },
      encoding: { stringValue: "json" }, payload_bytes: { integerValue: String(Buffer.byteLength(json)) }, payload_sha256: { stringValue: createHash("sha256").update(json).digest("hex") }, content_json: { stringValue: json } } });
  }) as typeof fetch;
  const first = await fetchGridEntity(id, undefined, "pinned");
  assert.equal(first.render_group?.members.length, 100);
  assert.equal(first.render_group?.has_more, true);
  const last = await fetchGridEntity(id, undefined, "pinned", { offset: 200, limit: 100 });
  assert.equal(last.render_group?.members.length, 5);
  assert.equal(last.render_group?.members[0].canonical_id, "g_200");
  assert.equal(last.render_group?.has_more, false);
  assert.equal(calls, 2);
  globalThis.fetch = (async () => { calls++; return new Response("", { status: 404 }); }) as typeof fetch;
  await assert.rejects(fetchGridEntity(id, undefined, "pinned"), /grid_firestore_http_404/);
  assert.equal(calls, 3);
  await assert.rejects(fetchGridEntity(id), /pinned_release/);
  assert.equal(calls, 3);
});

test("large group overview pages never pretend missing members are absent", async () => {
  process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = "entsomonitor";
  const id = `rg_${"b".repeat(64)}`;
  const members = Array.from({ length: 205 }, (_, i) => ({ canonical_id: `g_${i}`, name: `Unit ${i}`, power_kw: 1000, energy_type: "hydro", source_ids: ["official"] }));
  const full = { canonical_id: id, properties: {}, observations: [], render_group: { member_count: 205, members, sources: [] } };
  const summary = { ...full, render_group: { ...full.render_group, members: members.slice(0, 200), offset: 0, limit: 200, has_more: true } };
  const json = JSON.stringify(full), digest = createHash("sha256").update(json).digest("hex");
  const wrap = (values: Record<string, unknown>) => ({ fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === "number" ? { integerValue: String(value) } : { stringValue: value }])) });
  let partReads = 0;
  globalThis.fetch = (async (input) => {
    const shared = { schema_version: 1, release_id: "pinned", canonical_id: id };
    if (String(input).includes("/grid_map_parts/")) {
      partReads++;
      return Response.json(wrap({ ...shared, index: 0, part_count: 1, sha256: digest, content_json: json }));
    }
    return Response.json(wrap({ ...shared, encoding: "json_parts", payload_bytes: Buffer.byteLength(json), payload_sha256: digest, summary_json: JSON.stringify(summary), part_count: 1 }));
  }) as typeof fetch;
  const first = await fetchGridEntity(id, undefined, "pinned");
  assert.equal(first.render_group?.member_count, 205);
  assert.equal(first.render_group?.members.length, 100);
  assert.equal(first.detail_content?.complete, false);
  assert.equal(partReads, 0);
  const last = await fetchGridEntity(id, undefined, "pinned", { offset: 200, limit: 100 });
  assert.equal(last.render_group?.members.length, 5);
  assert.equal(last.render_group?.members[4].canonical_id, "g_204");
  assert.equal(last.detail_content?.complete, true);
  assert.equal(partReads, 1);
});

test("all proven site parents and their source licenses survive detail parsing", async () => {
  const parents = Array.from({ length: 70 }, (_, index) => ({ canonical_id: `g_parent${index}`, name: `Site ${index}`, power_kw: 1000,
    energy_type: "hydro", relationship: "site_contains_generation_units", source_coverage_scope: "parent_site_only", capacity_evidence: {},
    sources: [{ source_id: "official", source_name: "Register", license: { name: "Open" }, attribution: "Provider", evidence_urls: ["https://provider.example/source"] }] }));
  globalThis.fetch = (async () => Response.json({ canonical_id: "g_unit", properties: {}, observations: [], site_parents: parents })) as typeof fetch;
  assert.deepEqual((await fetchGridEntity("g_unit")).site_parents, parents);
});

test("static production or localhost-preview manifests opt into only the exact public Firebase archive", async () => {
  const release = "append-map-append-197-20261015";
  const tile_url = `https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/tiles%2Fpower-${release}.pmtiles?alt=media`;
  const tile_transport = { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${release}.pmtiles` };
  for (const base of [`/map-data/releases/${release}`, `https://powermonitor.net/map-data/releases/${release}`, `http://127.0.0.1:3010/map-data/releases/${release}`]) {
    process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = base;
    globalThis.fetch = (async (url) => { assert.equal(url, `${base}/manifest.json`); return Response.json({ release_id: release, tile_transport }); }) as typeof fetch;
    assert.equal((await fetchGridRelease()).tile_url, tile_url);
    globalThis.fetch = (async () => Response.json({ release_id: release, tile_url, tile_transport })) as typeof fetch;
    assert.equal((await fetchGridRelease()).tile_url, tile_url);
  }
  for (const bad of [tile_url + "&token=secret", tile_url.replace(release, "another-release"), tile_url.replace("entsomonitor.firebasestorage.app", "foreign.appspot.com")]) {
    globalThis.fetch = (async () => Response.json({ release_id: release, tile_url: bad, tile_transport })) as typeof fetch;
    await assert.rejects(fetchGridRelease(), /mutable_or_foreign/);
  }
  globalThis.fetch = (async () => Response.json({ release_id: release, tile_url })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /mutable_or_foreign/);
});

test("relative static asset bases and their pinned release cannot redirect to another release", async () => {
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = "/map-data/releases/pinned/";
  assert.equal(getGridDataBaseUrl(), "/map-data/releases/pinned");
  globalThis.fetch = (async () => Response.json({ release_id: "other" })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /release_path_mismatch/);
  for (const invalid of ["//foreign.example/map-data/releases/pinned", "/map-data/releases/pinned/../other", "/map-data/releases/pinned?token=x", "/other/path"]) {
    process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = invalid;
    assert.throws(getGridDataBaseUrl);
  }
});

test("an explicit static search descriptor routes pinned asset search without a SQL API or Firestore lists", async () => {
  const release = "static-search-integration", base = `/map-data/releases/${release}`, files = new Map<string, string>(), requests: string[] = [];
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = base;
  const write = (file: string, value: unknown, count = 1) => {
    const raw = JSON.stringify(value) + "\n"; files.set(file, raw);
    return { file, bytes: Buffer.byteLength(raw), sha256: createHash("sha256").update(raw).digest("hex"), count };
  };
  const bucket = createHash("sha256").update("wi").digest("hex").slice(0, 2);
  const terms = write(`search-${release}-terms-${bucket}.json`, { version: 1, release_id: release, terms: { wind: [0] }, names: { windpark: [0] } });
  Object.assign(terms, { name_count: 1 });
  const records = write(`search-${release}-records-000000.json`, { version: 1, release_id: release, offset: 0,
    records: [{ canonical_id: "g_static", name: "Windpark", entity_type: "generator", lon: 6, lat: 50, properties: { power: 5700 }, source_ids: ["official"] }] });
  const source = write(`search-${release}-sources-${createHash("sha256").update("official").digest("hex")}.json`, { version: 1, release_id: release, source_id: "official", ids: [0] });
  const proof = write("manifest.json", { version: 1, release_id: release, normalization: "nfkd_lower_alnum_v1", single_character_tokens: "exact", name_priority: "normalized_name_v1", partial: false,
    records_page_size: 512, record_count: 1, terms: { [bucket]: terms }, records: { "0": records }, sources: { official: source } });
  globalThis.fetch = (async (input, init) => {
    const url = String(input); requests.push(url);
    assert.equal(init?.credentials, "omit");
    if (url === `${base}/manifest.json`) return Response.json({ release_id: release,
      tile_transport: { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${release}.pmtiles` },
      search_transport: { kind: "static-search", manifest: "search/manifest.json", bytes: proof.bytes, sha256: proof.sha256 } });
    assert.ok(url.startsWith(`https://powermonitor.net${base}/search/`));
    const raw = files.get(url.split("/").at(-1)!); return raw === undefined ? new Response(null, { status: 404 }) : new Response(raw);
  }) as typeof fetch;
  await fetchGridRelease();
  assert.equal((await searchGridEntities("wind", undefined, release, ["official"]))[0].name, "Windpark");
  assert.ok(requests.every((url) => !url.includes("/search?") && !url.includes("firestore.googleapis.com")));
  const before = requests.length;
  await assert.rejects(searchGridEntities("wind", undefined, "other-release"), /release_not_registered/);
  assert.equal(requests.length, before);
});

test("static index failures never fall back to the SQL search endpoint", async () => {
  const release = "static-search-failure", base = `/map-data/releases/${release}`, requests: string[] = [];
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = base;
  globalThis.fetch = (async (input) => {
    const url = String(input); requests.push(url);
    if (url === `${base}/manifest.json`) return Response.json({ release_id: release,
      tile_transport: { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${release}.pmtiles` },
      search_transport: { kind: "static-search", manifest: "search/manifest.json", bytes: 20, sha256: "a".repeat(64) } });
    assert.equal(url, `https://powermonitor.net${base}/search/manifest.json`);
    return new Response(null, { status: 503 });
  }) as typeof fetch;
  await fetchGridRelease();
  await assert.rejects(searchGridEntities("wind", undefined, release), /grid_search_http_503/);
  assert.equal(requests.length, 2);
  globalThis.fetch = (async () => Response.json({ release_id: release,
    tile_transport: { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${release}.pmtiles` },
    search_transport: { kind: "static-search", manifest: "../manifest.json", bytes: 20, sha256: "a".repeat(64) } })) as typeof fetch;
  await assert.rejects(fetchGridRelease(), /invalid_search_transport/);
});
