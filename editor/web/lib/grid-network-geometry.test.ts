import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { test } from "node:test";
import type { LineString, MultiLineString } from "geojson";
import { createGridNetworkGeometryClient } from "./grid-network-geometry.ts";
import { lineLengthMeters } from "./line-length.ts";

const RID = "full-network-fixture", CID = "network:line-42", CATALOG = "a".repeat(64), SOURCE_MANIFEST = "b".repeat(64);
const BASE = `https://powermonitor.net/map-data/releases/${RID}`;
const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const rawJson = (value: unknown) => Buffer.from(JSON.stringify(value) + "\n");
type ObjectValue = Record<string, unknown>;
type Options = { mutateRecord?: (record: ObjectValue) => void; mutateIndex?: (index: ObjectValue) => void;
  mutateManifest?: (manifest: ObjectValue) => void; rangeStatus?: number; rangeHeaders?: Record<string, string | null>;
  beforeFetch?: (url: string, init?: RequestInit) => Promise<void> };
const completeRoute: LineString = { type: "LineString", coordinates: [[0, 0], [1, 0], [1, 1], [0, 1]] };

function fixture(options: Options = {}) {
  const bucket = sha(CID).slice(0, 3), filename = `network-${RID}-${bucket}`;
  const record: ObjectValue = { version: 1, release_id: RID, canonical_id: CID, entity_type: "cable", geometry: completeRoute,
    length_meters: lineLengthMeters(completeRoute), length_method: "wgs84_haversine_ground_route_R6371008.8m_v1",
    geometry_scope: "complete_canonical_recorded_geometry", source_catalog_sha256: CATALOG, native_layer: "lines_hv" };
  options.mutateRecord?.(record);
  const raw = rawJson(record), packed = gzipSync(raw), offset = 13;
  const container = Buffer.concat([Buffer.alloc(offset, 99), packed, Buffer.alloc(19, 88)]);
  const index: ObjectValue = { version: 1, release_id: RID, bucket, source_catalog_sha256: CATALOG, data_file: filename + ".bin",
    records: { [CID]: [offset, packed.length, raw.length, sha(raw), sha(packed)] } };
  options.mutateIndex?.(index);
  const indexRaw = rawJson(index);
  const manifest: ObjectValue = { version: 1, release_id: RID, format: "range-gzip-network-geometry-v1",
    bucket_algorithm: "sha256_canonical_id_first3hex_v1", bucket_count: 4096, source_catalog_sha256: CATALOG,
    source_manifest_sha256: SOURCE_MANIFEST, maximum_index_bytes: 4 * 1024 * 1024,
    maximum_decoded_record_bytes: 32 * 1024 * 1024, maximum_encoded_record_bytes: 33 * 1024 * 1024,
    maximum_encoded_bucket_bytes: 1024 * 1024 * 1024,
    buckets: { [bucket]: { records: 1, index: { file: filename + ".json", bytes: indexRaw.length, sha256: sha(indexRaw) },
      data: { file: filename + ".bin", bytes: container.length, sha256: sha(container) } } } };
  options.mutateManifest?.(manifest);
  const manifestRaw = rawJson(manifest);
  const transport = { kind: "static-network-geometry", manifest: "network-geometry/manifest.json", bytes: manifestRaw.length, sha256: sha(manifestRaw) };
  const media = (suffix: string) => `https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/${encodeURIComponent(`tiles/${filename}${suffix}`)}?alt=media`;
  const files = new Map<string, Uint8Array>([[`${BASE}/network-geometry/manifest.json`, manifestRaw], [media(".json"), indexRaw], [media(".bin"), packed]]);
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetchData = (async (input, init) => {
    const url = String(input); requests.push({ url, init });
    init?.signal?.throwIfAborted();
    await options.beforeFetch?.(url, init);
    const value = files.get(url);
    if (!value) return new Response("missing", { status: 404 });
    if (url === media(".bin")) {
      assert.equal(new Headers(init?.headers).get("Range"), `bytes=${offset}-${offset + packed.length - 1}`);
      const headers = new Headers({ "Content-Range": `bytes ${offset}-${offset + packed.length - 1}/${container.length}`, ETag: '"immutable-data-etag"' });
      for (const [name, header] of Object.entries(options.rangeHeaders ?? {})) {
        if (header === null) headers.delete(name); else headers.set(name, header);
      }
      return new Response(new Uint8Array(value).buffer, { status: options.rangeStatus ?? 206, headers });
    }
    return new Response(new Uint8Array(value).buffer);
  }) as typeof fetch;
  const client = createGridNetworkGeometryClient({ fetch: fetchData });
  client.register(RID, BASE, transport);
  return { client, files, requests, transport, media, record, manifest, index, raw, packed, offset, container };
}

