import assert from "node:assert/strict";
import { test } from "node:test";
import { createGridJaoLoader, gridJaoFeatureEligible, gridJaoSourceUrl, parseGridJaoIndex, parseGridJaoProfile } from "./grid-jao-details";

const A = `jao_202603_v1_${"a".repeat(32)}`, B = `jao_202603_v1_${"b".repeat(32)}`;
const profile = (canonical_id = A, release_id = "release-a") => ({ canonical_id, schema_version: 1, release_id,
  profile_id: "jao_original:2", entity_type: "line", name: "Station A – Station B", model_reference: "2026-03",
  properties: { current_fixed_a: 2000, resistance_ohm: 1.7 }, raw: { headers: ["Fixed"], values: [2000] } });
const index = (release_id = "release-a", by_entity: Record<string, string[]> = { g_line: [A], g_station: [A, B] }) => ({
  canonical_id: "jao_index_202603_v3", schema_version: 1, release_id, model_reference: "2026-03", source_url: "https://www.jao.eu/static-grid-model", by_entity,
});
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("only network selections are eligible and source URLs cannot execute provider text", () => {
  for (const entity_type of ["line", "cable", "substation", "transformer"]) assert.equal(gridJaoFeatureEligible({ entity_type }), true);
  for (const entity_type of ["generator", "plant", "storage", "tower", "area", "aggregate"]) assert.equal(gridJaoFeatureEligible({ entity_type }), false);
  assert.equal(gridJaoFeatureEligible(undefined), false);
  assert.equal(gridJaoFeatureEligible({ entity_type: "aggregate", legacy_entity_type: "substation" }), true);
  assert.equal(gridJaoSourceUrl("javascript:alert(1)"), null);
  assert.equal(gridJaoSourceUrl("https://name:password@example.com"), null);
});

test("documents bind to the exact frozen release and safe companion identities", () => {
  assert.equal(parseGridJaoProfile(profile(), A, "release-a").profile_id, "jao_original:2");
  assert.throws(() => parseGridJaoIndex(index(), "release-b"), /invalid/);
  assert.throws(() => parseGridJaoIndex(index("release-a", { g_line: ["../../other"] }), "release-a"), /invalid/);
  assert.throws(() => parseGridJaoIndex(index("release-a", { g_line: [A, A] }), "release-a"), /invalid/);
  assert.throws(() => parseGridJaoProfile(profile(), B, "release-a"), /invalid/);
  assert.throws(() => parseGridJaoProfile(profile(), A, "release-b"), /invalid/);
  assert.throws(() => parseGridJaoProfile({ ...profile(), rating_modes: [0] }, A, "release-a"), /invalid/);
  assert.throws(() => parseGridJaoIndex({ ...index(), relations: { g_unknown: { [A]: { role: "station_device", method: "name" } } } }, "release-a"), /invalid/);
  assert.equal(parseGridJaoIndex({ ...index(), canonical_id: "jao_index_202603_v1" }, "release-a").canonical_id, "jao_index_202603_v1");
  assert.throws(() => parseGridJaoIndex({ ...index(), canonical_id: "jao_index_202603_v1" }, "release-a", "jao_index_202603_v3"), /invalid/);
  assert.throws(() => parseGridJaoIndex({ ...index(), profile_version: "202603_v2" }, "release-a"), /profile_version/);
  assert.throws(() => parseGridJaoIndex(index("release-a", { g_line: [A.replace("_v1_", "_v2_")] }), "release-a"), /index_link/);
  assert.throws(() => parseGridJaoProfile({ ...profile(), supplement_version: "202603_v2" }, A, "release-a"), /profile_version/);
});

test("the v3 segment index loads unchanged v1 profiles and preserves whole-branch values", async () => {
  const calls: string[] = [];
  const load = createGridJaoLoader({ read: async id => {
    calls.push(id);
    if (id === "jao_index_202603_v3") return { ...index(), profile_version: "202603_v1", supplement_version: "202603_v3",
      relations: { g_line: { [A]: { role: "model_branch_segment", method: "circuit_alias_and_connected_station_endpoints" } } } };
    return { ...profile(id), supplement_version: "202603_v1" };
  } });
  const value = await load("g_line", "release-a");
  assert.deepEqual(calls, ["jao_index_202603_v3", A]);
  assert.equal(value?.index.relations?.g_line[A].role, "model_branch_segment");
  assert.equal(value?.profiles[0].properties.resistance_ohm, 1.7);
  assert.equal(value?.profiles[0].properties.current_fixed_a, 2000);
});

