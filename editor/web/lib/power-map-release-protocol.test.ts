import assert from "node:assert/strict";
import { test } from "node:test";
import type { Protocol } from "pmtiles";
import {
  createPowerMapReleaseTileProtocol,
  parsePowerMapRenderProfile,
  type NativePowerMapRenderProfile,
} from "./power-map-release-protocol.ts";

const RID = "native_release-20261014";
const ARCHIVE = `https://grid.example/releases/${RID}/power.pmtiles`;
const PROFILE: NativePowerMapRenderProfile = {
  version: 1,
  electrical: "native",
  point_symbols: "native",
  visibility: "native",
  areas: false,
  generation_unknown_power: false,
  substations_minzoom: 12,
  distribution_minzoom: 10,
};
type TileParams = Parameters<Protocol["tilev4"]>[0];

function fixture() {
  const nativeCalls: { params: TileParams; controller: AbortController }[] = [];
  const compatibilityCalls: { params: TileParams; controller: AbortController }[] = [];
  const nativeResponse = { data: new Uint8Array([1, 2, 3]), cacheControl: "native immutable", expires: "native future" };
  const compatibilityResponse = { data: new Uint8Array([7, 8, 9]), cacheControl: "compatibility", expires: "compatibility future" };
  const protocol = {
    tilev4: async (params: TileParams, controller: AbortController) => {
      nativeCalls.push({ params, controller });
      return nativeResponse;
    },
    get: () => { throw new Error("The dispatcher must not inspect archives or fetch child tiles"); },
  } as unknown as Protocol;
  const compatibility: Protocol["tilev4"] = async (params, controller) => {
    compatibilityCalls.push({ params, controller });
    return compatibilityResponse;
  };
  const dispatcher = createPowerMapReleaseTileProtocol(protocol, compatibility);
  return { ...dispatcher, nativeCalls, compatibilityCalls, nativeResponse, compatibilityResponse };
}

test("the complete native profile accepts explicit false values and permits unknown future keys", () => {
  assert.deepEqual(parsePowerMapRenderProfile(PROFILE), PROFILE);
  assert.deepEqual(parsePowerMapRenderProfile({ ...PROFILE, future_metadata: "retained elsewhere" }), PROFILE);
  assert.deepEqual(PROFILE, {
    version: 1, electrical: "native", point_symbols: "native", visibility: "native",
    areas: false, generation_unknown_power: false, substations_minzoom: 12, distribution_minzoom: 10,
  });
});

test("new zoom-14 and retained zoom-12 releases both use their direct immutable tiles", async () => {
  const nextId = "native_stations-zoom14";
  const nextArchive = `https://grid.example/releases/${nextId}/power.pmtiles`;
  const nextProfile: NativePowerMapRenderProfile = { ...PROFILE, substations_minzoom: 14 };
  assert.deepEqual(parsePowerMapRenderProfile(nextProfile), nextProfile);
  assert.deepEqual(parsePowerMapRenderProfile(PROFILE), PROFILE);
  const f = fixture();
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE });
  f.registerRelease({ release_id: nextId, tile_url: nextArchive, map_render_profile: nextProfile });
  for (const archive of [ARCHIVE, nextArchive]) {
    for (const z of [12, 13, 14]) {
      const params: TileParams = { url: `pmtiles://${archive}/${z}/2/3`, type: "arrayBuffer" };
      const controller = new AbortController();
      assert.equal(await f.tile(params, controller), f.nativeResponse);
      assert.equal(f.nativeCalls.at(-1)!.params, params);
      assert.equal(f.nativeCalls.at(-1)!.controller, controller);
    }
  }
  assert.equal(f.nativeCalls.length, 6);
  assert.deepEqual(f.compatibilityCalls, []);
});

test("missing, inherited, partial and wrongly typed profile fields cannot activate native rendering", () => {
  for (const value of [undefined, null, false, true, 1, "native", [], {}, { areas: false }, { generation_unknown_power: false }, Object.create(PROFILE)]) {
    assert.equal(parsePowerMapRenderProfile(value), undefined);
  }
  for (const field of Object.keys(PROFILE)) {
    const partial: Record<string, unknown> = { ...PROFILE };
    delete partial[field];
    assert.equal(parsePowerMapRenderProfile(partial), undefined, `${field} is required`);
    assert.equal(parsePowerMapRenderProfile({ ...partial, [field]: null }), undefined, `${field} cannot be null`);
  }
  const invalid: Record<keyof NativePowerMapRenderProfile, unknown[]> = {
    version: [0, 2, "1", true],
    electrical: ["legacy", true, ["native"]],
    point_symbols: ["legacy", false, "Native"],
    visibility: ["compatibility", true, "native "],
    areas: [true, "false", 0],
    generation_unknown_power: [true, "false", 0],
    substations_minzoom: [11, 13, 15, "12", "14", NaN, Infinity],
    distribution_minzoom: [9, 11, "10", NaN, Infinity],
  };
  for (const [field, values] of Object.entries(invalid)) {
    for (const value of values) assert.equal(parsePowerMapRenderProfile({ ...PROFILE, [field]: value }), undefined, field);
  }
  const inheritedZoom = Object.assign(Object.create({ substations_minzoom: 14 }), PROFILE);
  delete inheritedZoom.substations_minzoom;
  assert.equal(parsePowerMapRenderProfile(inheritedZoom), undefined);
});