test("a complete route spanning tile fragments is retrieved by one precise byte range and measured along every segment", async () => {
  const f = fixture(), result = await f.client.fetch(CID, RID);
  assert.deepEqual(result?.geometry, completeRoute);
  assert.equal(result?.entity_type, "cable");
  assert.equal(result?.canonical_id, CID);
  assert.equal(result?.release_id, RID);
  assert.equal(result?.length_m, lineLengthMeters(completeRoute));
  assert.ok(result!.length_m! > 3 * lineLengthMeters({ type: "LineString", coordinates: [[0, 0], [1, 0]] })! - 100);
  assert.ok(f.requests.every(({ init }) => init?.credentials === "omit" && init.cache === "force-cache" && init.redirect === "error"));
  assert.equal(f.requests.filter(({ url }) => url === f.media(".bin")).length, 1);
  assert.ok(!f.requests.some(({ url }) => url.includes("firestore") || url.includes("/entities/")));
});

test("disconnected MultiLineStrings include each whole route without inventing a bridge between parts", async () => {
  const geometry: MultiLineString = { type: "MultiLineString", coordinates: [[[179.9, 0], [-179.9, 0]], [[0, 60], [1, 60]]] };
  const f = fixture({ mutateRecord: (record) => { record.geometry = geometry; record.length_meters = lineLengthMeters(geometry); } });
  const result = await f.client.fetch(CID, RID);
  assert.deepEqual(result?.geometry, geometry);
  assert.equal(result?.length_m, lineLengthMeters(geometry));
  assert.ok(result!.length_m! < 100_000);
});

test("a native point retains its position and honestly has no route length", async () => {
  const f = fixture({ mutateRecord: (record) => { record.geometry = { type: "Point", coordinates: [6, 50] }; record.length_meters = null; } });
  assert.equal((await f.client.fetch(CID, RID))?.length_m, null);
  const invalid = fixture({ mutateRecord: (record) => { record.geometry = { type: "Point", coordinates: [6, 50] }; record.length_meters = 10; } });
  await assert.rejects(invalid.client.fetch(CID, RID), /invalid_geometry/);
});

test("absence of an opt-in transport or absent canonical record never becomes a fabricated tile-fragment length", async () => {
  const client = createGridNetworkGeometryClient({ fetch: (async () => { throw new Error("unexpected request"); }) as typeof fetch });
  assert.equal(client.has(RID), false);
  assert.equal(await client.fetch(CID, RID), null);
  assert.equal(await client.fetch(CID), null);
  const f = fixture();
  assert.equal(await f.client.fetch("another-line", RID), null);
  assert.equal(f.requests.length, 1);
});

test("registration rejects mutable, foreign, traversed or oversized transports and cannot replace a pinned release", () => {
  const f = fixture();
  for (const extra of [{ kind: "http" }, { manifest: "../manifest.json" }, { manifest: "https://foreign.example" },
    { bytes: 4 * 1024 * 1024 + 1 }, { sha256: "" }, { token: "secret" }]) {
    assert.throws(() => f.client.register(RID, BASE, { ...f.transport, ...extra }), /invalid_transport/);
  }
  for (const base of [BASE + "?token=secret", BASE + "/../foreign", "https://user:secret@example.org" + new URL(BASE).pathname, BASE + "#fragment"]) {
    assert.throws(() => f.client.register(RID, base, f.transport), /invalid_base/);
  }
  assert.throws(() => f.client.register(RID, BASE, { ...f.transport, sha256: "0".repeat(64) }), /release_conflict/);
});

