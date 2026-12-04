import type { LineString, MultiLineString, Point } from "geojson";
import { GRID_ARCHIVE_BUCKET } from "./grid-archive-url";
import { lineLengthMeters } from "./line-length";

/** Complete canonical geometry is separate from the generation/source-detail read model. */
export type GridNetworkGeometry = {
  canonical_id: string;
  release_id: string;
  entity_type: "line" | "cable";
  geometry: Point | LineString | MultiLineString;
  length_m: number | null;
};
type JsonObject = Record<string, unknown>;
type Config = { release: string; url: string; bytes: number; sha256: string };
type FileProof = { file: string; bytes: number; sha256: string };
type BucketProof = { records: number; index: FileProof; data: FileProof };
type Manifest = { source_catalog_sha256: string; buckets: Record<string, BucketProof> };
type RangeEntry = [number, number, number, string, string];
type Index = { records: Record<string, RangeEntry> };
const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/;
const CID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX_INDEX = 4 * 1024 * 1024, MAX_RAW = 32 * 1024 * 1024, MAX_ENCODED = MAX_RAW + 1024 * 1024;
const MAX_BUCKET = 1024 * 1024 * 1024, MAX_INDEX_CACHE = 8 * 1024 * 1024;
const LENGTH_METHOD = "wgs84_haversine_ground_route_R6371008.8m_v1";
const object = (value: unknown): value is JsonObject => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown, maximum = Number.MAX_SAFE_INTEGER): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximum;
const fail = (reason: string): never => { throw new Error(`grid_network_geometry_${reason}`); };

async function sha(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource))]
    .map(value => value.toString(16).padStart(2, "0")).join("");
}

function configuration(release: string, dataBaseUrl: string, transport: unknown): Config {
  if (!RELEASE.test(release) || !object(transport) || Object.keys(transport).length !== 4 ||
      transport.kind !== "static-network-geometry" || transport.manifest !== "network-geometry/manifest.json" ||
      !integer(transport.bytes, MAX_INDEX) || transport.bytes < 1 || typeof transport.sha256 !== "string" || !HASH.test(transport.sha256)) {
    return fail("invalid_transport");
  }
  const base = new URL(dataBaseUrl, typeof window === "undefined" ? "https://powermonitor.net" : window.location.origin);
  if (!["https:", "http:"].includes(base.protocol) || base.username || base.password || base.search || base.hash ||
      base.pathname !== `/map-data/releases/${release}`) return fail("invalid_base");
  return { release, url: `${base.href}/network-geometry/manifest.json`, bytes: transport.bytes, sha256: transport.sha256 };
}