test("registered native tiles at zoom 4, 9 and 12 return the exact protocol response and buffers", async () => {
  const f = fixture();
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE });
  for (const z of [4, 9, 12]) {
    const params: TileParams = { url: `pmtiles://${ARCHIVE}/${z}/2/3`, type: "arrayBuffer" };
    const controller = new AbortController();
    const result = await f.tile(params, controller);
    assert.equal(result, f.nativeResponse);
    assert.equal(result.data, f.nativeResponse.data);
    assert.equal(f.nativeCalls.at(-1)!.params, params);
    assert.equal(f.nativeCalls.at(-1)!.controller, controller);
  }
  assert.equal(f.nativeCalls.length, 3);
  assert.deepEqual(f.compatibilityCalls, []);
});

test("registered native archive JSON headers also bypass compatibility without changing response identity", async () => {
  const f = fixture();
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE });
  const params: TileParams = { url: `pmtiles://${ARCHIVE}`, type: "json" };
  const controller = new AbortController();
  assert.equal(await f.tile(params, controller), f.nativeResponse);
  assert.equal(f.nativeCalls[0].params, params);
  assert.equal(f.nativeCalls[0].controller, controller);
  assert.deepEqual(f.compatibilityCalls, []);
});

test("missing or invalid profiles keep old releases on the unchanged compatibility path", async () => {
  for (const profile of [undefined, null, { areas: false }, { ...PROFILE, electrical: "legacy" }]) {
    const f = fixture();
    f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: profile });
    const params: TileParams = { url: `pmtiles://${ARCHIVE}/9/2/3`, type: "arrayBuffer" };
    const controller = new AbortController();
    assert.equal(await f.tile(params, controller), f.compatibilityResponse);
    assert.equal(f.compatibilityCalls[0].params, params);
    assert.equal(f.compatibilityCalls[0].controller, controller);
    assert.deepEqual(f.nativeCalls, []);
  }
});

test("registration is isolated by release, origin and optional archive base path", async () => {
  const f = fixture();
  const second = `http://127.0.0.1:8765/data/grid/releases/${RID}/power.pmtiles`;
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE });
  f.registerRelease({ release_id: RID, tile_url: second, map_render_profile: PROFILE });
  for (const archive of [ARCHIVE, second]) {
    assert.equal(await f.tile({ url: `pmtiles://${archive}/9/2/3` }, new AbortController()), f.nativeResponse);
  }
  for (const archive of [
    "https://grid.example/releases/older-release/power.pmtiles",
    `https://other.example/releases/${RID}/power.pmtiles`,
    `http://grid.example/releases/${RID}/power.pmtiles`,
    `https://grid.example/other-base/releases/${RID}/power.pmtiles`,
    `http://127.0.0.1:8765/releases/${RID}/power.pmtiles`,
    `http://127.0.0.1:8766/data/grid/releases/${RID}/power.pmtiles`,
  ]) assert.equal(await f.tile({ url: `pmtiles://${archive}/9/2/3`, type: "arrayBuffer" }, new AbortController()), f.compatibilityResponse);
  assert.equal(f.nativeCalls.length, 2);
  assert.equal(f.compatibilityCalls.length, 6);
});