test("the requested canonical ID is never interpolated into Storage paths", async () => {
  const f = fixture();
  for (const cid of ["../line", "a/b", "x?token=secret", "x#fragment", ""]) await assert.rejects(f.client.fetch(cid, RID), /invalid_canonical_id/);
  assert.equal(f.requests.length, 0);
});

test("verified manifest/index metadata are cached but range failures do not poison retries", async () => {
  const f = fixture();
  await f.client.fetch(CID, RID);
  const before = f.requests.length;
  await f.client.fetch(CID, RID);
  assert.equal(f.requests.length, before + 1);
  const original = f.files.get(f.media(".bin"))!;
  f.files.set(f.media(".bin"), new Uint8Array(original.length));
  await assert.rejects(f.client.fetch(CID, RID), /encoded_hash_mismatch/);
  f.files.set(f.media(".bin"), original);
  assert.ok(await f.client.fetch(CID, RID));
});

test("a server ignoring Range, a foreign total size, hidden ETag or content transformation is rejected", async () => {
  const responses: Options[] = [{ rangeStatus: 200 }, { rangeHeaders: { "Content-Range": "bytes 0-100/999" } },
    { rangeHeaders: { ETag: null } }, { rangeHeaders: { "Content-Encoding": "gzip" } }];
  for (const options of responses) {
    const f = fixture(options);
    await assert.rejects(f.client.fetch(CID, RID), /invalid_range_response/);
  }
});

test("corrupt manifest/index bytes are rejected before the data range request", async () => {
  const f = fixture();
  f.files.set(f.media(".json"), new Uint8Array(f.files.get(f.media(".json"))!.length));
  await assert.rejects(f.client.fetch(CID, RID), /hash_mismatch/);
  assert.equal(f.requests.length, 2);
  const g = fixture();
  const url = `${BASE}/network-geometry/manifest.json`;
  g.files.set(url, Buffer.from("not the pinned manifest"));
  await assert.rejects(g.client.fetch(CID, RID), /hash_mismatch/);
  assert.equal(g.requests.length, 1);
});

test("foreign release/source pins, out-of-bounds offsets and oversized records cannot be hidden by freshly hashed indexes", async () => {
  const changes = [
    (index: ObjectValue) => { index.release_id = "old-release"; },
    (index: ObjectValue) => { index.source_catalog_sha256 = "0".repeat(64); },
    (index: ObjectValue) => { index.data_file = "other.bin"; },
    (index: ObjectValue) => { (index.records as Record<string, unknown[]>)[CID][0] = 1024 * 1024 * 1024; },
    (index: ObjectValue) => { (index.records as Record<string, unknown[]>)[CID][1] = 33 * 1024 * 1024 + 1; },
    (index: ObjectValue) => { (index.records as Record<string, unknown[]>)[CID][2] = 32 * 1024 * 1024 + 1; },
  ];
  for (const change of changes) {
    const f = fixture({ mutateIndex: change });
    await assert.rejects(f.client.fetch(CID, RID), /invalid_index|invalid_range_entry/);
    assert.equal(f.requests.length, 2);
  }
});

test("bounded decompression and both hashes protect against expansion and valid-gzip payload substitution", async () => {
  const oversized = fixture({ mutateIndex: (index) => { (index.records as Record<string, unknown[]>)[CID][2] = 20; } });
  await assert.rejects(oversized.client.fetch(CID, RID), /byte_limit/);
  const wrongDecoded = fixture({ mutateIndex: (index) => { (index.records as Record<string, unknown[]>)[CID][3] = "0".repeat(64); } });
  await assert.rejects(wrongDecoded.client.fetch(CID, RID), /decoded_hash_mismatch/);
});

