import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CompactDetails, GenerationGroupDetails, requestGridNetworkDetails } from "./GridSourceDetails";
import type { GridEntity, GridRenderGroup } from "@/lib/grid-data";
import type { GridNetworkGeometry } from "@/lib/grid-network-geometry";
import type { Geometry } from "geojson";
import { lineLengthMeters } from "@/lib/line-length";

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const fullRoute = { type: "LineString" as const, coordinates: [[0, 0], [1, 0], [1, 1]] };
const network = (canonical_id: string, release_id: string): GridNetworkGeometry => ({ canonical_id, release_id, entity_type: "cable",
  geometry: fullRoute, length_m: lineLengthMeters(fullRoute) });

test("the collapsed group keeps its member summary without eagerly loading block details", () => {
  const group: GridRenderGroup = { member_count: 2, offset: 0, limit: 100, has_more: false, sources: [], members: [
    { canonical_id: "g_block_g", name: "Block G", power_kw: 663000, energy_type: "combustion_coal", source_ids: ["osm"] },
    { canonical_id: "g_block_h", name: "Block H", power_kw: 656000, energy_type: "combustion_coal", source_ids: ["osm"] },
  ] };
  const entity: GridEntity = { canonical_id: `rg_${"a".repeat(64)}`, entity_type: "aggregate", name: "Weisweiler", geometry: null,
    properties: { power: 1319000 }, observations: [], matches: [], quality_flags: [], related_entities: [], admission: null, render_group: group };
  const oldFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (async () => { requests++; throw new Error("unexpected eager fetch"); }) as typeof fetch;
  try {
    const html = renderToStaticMarkup(createElement(GenerationGroupDetails, { entity, group, releaseId: "pinned" }));
    assert.ok(html.includes("2") && html.includes("zusammengefasste Einheiten"));
    assert.equal(html.includes("Block G"), false);
    assert.equal(requests, 0);
    assert.equal(html.includes("Zulassungsprüfung"), false);
  } finally { globalThis.fetch = oldFetch; }
});

test("verified complete route length preserves tile voltage and source credits without creating an entity", async () => {
  const results: { canonicalId: string; releaseId?: string; calculatedRouteLength: number | null; entity?: GridEntity }[] = [];
  const cancel = requestGridNetworkDetails("g_cable", "release-a", value => results.push(value), { firestore: true, backend: true,
    fetchGeometry: async (cid, rid) => network(cid, rid!), fetchEntity: async () => { throw new Error("No Firestore network gets"); } });
  await tick(); cancel();
  assert.equal(results[0].calculatedRouteLength, lineLengthMeters(fullRoute));
  assert.equal(results[0].entity, undefined); assert.equal(Object.hasOwn(results[0], "geometry"), false);
  const html = renderToStaticMarkup(createElement(CompactDetails, { canonicalId: "g_cable", releaseId: "release-a",
    calculatedRouteLength: results[0].calculatedRouteLength, tileProperties: { entity_type: "cable", voltage: 400000, source_ids: ["osm"] },
    sourceRegistry: [{ id: "osm", name: "OpenStreetMap", license: "ODbL", evidence_urls: ["https://www.openstreetmap.org/"] }] }));
  assert.ok(html.includes("Trassenlänge (ca.)")); assert.ok(html.includes("km"));
  assert.ok(html.includes("400") && html.includes("kV")); assert.ok(html.includes("OpenStreetMap"));
});

test("tile fragments, absent network records and native Points never produce a calculated full route length", async () => {
  for (const result of [null, { ...network("g_cable", "release"), geometry: { type: "Point" as const, coordinates: [0, 0] }, length_m: null }]) {
    let value: number | null | undefined, entityGets = 0;
    const cancel = requestGridNetworkDetails("g_cable", "release", next => { value = next.calculatedRouteLength; }, { firestore: true, backend: true,
      fetchGeometry: async () => result, fetchEntity: async () => { entityGets++; throw new Error("No missing network document read"); } });
    await tick(); cancel(); assert.equal(value, null); assert.equal(entityGets, 0);
    const html = renderToStaticMarkup(createElement(CompactDetails, { canonicalId: "g_cable", calculatedRouteLength: value,
      tileProperties: { entity_type: "cable", geometry: { type: "LineString", coordinates: [[0, 0], [0.01, 0]] } } }));
    assert.equal(html.includes("Trassenlänge"), false);
  }
});