test("malformed or mismatched immutable archive registrations cannot bypass compatibility", async () => {
  const invalid = [
    { release_id: RID, tile_url: `${ARCHIVE}?token=value` },
    { release_id: RID, tile_url: `${ARCHIVE}#fragment` },
    { release_id: RID, tile_url: `${ARCHIVE}?` },
    { release_id: RID, tile_url: `${ARCHIVE}#` },
    { release_id: RID, tile_url: ` https://grid.example/releases/${RID}/power.pmtiles` },
    { release_id: RID, tile_url: `${ARCHIVE} ` },
    { release_id: RID, tile_url: `https://user:password@grid.example/releases/${RID}/power.pmtiles` },
    { release_id: RID, tile_url: `file:///releases/${RID}/power.pmtiles` },
    { release_id: RID, tile_url: `ftp://grid.example/releases/${RID}/power.pmtiles` },
    { release_id: RID, tile_url: `https://grid.example/tiles/${RID}/power.pmtiles` },
    { release_id: RID, tile_url: `https://grid.example/releases/${RID}/world.pmtiles` },
    { release_id: "different-release", tile_url: ARCHIVE },
    { release_id: "", tile_url: "https://grid.example/releases//power.pmtiles" },
    { release_id: "bad.release", tile_url: "https://grid.example/releases/bad.release/power.pmtiles" },
    { release_id: "bad/release", tile_url: "https://grid.example/releases/bad/release/power.pmtiles" },
  ];
  for (const release of invalid) {
    const f = fixture();
    f.registerRelease({ ...release, map_render_profile: PROFILE });
    assert.equal(await f.tile({ url: `pmtiles://${release.tile_url}/9/2/3`, type: "arrayBuffer" }, new AbortController()), f.compatibilityResponse, release.tile_url);
    assert.deepEqual(f.nativeCalls, []);
  }
});

test("invalid registrations do not remove another native archive, while invalid profiles revoke that exact URL", async () => {
  const f = fixture();
  const params: TileParams = { url: `pmtiles://${ARCHIVE}/9/2/3`, type: "arrayBuffer" };
  const valid = { release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE };
  f.registerRelease(valid);
  f.registerRelease({ release_id: "wrong-release", tile_url: ARCHIVE, map_render_profile: PROFILE });
  assert.equal(await f.tile(params, new AbortController()), f.nativeResponse);
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE });
  assert.equal(await f.tile(params, new AbortController()), f.compatibilityResponse);
  f.registerRelease(valid);
  f.registerRelease({ ...valid, map_render_profile: { ...PROFILE, distribution_minzoom: 9 } });
  assert.equal(await f.tile(params, new AbortController()), f.compatibilityResponse);
});

test("unregistered or non-header JSON, unsupported request types and invalid coordinates use compatibility", async () => {
  const f = fixture();
  f.registerRelease({ release_id: RID, tile_url: ARCHIVE, map_render_profile: PROFILE });
  const requests: TileParams[] = [
    { url: "pmtiles://https://grid.example/releases/old-release/power.pmtiles", type: "json" },
    { url: `pmtiles://${ARCHIVE}/9/2/3`, type: "json" },
    { url: `pmtiles://${ARCHIVE}/9/2/3`, type: "string" },
    ...["27/2/3", "9/512/3", "9/2/512", "9/-1/3", "9/2/-1", "9/2.5/3", "9/2/NaN", "9/9007199254740992/3"]
      .map((coordinates): TileParams => ({ url: `pmtiles://${ARCHIVE}/${coordinates}`, type: "arrayBuffer" })),
    { url: `pmtiles://${ARCHIVE}`, type: "arrayBuffer" },
    { url: `power-network://${ARCHIVE}/9/2/3`, type: "arrayBuffer" },
    { url: "not a URL", type: "arrayBuffer" },
  ];
  for (const params of requests) {
    const controller = new AbortController();
    assert.equal(await f.tile(params, controller), f.compatibilityResponse);
    assert.equal(f.compatibilityCalls.at(-1)!.params, params);
    assert.equal(f.compatibilityCalls.at(-1)!.controller, controller);
  }
  assert.deepEqual(f.nativeCalls, []);
  assert.equal(f.compatibilityCalls.length, requests.length);
});

test("canonical public Firebase release archives keep native header/tile routing without compatibility requests", async () => {
  const archive = `https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/tiles%2Fpower-${RID}.pmtiles?alt=media`;
  const f = fixture();
  f.registerRelease({ release_id: RID, tile_url: archive, map_render_profile: PROFILE });
  for (const params of [{ url: `pmtiles://${archive}`, type: "json" }, { url: `pmtiles://${archive}/14/8000/5000`, type: "arrayBuffer" }] as TileParams[]) {
    assert.equal(await f.tile(params, new AbortController()), f.nativeResponse);
  }
  assert.equal(f.nativeCalls.length, 2);
  assert.equal(f.compatibilityCalls.length, 0);
  for (const malformed of [archive + "&token=x", archive.replace(RID, "another-release"), archive.replace("entsomonitor.firebasestorage.app", "other.appspot.com")]) {
    f.registerRelease({ release_id: RID, tile_url: malformed, map_render_profile: PROFILE });
    assert.equal(await f.tile({ url: `pmtiles://${malformed}/14/8000/5000`, type: "arrayBuffer" }, new AbortController()), f.compatibilityResponse);
  }
});
