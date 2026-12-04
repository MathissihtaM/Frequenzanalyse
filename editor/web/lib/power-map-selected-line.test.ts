import assert from "node:assert/strict";
import test from "node:test";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection, LineString, MultiLineString } from "geojson";
import type { GridNetworkGeometry } from "./grid-network-geometry";
import type { GridEntity } from "./grid-data";
import { installSelectedLineHighlight } from "./power-map-selected-line";

function fixture() {
  const sources = new Map<string, { data: FeatureCollection; setData(value: FeatureCollection): void }>();
  const layers = new Map<string, { id: string }>();
  const events = new Map<string, () => void>();
  const paints: unknown[] = [];
  let frames = 0, updates = 0;
  Object.assign(globalThis, {
    window: { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) },
    requestAnimationFrame: () => ++frames,
    cancelAnimationFrame() {},
  });
  const map = {
    isStyleLoaded: () => true,
    getSource: (id: string) => sources.get(id),
    addSource: (id: string, source: { data: FeatureCollection }) => sources.set(id, { data: source.data,
      setData(value) { this.data = value; updates++; } }),
    getLayer: (id: string) => layers.get(id),
    addLayer: (layer: { id: string }) => layers.set(layer.id, layer),
    getStyle: () => ({ layers: [...layers.values()] }),
    moveLayer() {},
    setPaintProperty: (...args: unknown[]) => paints.push(args),
    on: (event: string, callback: () => void) => events.set(event, callback),
    off: (event: string) => events.delete(event),
    removeLayer: (id: string) => layers.delete(id),
    removeSource: (id: string) => sources.delete(id),
    fitBounds() { throw new Error("Full geometry must not move the camera"); },
    flyTo() { throw new Error("Full geometry must not move the camera"); },
    easeTo() { throw new Error("Full geometry must not move the camera"); },
    setZoom() { throw new Error("Full geometry must not move the camera"); },
  } as unknown as MapLibreMap;
  return { map, sources, layers, events, paints, get frames() { return frames; }, get updates() { return updates; } };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const fragment: LineString = { type: "LineString", coordinates: [[0, 0], [1, 0]] };
const route: MultiLineString = { type: "MultiLineString", coordinates: [[[0, 0], [1, 0], [1, 1]], [[8, 8], [9, 9]]] };
const network = (canonical_id: string, release_id: string): GridNetworkGeometry => ({ canonical_id, release_id, entity_type: "cable", geometry: route, length_m: 500_000 });
const selected = (canonical_id = "g_cable") => ({ layerId: "lines_hv", properties: { canonical_id, entity_type: "cable" }, geometry: fragment });

test("highlight restores after style replacement, respects reduced motion, and removes itself on close", () => {
  const f = fixture(), { map, sources, layers, events, paints } = f;
  const stop = installSelectedLineHighlight(map, [{ layerId: "lines_hv", properties: {}, geometry: {
    type: "MultiLineString", coordinates: [[[1, 2], [3, 4]], [[3, 4], [5, 6]]],
  } }]);
  assert.equal(layers.size, 2);
  assert.equal(f.frames, 0);
  assert.deepEqual(paints[0], ["pgm-selected-lines-stroke", "line-opacity", 1]);
  events.get("idle")!();
  assert.equal(f.updates, 0);
  sources.clear(); layers.clear();
  events.get("style.load")!();
  assert.equal(layers.size, 2);
  const source = sources.get("pgm-selected-lines") as { data: { features: { geometry: { coordinates: unknown[] } }[] } };
  assert.equal(source.data.features[0].geometry.coordinates.length, 2);
  stop();
  assert.equal(layers.size, 0);
  assert.equal(sources.size, 0);
  assert.equal(events.size, 0);
});

test("the complete network route replaces the immediate tile fragment and survives style changes without moving the camera", async () => {
  const f = fixture();
  let finish!: (value: GridNetworkGeometry) => void, calls = 0;
  const stop = installSelectedLineHighlight(f.map, [selected()], "release-a", { hasNetwork: () => true, firestore: true,
    fetchNetwork: async (cid, rid) => { calls++; assert.equal(cid, "g_cable"); assert.equal(rid, "release-a"); return new Promise(resolve => { finish = resolve; }); },
    fetchEntity: async () => { throw new Error("No network Firestore reads"); } });
  assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, fragment);
  finish(network("g_cable", "release-a")); await tick();
  assert.equal(calls, 1); assert.equal(f.updates, 1);
  assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, route);
  f.sources.clear(); f.layers.clear(); f.events.get("style.load")!();
  assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, route);
  f.events.get("idle")!(); assert.equal(f.updates, 1);
  stop();
});

test("canonical pin refinement receives one full route even when the highlight restores after style reload", async () => {
  const f = fixture();
  const resolved: { canonicalId: string; geometry: LineString | MultiLineString }[] = [];
  const stop = installSelectedLineHighlight(f.map, [selected()], "release-a", {
    hasNetwork: () => true, firestore: true,
    fetchNetwork: async (cid, rid) => network(cid, rid!),
    onGeometryResolved: (canonicalId, geometry) => resolved.push({ canonicalId, geometry }),
  });
  await tick();
  assert.deepEqual(resolved, [{ canonicalId: "g_cable", geometry: route }]);
  f.events.get("idle")!();
  f.sources.clear(); f.layers.clear(); f.events.get("style.load")!();
  assert.equal(resolved.length, 1, "redrawing the same route cannot feed another pin state update");
  stop();
});