test("cancelled selection and release changes reject late lengths and forward abort to the old reader", async () => {
  const received: { canonicalId: string; releaseId?: string; calculatedRouteLength: number | null }[] = [];
  let finish!: (value: GridNetworkGeometry) => void, oldSignal: AbortSignal | undefined;
  const cancel = requestGridNetworkDetails("g_same", "release-old", value => received.push(value), { firestore: true,
    fetchGeometry: async (_cid, _rid, signal) => { oldSignal = signal; return new Promise(resolve => { finish = resolve; }); } });
  cancel(); assert.equal(oldSignal?.aborted, true);
  const cancelNew = requestGridNetworkDetails("g_new", "release-new", value => received.push(value), { firestore: true,
    fetchGeometry: async (cid, rid) => network(cid, rid!) });
  await tick(); finish(network("g_same", "release-old")); await tick(); cancelNew();
  assert.equal(received.length, 1); assert.equal(received[0].canonicalId, "g_new"); assert.equal(received[0].releaseId, "release-new");
});

test("network detail pin refinement uses the existing full route once and rejects a late cancelled result", async () => {
  const resolved: { canonicalId: string; geometry: Geometry }[] = [];
  const received: string[] = [];
  let finishOld!: (value: GridNetworkGeometry) => void;
  const onGeometryResolved = (canonicalId: string, geometry: Geometry) => resolved.push({ canonicalId, geometry });
  const cancelOld = requestGridNetworkDetails("g_old", "release", value => received.push(value.canonicalId), {
    firestore: true, fetchGeometry: async () => new Promise(resolve => { finishOld = resolve; }), onGeometryResolved,
  });
  cancelOld();
  const cancelCurrent = requestGridNetworkDetails("g_current", "release", value => received.push(value.canonicalId), {
    firestore: true, fetchGeometry: async (cid, rid) => network(cid, rid!), onGeometryResolved,
  });
  await tick();
  finishOld(network("g_old", "release")); await tick();
  assert.deepEqual(resolved, [{ canonicalId: "g_current", geometry: fullRoute }]);
  assert.deepEqual(received, ["g_current"]);
  cancelCurrent();
});

test("backend fallback refines pins only from complete geometry and stops after cancellation", async () => {
  for (const scenario of ["complete", "incomplete", "cancelled"] as const) {
    const resolved: string[] = [];
    let finish!: (value: GridEntity) => void;
    const cancel = requestGridNetworkDetails("g_cable", "release", () => {}, {
      firestore: false, backend: true, fetchGeometry: async () => null,
      fetchEntity: async () => new Promise(resolve => { finish = resolve; }),
      onGeometryResolved: canonicalId => resolved.push(canonicalId),
    });
    await tick();
    if (scenario === "cancelled") cancel();
    finish({ geometry: fullRoute, detail_content: { complete: scenario !== "incomplete" } } as GridEntity);
    await tick();
    assert.deepEqual(resolved, scenario === "complete" ? ["g_cable"] : []);
    cancel();
  }
});

test("ordinary backend fallback uses complete details while incomplete backend geometry stays unmeasured", async () => {
  for (const complete of [true, false]) {
    let value: number | null | undefined, gets = 0;
    const cancel = requestGridNetworkDetails("g_cable", "release", next => { value = next.calculatedRouteLength; }, { firestore: false, backend: true,
      fetchGeometry: async () => { throw new Error("Static transport offline"); },
      fetchEntity: async (_cid, _signal, rid, _page, options) => {
        gets++; assert.equal(rid, "release"); assert.equal(options?.complete, true);
        return { geometry: fullRoute, detail_content: { complete } } as GridEntity;
      } });
    await tick(); cancel(); assert.equal(gets, 1); assert.equal(value, complete ? lineLengthMeters(fullRoute) : null);
  }
});