test("404-only rollout fallback keeps v1 data and discovers v3 after the negative-cache interval", async () => {
  let now = 0, published = false;
  const calls: string[] = [];
  const load = createGridJaoLoader({ now: () => now, read: async id => {
    calls.push(id);
    if (id === "jao_index_202603_v3") {
      if (!published) throw new Error("grid_firestore_http_404");
      return index("release-a", { g_line: [A], g_newline: [A] });
    }
    if (id === "jao_index_202603_v2") throw new Error("grid_firestore_http_404");
    if (id === "jao_index_202603_v1") return { ...index(), canonical_id: id };
    return profile(id);
  } });
  assert.equal((await load("g_line", "release-a"))?.index.canonical_id, "jao_index_202603_v1");
  assert.equal(await load("g_newline", "release-a"), null);
  assert.deepEqual(calls, ["jao_index_202603_v3", "jao_index_202603_v2", "jao_index_202603_v1", A]);
  published = true; now = 60_001;
  assert.equal((await load("g_newline", "release-a"))?.index.canonical_id, "jao_index_202603_v3");
  assert.deepEqual(calls, ["jao_index_202603_v3", "jao_index_202603_v2", "jao_index_202603_v1", A, "jao_index_202603_v3"]);
});

test("an unpublished Luna revision keeps the published v2 segment links", async () => {
  const calls: string[] = [];
  const load = createGridJaoLoader({ read: async id => {
    calls.push(id);
    if (id === "jao_index_202603_v3") throw new Error("grid_firestore_http_404");
    if (id === "jao_index_202603_v2") return { ...index(), canonical_id: id, supplement_version: "202603_v2" };
    return profile(id);
  } });
  assert.equal((await load("g_line", "release-a"))?.index.canonical_id, "jao_index_202603_v2");
  assert.deepEqual(calls, ["jao_index_202603_v3", "jao_index_202603_v2", A]);
});

test("a malformed or temporarily unavailable v3 index cannot silently fall back to stale mappings", async () => {
  for (const mode of ["transient", "wrong_identity"] as const) {
    const calls: string[] = [];
    const load = createGridJaoLoader({ retryDelayMs: 0, read: async id => {
      calls.push(id);
      if (mode === "transient") throw new Error("grid_firestore_http_503");
      return { ...index(), canonical_id: "jao_index_202603_v1" };
    } });
    await assert.rejects(load("g_line", "release-a"), /503|invalid_index/);
    assert.equal(calls.includes("jao_index_202603_v1"), false);
  }
});

test("several selections share one index and only their linked profiles are fetched", async () => {
  const calls: string[] = [];
  const load = createGridJaoLoader({ read: async (id, release) => { calls.push(`${release}:${id}`); return id === "jao_index_202603_v3" ? index(release) : profile(id, release); } });
  const [line, station, unknown] = await Promise.all([load("g_line", "release-a"), load("g_station", "release-a"), load("g_elsewhere", "release-a")]);
  assert.deepEqual(calls.sort(), [`release-a:${A}`, `release-a:${B}`, "release-a:jao_index_202603_v3"].sort());
  assert.equal(line?.canonical_id, "g_line"); assert.equal(line?.profiles.length, 1);
  assert.equal(station?.profiles.length, 2); assert.equal(unknown, null);
  await load("g_line", "release-a"); assert.equal(calls.length, 3);
  await load("g_line", "release-b"); assert.equal(calls.length, 5);
});

test("an unpublished index is quiet, coalesced and checked again after its negative cache expires", async () => {
  let now = 0, calls = 0, published = false;
  const load = createGridJaoLoader({ now: () => now, read: async (id, release) => {
    calls++; if (!published) throw new Error("grid_firestore_http_404");
    return id === "jao_index_202603_v3" ? index(release) : profile(id, release);
  } });
  assert.equal(await load("g_line", "release-a"), null);
  assert.equal(await load("g_station", "release-a"), null); assert.equal(calls, 3);
  published = true; now = 60_001;
  assert.equal((await load("g_line", "release-a"))?.profiles.length, 1); assert.equal(calls, 5);
});