test("a freshly hashed but foreign, clipped or falsely measured geometry record is never returned as complete", async () => {
  const changes = [
    (record: ObjectValue) => { record.canonical_id = "other-line"; },
    (record: ObjectValue) => { record.release_id = "old-release"; },
    (record: ObjectValue) => { record.source_catalog_sha256 = "0".repeat(64); },
    (record: ObjectValue) => { record.geometry_scope = "vector_tile_fragment"; },
    (record: ObjectValue) => { record.length_meters = 10; },
    (record: ObjectValue) => { record.geometry = { type: "LineString", coordinates: [[0, 91], [1, 91]] }; },
  ];
  for (const change of changes) {
    const f = fixture({ mutateRecord: change });
    await assert.rejects(f.client.fetch(CID, RID), /foreign_record|invalid_length/);
  }
});

test("cancellation reaches native fetch and a cancelled request can be retried", async () => {
  const f = fixture(), controller = new AbortController();
  controller.abort();
  await assert.rejects(f.client.fetch(CID, RID, controller.signal), { name: "AbortError" });
  assert.equal(f.requests.length, 0);
  assert.ok(await f.client.fetch(CID, RID));
});

test("details and highlight share one full record request while each selection can abort independently", async () => {
  let unblock!: () => void, entered!: () => void, underlying: AbortSignal | null | undefined, block = true;
  const waiting = new Promise<void>(resolve => { entered = resolve; });
  const f = fixture({ beforeFetch: async (url, init) => {
    if (!block || !url.includes(".bin")) return;
    underlying = init?.signal; entered();
    await new Promise<void>(resolve => { unblock = resolve; });
  } });
  const first = new AbortController(), second = new AbortController();
  const a = f.client.fetch(CID, RID, first.signal), b = f.client.fetch(CID, RID, second.signal);
  await waiting; first.abort();
  await assert.rejects(a, { name: "AbortError" });
  assert.equal(underlying?.aborted, false);
  block = false; unblock(); assert.deepEqual((await b)?.geometry, completeRoute);
  assert.equal(f.requests.filter(({ url }) => url === f.media(".bin")).length, 1);
  // Completed geometry is not retained in an unbounded payload cache.
  assert.ok(await f.client.fetch(CID, RID));
  assert.equal(f.requests.filter(({ url }) => url === f.media(".bin")).length, 2);
});

test("the last subscriber leaving cancels the underlying fetch and does not poison a later selection", async () => {
  let entered!: () => void, underlying: AbortSignal | null | undefined, block = true;
  const waiting = new Promise<void>(resolve => { entered = resolve; });
  const f = fixture({ beforeFetch: async (url, init) => {
    if (!block || !url.includes(".bin")) return;
    underlying = init?.signal; entered();
    await new Promise<void>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
  } });
  const controller = new AbortController(), request = f.client.fetch(CID, RID, controller.signal);
  await waiting; controller.abort();
  await assert.rejects(request, { name: "AbortError" });
  assert.equal(underlying?.aborted, true);
  block = false; assert.ok(await f.client.fetch(CID, RID));
});

test("global full-record concurrency is two and a cancelled queued selection never reaches fetch", async () => {
  const blocked: (() => void)[] = [];
  let entered!: () => void;
  const waiting = new Promise<void>(resolve => { entered = resolve; });
  const f = fixture({ beforeFetch: async (url) => {
    if (!url.endsWith("/manifest.json")) return;
    await new Promise<void>(resolve => { blocked.push(resolve); if (blocked.length === 2) entered(); });
  } });
  const a = f.client.fetch("not-present-a", RID), b = f.client.fetch("not-present-b", RID);
  const controller = new AbortController(), c = f.client.fetch(CID, RID, controller.signal);
  await waiting; assert.equal(f.requests.length, 2);
  controller.abort(); await assert.rejects(c, { name: "AbortError" });
  for (const resolve of blocked) resolve();
  assert.deepEqual(await Promise.all([a, b]), [null, null]);
  assert.equal(f.requests.length, 2);
});