test("closing a selection suppresses a late canonical pin callback as well as the highlight update", async () => {
  const f = fixture();
  let finish!: (value: GridNetworkGeometry) => void;
  const resolved: string[] = [];
  const stop = installSelectedLineHighlight(f.map, [selected("g_closed")], "release", {
    hasNetwork: () => true, firestore: true,
    fetchNetwork: async () => new Promise(resolve => { finish = resolve; }),
    onGeometryResolved: canonicalId => resolved.push(canonicalId),
  });
  stop();
  finish(network("g_closed", "release")); await tick();
  assert.deepEqual(resolved, []);
  assert.equal(f.updates, 0);
  assert.equal(f.sources.size, 0);
});

test("selection and release replacement abort old work and a late old result cannot overwrite the new selection", async () => {
  const f = fixture();
  let finishOld!: (value: GridNetworkGeometry) => void, oldSignal: AbortSignal | undefined;
  const stopOld = installSelectedLineHighlight(f.map, [selected("g_old")], "release-old", { hasNetwork: () => true, firestore: true,
    fetchNetwork: async (_cid, _rid, signal) => { oldSignal = signal; return new Promise(resolve => { finishOld = resolve; }); } });
  stopOld(); assert.equal(oldSignal?.aborted, true);
  const stopNew = installSelectedLineHighlight(f.map, [selected("g_new")], "release-new", { hasNetwork: () => true, firestore: true,
    fetchNetwork: async (cid, rid) => { assert.equal(cid, "g_new"); assert.equal(rid, "release-new"); return { ...network(cid, rid!), geometry: fragment }; } });
  await tick(); const before = f.updates;
  finishOld(network("g_old", "release-old")); await tick();
  assert.equal(f.updates, before);
  assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, fragment);
  stopNew();
});

test("unknown transport, absent record and native Point preserve the visual fragment without missing Firestore gets", async () => {
  for (const scenario of ["unregistered", "absent", "point", "failed"]) {
    const f = fixture(); let entityCalls = 0, geometryCalls = 0;
    const stop = installSelectedLineHighlight(f.map, [selected()], "release", { firestore: true, backend: true,
      hasNetwork: () => scenario !== "unregistered",
      fetchNetwork: async () => { geometryCalls++; if (scenario === "failed") throw new Error("offline"); return scenario === "absent" ? null
        : { ...network("g_cable", "release"), geometry: { type: "Point", coordinates: [0, 0] }, length_m: null }; },
      fetchEntity: async () => { entityCalls++; throw new Error("No missing network documents"); } });
    await tick();
    assert.equal(entityCalls, 0); assert.equal(geometryCalls, scenario === "unregistered" ? 0 : 1);
    assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, fragment);
    assert.equal(f.updates, 0); stop();
  }
});

test("the ordinary backend remains a full geometry fallback and incomplete backend details cannot replace a fragment", async () => {
  for (const complete of [true, false]) {
    const f = fixture(); let calls = 0;
    const stop = installSelectedLineHighlight(f.map, [selected()], "release", { firestore: false, backend: true, hasNetwork: () => false,
      fetchEntity: async (_cid, _signal, rid, _page, options) => {
        calls++; assert.equal(rid, "release"); assert.equal(options?.complete, true);
        return { geometry: route, detail_content: { complete } } as GridEntity;
      } });
    await tick(); assert.equal(calls, 1);
    assert.deepEqual(f.sources.get("pgm-selected-lines")!.data.features[0].geometry, complete ? route : fragment);
    stop();
  }
});

test("only two selected route lookups run at once and cleanup prevents queued work", async () => {
  const f = fixture(), finish: ((value: GridNetworkGeometry) => void)[] = [];
  let calls = 0;
  const stop = installSelectedLineHighlight(f.map, [0, 1, 2, 3].map(value => selected("g_" + value)), "release", { firestore: true, hasNetwork: () => true,
    fetchNetwork: async () => { calls++; return new Promise(resolve => finish.push(resolve)); } });
  assert.equal(calls, 2); stop();
  for (const resolve of finish) resolve(network("g_ignored", "release"));
  await tick(); assert.equal(calls, 2); assert.equal(f.updates, 0); assert.equal(f.sources.size, 0);
});

test("hidden detail selections retain their red fragments but do not request full geometry", async () => {
  const f = fixture(), calls: string[] = [];
  const stop = installSelectedLineHighlight(f.map, Array.from({ length: 12 }, (_, index) => selected("g_" + index)), "release", {
    geometryLookupLimit: 5, firestore: true, hasNetwork: () => true,
    fetchNetwork: async (cid, rid) => { calls.push(cid); return network(cid, rid!); },
  });
  await tick();
  assert.deepEqual(calls.sort(), ["g_0", "g_1", "g_2", "g_3", "g_4"]);
  const features = f.sources.get("pgm-selected-lines")!.data.features;
  assert.equal(features.length, 12);
  assert.deepEqual(features[0].geometry, route); assert.deepEqual(features[5].geometry, fragment);
  stop();
});