test("transient failures retry and cannot poison later selections", async () => {
  let calls = 0;
  const load = createGridJaoLoader({ retryDelayMs: 0, read: async (id, release) => {
    calls++; if (calls <= 2) throw new Error("grid_firestore_http_503");
    return id === "jao_index_202603_v3" ? index(release) : profile(id, release);
  } });
  await assert.rejects(load("g_line", "release-a"), /503/);
  assert.equal((await load("g_line", "release-a"))?.profiles[0].properties.current_fixed_a, 2000);
  assert.equal(calls, 4);
});

test("closing one popup cancels its subscription without cancelling another popup's shared index", async () => {
  let finish!: (value: unknown) => void, reads = 0;
  const load = createGridJaoLoader({ read: async (id, release) => {
    reads++; return id === "jao_index_202603_v3" ? new Promise(resolve => { finish = resolve; }) : profile(id, release);
  } });
  const controller = new AbortController();
  const old = load("g_line", "release-a", controller.signal);
  const rejection = assert.rejects(old, { name: "AbortError" });
  const current = load("g_station", "release-a");
  await tick(); controller.abort(); await rejection; finish(index());
  assert.equal((await current)?.profiles.length, 2); assert.equal(reads, 3);
});

test("profile mismatches fail closed and are retried on a new request", async () => {
  let bad = true;
  const load = createGridJaoLoader({ read: async (id, release) => id === "jao_index_202603_v3" ? index(release) : {
    ...profile(id, release), model_reference: bad ? "other-model" : "2026-03",
  } });
  await assert.rejects(load("g_line", "release-a"), /model_reference/);
  bad = false; assert.equal((await load("g_line", "release-a"))?.profiles.length, 1);
});

test("a station with many linked devices reads eight initially and exposes every remaining device on demand", async () => {
  const ids = Array.from({ length: 11 }, (_, n) => `jao_202603_v1_${String(n).padStart(32, "0")}`);
  let active = 0, maximum = 0, reads = 0;
  const load = createGridJaoLoader({ read: async (id, release) => {
    if (id === "jao_index_202603_v3") return index(release, { g_station: ids });
    reads++; active++; maximum = Math.max(maximum, active); await tick(); active--;
    return profile(id, release);
  } });
  const value = await load("g_station", "release-a");
  assert.equal(maximum, 4); assert.equal(reads, 8); assert.equal(value?.total_profiles, 11);
  assert.deepEqual(value?.profiles.map(item => item.canonical_id), ids.slice(0, 8));
  const more = await load("g_station", "release-a", undefined, { offset: 8 });
  assert.equal(reads, 11); assert.equal(more?.offset, 8);
  assert.deepEqual([...value!.profiles, ...more!.profiles].map(item => item.canonical_id), ids);
  await assert.rejects(load("g_station", "release-a", undefined, { offset: -1 }), /invalid_page/);
});

test("separate simultaneous popups share the four-read network limit", async () => {
  const ids = Array.from({ length: 16 }, (_, n) => `jao_202603_v1_${String(n).padStart(32, "0")}`);
  let active = 0, maximum = 0;
  const load = createGridJaoLoader({ read: async (id, release) => {
    if (id === "jao_index_202603_v3") return index(release, { g_one: ids.slice(0, 8), g_two: ids.slice(8) });
    active++; maximum = Math.max(maximum, active); await tick(); active--;
    return profile(id, release);
  } });
  await Promise.all([load("g_one", "release-a"), load("g_two", "release-a")]);
  assert.equal(maximum, 4);
});

test("the static companion fallback uses the selected release and never fetches or alters tiles", async () => {
  const originalFetch = globalThis.fetch, project = process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID, base = process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL;
  const urls: string[] = [];
  delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
  process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = "/map-data/releases/release-a";
  globalThis.fetch = (async (input, init) => {
    const url = String(input); urls.push(url);
    assert.equal(init?.credentials, "omit"); assert.equal(init?.cache, "no-cache");
    assert.match(url, /^\/map-data\/releases\/release-a\/entities\//); assert.match(url, /\?release=release-a$/);
    return Response.json(url.includes("jao_index_202603_v3") ? index() : profile());
  }) as typeof fetch;
  try {
    const value = await createGridJaoLoader()("g_line", "release-a");
    assert.equal(value?.profiles.length, 1); assert.equal(urls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (project === undefined) delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID; else process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = project;
    if (base === undefined) delete process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL; else process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL = base;
  }
});