function storageUrl(filename: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${GRID_ARCHIVE_BUCKET}/o/${encodeURIComponent(`tiles/${filename}`)}?alt=media`;
}

async function bytes(stream: ReadableStream<Uint8Array> | null, limit: number, signal?: AbortSignal): Promise<Uint8Array> {
  if (!stream) return fail("missing_body");
  const reader = stream.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal?.throwIfAborted();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    for (;;) {
      signal?.throwIfAborted();
      const next = await reader.read();
      signal?.throwIfAborted();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) { await reader.cancel(); return fail("byte_limit"); }
      chunks.push(next.value);
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

function json(raw: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); }
  catch { return fail("invalid_json"); }
}

function fileProof(value: unknown, filename: string, maximum: number): FileProof {
  if (!object(value) || value.file !== filename || !integer(value.bytes, maximum) || value.bytes < 1 ||
      typeof value.sha256 !== "string" || !HASH.test(value.sha256)) return fail("invalid_file_proof");
  return value as FileProof;
}

function manifest(value: unknown, release: string): Manifest {
  if (!object(value) || value.version !== 1 || value.release_id !== release || value.format !== "range-gzip-network-geometry-v1" ||
      value.bucket_algorithm !== "sha256_canonical_id_first3hex_v1" || value.bucket_count !== 4096 ||
      typeof value.source_catalog_sha256 !== "string" || !HASH.test(value.source_catalog_sha256) ||
      typeof value.source_manifest_sha256 !== "string" || !HASH.test(value.source_manifest_sha256) ||
      value.maximum_index_bytes !== MAX_INDEX || value.maximum_decoded_record_bytes !== MAX_RAW ||
      value.maximum_encoded_record_bytes !== MAX_ENCODED || value.maximum_encoded_bucket_bytes !== MAX_BUCKET ||
      !object(value.buckets) || Object.keys(value.buckets).length > 4096) return fail("invalid_manifest");
  const buckets: Record<string, BucketProof> = Object.create(null);
  for (const [bucket, raw] of Object.entries(value.buckets)) {
    if (!/^[a-f0-9]{3}$/.test(bucket) || !object(raw) || !integer(raw.records, 100_000) || raw.records < 1) return fail("invalid_bucket");
    buckets[bucket] = { records: raw.records,
      data: fileProof(raw.data, `network-${release}-${bucket}.bin`, MAX_BUCKET),
      index: fileProof(raw.index, `network-${release}-${bucket}.json`, MAX_INDEX) };
  }
  return { source_catalog_sha256: value.source_catalog_sha256, buckets };
}

function index(value: unknown, release: string, bucket: string, catalog: string, proof: BucketProof): Index {
  if (!object(value) || value.version !== 1 || value.release_id !== release || value.bucket !== bucket ||
      value.source_catalog_sha256 !== catalog || value.data_file !== proof.data.file || !object(value.records) ||
      Object.keys(value.records).length !== proof.records) return fail("invalid_index");
  const records: Record<string, RangeEntry> = Object.create(null);
  for (const [cid, entry] of Object.entries(value.records)) {
    if (!CID.test(cid) || !Array.isArray(entry) || entry.length !== 5 || !integer(entry[0], MAX_BUCKET) ||
        !integer(entry[1], MAX_ENCODED) || entry[1] < 1 || !integer(entry[2], MAX_RAW) || entry[2] < 1 ||
        entry[0] + entry[1] > proof.data.bytes || typeof entry[3] !== "string" || !HASH.test(entry[3]) ||
        typeof entry[4] !== "string" || !HASH.test(entry[4])) return fail("invalid_range_entry");
    records[cid] = entry as RangeEntry;
  }
  return { records };
}

function geometryRecord(value: unknown, cid: string, release: string, catalog: string): GridNetworkGeometry {
  if (!object(value) || value.version !== 1 || value.release_id !== release || value.canonical_id !== cid ||
      value.source_catalog_sha256 !== catalog || !["line", "cable"].includes(String(value.entity_type)) ||
      value.geometry_scope !== "complete_canonical_recorded_geometry" || value.length_method !== LENGTH_METHOD ||
      typeof value.native_layer !== "string" || !/^lines_[A-Za-z0-9_]+$/.test(value.native_layer) || !object(value.geometry)) return fail("foreign_record");
  const geometry = value.geometry;
  const position = (point: unknown) => Array.isArray(point) && point.length >= 2 && point.every(v => typeof v === "number" && Number.isFinite(v)) &&
    Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
  if (geometry.type === "Point") {
    if (!position(geometry.coordinates) || value.length_meters !== null) return fail("invalid_geometry");
  } else if (!["LineString", "MultiLineString"].includes(String(geometry.type))) return fail("invalid_geometry");
  const route = geometry as unknown as GridNetworkGeometry["geometry"];
  const length = lineLengthMeters(route);
  if (geometry.type !== "Point" && (length === null || typeof value.length_meters !== "number" || !Number.isFinite(value.length_meters) ||
      Math.abs(value.length_meters - length) > Math.max(0.001, length * 1e-10))) return fail("invalid_length");
  return { canonical_id: cid, release_id: release, entity_type: value.entity_type as "line" | "cable", geometry: route, length_m: length };
}

export function createGridNetworkGeometryClient({ fetch: fetchData = (input, init) => globalThis.fetch(input, init) }: { fetch?: typeof fetch } = {}) {
  const configs = new Map<string, Config>(), manifests = new Map<string, Manifest>();
  const indexes = new Map<string, { value: Index; bytes: number }>();
  type Flight = { controller: AbortController; promise: Promise<GridNetworkGeometry | null>; subscribers: number };
  const flights = new Map<string, Flight>(), queue: (() => void)[] = [];
  let activeRequests = 0;
  let cachedIndexBytes = 0;
  const pump = () => { while (activeRequests < 2 && queue.length) queue.shift()!(); };
  const scheduled = (task: () => Promise<GridNetworkGeometry | null>, signal: AbortSignal) => new Promise<GridNetworkGeometry | null>((resolve, reject) => {
    queue.push(() => {
      if (signal.aborted) { reject(signal.reason); return; }
      activeRequests++;
      void task().then(resolve, reject).finally(() => { activeRequests--; pump(); });
    });
    pump();
  });
  async function readJson(url: string, expectedBytes: number, digest: string, signal?: AbortSignal) {
    const response = await fetchData(url, { signal, credentials: "omit", cache: "force-cache", redirect: "error" });
    if (response.status !== 200) return fail(`http_${response.status}`);
    const raw = await bytes(response.body, expectedBytes, signal);
    if (raw.byteLength !== expectedBytes || await sha(raw) !== digest) return fail("hash_mismatch");
    return json(raw);
  }
  async function load(config: Config, cid: string, signal: AbortSignal): Promise<GridNetworkGeometry | null> {
      const manifestKey = config.url + ":" + config.sha256;
      let description = manifests.get(manifestKey);
      if (!description) {
        description = manifest(await readJson(config.url, config.bytes, config.sha256, signal), config.release);
        manifests.set(manifestKey, description);
      }
      const bucket = (await sha(new TextEncoder().encode(cid))).slice(0, 3), proof = description.buckets[bucket];
      if (!proof) return null;
      const indexKey = manifestKey + ":" + bucket;
      let entries = indexes.get(indexKey)?.value;
      if (!entries) {
        entries = index(await readJson(storageUrl(proof.index.file), proof.index.bytes, proof.index.sha256, signal), config.release, bucket,
          description.source_catalog_sha256, proof);
        cachedIndexBytes -= indexes.get(indexKey)?.bytes ?? 0;
        indexes.set(indexKey, { value: entries, bytes: proof.index.bytes }); cachedIndexBytes += proof.index.bytes;
        while (cachedIndexBytes > MAX_INDEX_CACHE) {
          const oldest = indexes.keys().next().value as string | undefined;
          if (oldest === undefined) break;
          cachedIndexBytes -= indexes.get(oldest)!.bytes; indexes.delete(oldest);
        }
      }
      const entry = entries.records[cid];
      if (!entry) return null;
      const [offset, encodedBytes, rawBytes, rawSha, encodedSha] = entry;
      const response = await fetchData(storageUrl(proof.data.file), { signal, credentials: "omit", cache: "force-cache", redirect: "error",
        headers: { Range: `bytes=${offset}-${offset + encodedBytes - 1}` } });
      if (response.status !== 206 || response.headers.get("Content-Range") !== `bytes ${offset}-${offset + encodedBytes - 1}/${proof.data.bytes}` ||
          !response.headers.get("ETag") || ![null, "identity"].includes(response.headers.get("Content-Encoding"))) return fail("invalid_range_response");
      const packed = await bytes(response.body, encodedBytes, signal);
      if (packed.byteLength !== encodedBytes || await sha(packed) !== encodedSha) return fail("encoded_hash_mismatch");
      if (typeof DecompressionStream === "undefined") return fail("gzip_unavailable");
      const unpacked = new Blob([packed.slice().buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
      const raw = await bytes(unpacked, rawBytes, signal);
      if (raw.byteLength !== rawBytes || await sha(raw) !== rawSha) return fail("decoded_hash_mismatch");
      signal.throwIfAborted();
      return geometryRecord(json(raw), cid, config.release, description.source_catalog_sha256);
  }
  return {
    register(release: string, dataBaseUrl: string, transport: unknown) {
      const config = configuration(release, dataBaseUrl, transport), previous = configs.get(release);
      if (previous && JSON.stringify(previous) !== JSON.stringify(config)) return fail("release_conflict");
      if (!previous && configs.size >= 8) return fail("release_limit");
      configs.set(release, config);
    },
    has(release?: string) { return Boolean(release && configs.has(release)); },
    async fetch(cid: string, release?: string, signal?: AbortSignal): Promise<GridNetworkGeometry | null> {
      signal?.throwIfAborted();
      const config = release ? configs.get(release) : undefined;
      if (!config) return null;
      if (!CID.test(cid)) return fail("invalid_canonical_id");
      const key = `${config.url}:${config.sha256}:${cid}`;
      let flight = flights.get(key);
      if (!flight || flight.controller.signal.aborted) {
        const controller = new AbortController();
        const next: Flight = { controller, promise: Promise.resolve(null), subscribers: 0 };
        next.promise = scheduled(() => load(config, cid, controller.signal), controller.signal).finally(() => {
          if (flights.get(key) === next) flights.delete(key);
        });
        flights.set(key, next); flight = next;
      }
      const current = flight;
      current.subscribers++;
      return new Promise<GridNetworkGeometry | null>((resolve, reject) => {
        let finished = false;
        const detach = () => {
          signal?.removeEventListener("abort", abort);
          if (--current.subscribers === 0 && flights.get(key) === current) {
            flights.delete(key); current.controller.abort();
          }
        };
        const abort = () => {
          if (finished) return;
          finished = true; detach(); reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
        };
        signal?.addEventListener("abort", abort, { once: true });
        current.promise.then(value => {
          if (finished) return;
          finished = true; detach(); resolve(value);
        }, error => {
          if (finished) return;
          finished = true; detach(); reject(error);
        });
        if (signal?.aborted) abort();
      });
    },
  };
}

const client = createGridNetworkGeometryClient();
export const registerGridNetworkGeometryTransport = client.register;
export const hasGridNetworkGeometryTransport = client.has;
export const fetchGridNetworkGeometry = client.fetch;
