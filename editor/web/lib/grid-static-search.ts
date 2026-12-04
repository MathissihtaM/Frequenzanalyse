import type { GridSearchHit } from "./grid-data";

export type GridStaticSearchConfig = { release_id: string; manifest_url: string; base_url: string; bytes: number; sha256: string };
type ObjectValue = Record<string, unknown>;
type Proof = { file: string; bytes: number; sha256: string; count: number; name_count?: number };
type SearchManifest = { record_count: number; records_page_size: number; terms: Record<string, Proof>; records: Record<string, Proof>; sources: Record<string, Proof> };
const MAX_FILE_BYTES = 16 * 1024 * 1024, MAX_TERM_FILE_BYTES = 20 * 1024 * 1024;
const MAX_QUERY_BYTES = 32 * 1024 * 1024, MAX_CACHE_BYTES = 24 * 1024 * 1024;
const MAX_RECORD_PAGES = 24, MAX_RECORDS = 2_000_000;
const HASH = /^[a-f0-9]{64}$/;
const object = (value: unknown): value is ObjectValue => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown, maximum = Number.MAX_SAFE_INTEGER): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximum;

export function normalizeGridSearchText(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/ß/g, "ss").replace(/ς/g, "σ").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

async function digest(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource))].map((value) => value.toString(16).padStart(2, "0")).join("");
}

export async function gridSearchTokenBucket(token: string): Promise<string> {
  return (await digest(new TextEncoder().encode([...token].slice(0, 2).join("")))).slice(0, 2);
}

export function parseGridStaticSearchTransport(value: unknown, releaseId: string, base: string): GridStaticSearchConfig {
  if (!object(value) || Object.keys(value).length !== 4 || value.kind !== "static-search" || value.manifest !== "search/manifest.json" ||
      !integer(value.bytes, 4 * 1024 * 1024) || value.bytes < 1 || typeof value.sha256 !== "string" || !HASH.test(value.sha256)) {
    throw new Error("grid_manifest_invalid_search_transport");
  }
  const url = new URL(base, typeof window === "undefined" ? "https://powermonitor.net" : window.location.origin);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      url.pathname !== `/map-data/releases/${releaseId}` || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(releaseId)) throw new Error("grid_manifest_invalid_search_base");
  return { release_id: releaseId, manifest_url: `${url.href}/search/manifest.json`, base_url: `${url.href}/search/`, bytes: value.bytes, sha256: value.sha256 };
}

function proof(value: unknown, expectedFile: string, maximum = MAX_FILE_BYTES): Proof {
  if (!object(value) || value.file !== expectedFile || !integer(value.bytes, maximum) || value.bytes < 1 ||
      typeof value.sha256 !== "string" || !HASH.test(value.sha256) || !integer(value.count)) throw new Error("grid_search_invalid_file_proof");
  return value as Proof;
}

function manifest(value: unknown, release: string): SearchManifest {
  if (!object(value) || value.version !== 1 || value.release_id !== release || value.normalization !== "nfkd_lower_alnum_v1" ||
      value.single_character_tokens !== "exact" || value.name_priority !== "normalized_name_v1" || value.partial !== false || value.records_page_size !== 512 || !integer(value.record_count, MAX_RECORDS) ||
      !object(value.terms) || !object(value.records) || !object(value.sources)) throw new Error("grid_search_invalid_manifest");
  const prefix = `search-${release}`, terms: Record<string, Proof> = Object.create(null), records: Record<string, Proof> = Object.create(null), sources: Record<string, Proof> = Object.create(null);
  for (const [key, entry] of Object.entries(value.terms)) {
    if (!/^[a-f0-9]{2}$/.test(key)) throw new Error("grid_search_invalid_term_bucket");
    terms[key] = proof(entry, `${prefix}-terms-${key}.json`, MAX_TERM_FILE_BYTES);
    if (!integer(terms[key].name_count)) throw new Error("grid_search_invalid_name_count");
  }
  const pageCount = Math.ceil(value.record_count / 512);
  if (Object.keys(value.records).length !== pageCount) throw new Error("grid_search_incomplete_record_pages");
  for (let page = 0; page < pageCount; page++) {
    records[page] = proof(value.records[String(page)], `${prefix}-records-${String(page).padStart(6, "0")}.json`);
    if (records[page].count !== Math.min(512, value.record_count - page * 512)) throw new Error("grid_search_invalid_page_count");
  }
  for (const [id, entry] of Object.entries(value.sources)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,255}$/.test(id) || !object(entry) || typeof entry.file !== "string" ||
        !new RegExp(`^${prefix}-sources-[a-f0-9]{64}\\.json$`).test(entry.file)) throw new Error("grid_search_invalid_source");
    sources[id] = proof(entry, entry.file);
  }
  return { record_count: value.record_count, records_page_size: 512, terms, records, sources };
}

function ids(value: unknown, count: number): number[] {
  if (!Array.isArray(value)) throw new Error("grid_search_invalid_postings");
  let previous = -1;
  for (const entry of value) {
    if (!integer(entry, count - 1) || entry <= previous) throw new Error("grid_search_invalid_postings");
    previous = entry;
  }
  return value as number[];
}

function common(value: unknown, release: string): ObjectValue {
  if (!object(value) || value.version !== 1 || value.release_id !== release) throw new Error("grid_search_file_release_mismatch");
  return value;
}

async function parallel<T, R>(values: T[], task: (value: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(values.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(4, values.length) }, async () => {
    for (;;) { const index = cursor++; if (index >= values.length) return; results[index] = await task(values[index]); }
  }));
  return results;
}

/** Successful, hash-pinned shards only. Every request has bounded bytes, concurrency and record pages. */
export function createGridStaticSearchClient({ fetch: fetchData = (input, init) => globalThis.fetch(input, init), maxCacheBytes = MAX_CACHE_BYTES }:
  { fetch?: typeof fetch; maxCacheBytes?: number } = {}) {
  const cache = new Map<string, { value: unknown; bytes: number }>();
  let cacheBytes = 0;
  const remember = (key: string, value: unknown, bytes: number) => {
    if (bytes > maxCacheBytes) return;
    cacheBytes -= cache.get(key)?.bytes ?? 0;
    cache.set(key, { value, bytes }); cacheBytes += bytes;
    while (cache.size > 64 || cacheBytes > maxCacheBytes) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cacheBytes -= cache.get(oldest)!.bytes; cache.delete(oldest);
    }
  };
  return async (config: GridStaticSearchConfig, query: string, { signal, sourceIds = [], limit = 20 }:
    { signal?: AbortSignal; sourceIds?: readonly string[]; limit?: number } = {}): Promise<GridSearchHit[]> => {
    signal?.throwIfAborted();
    const normalized = normalizeGridSearchText(query.trim().replace(/^(?:grid:)?(?:g|rg)_/i, ""));
    if ([...normalized].length < 2) return [];
    const tokens = [...new Set(normalized.split(" "))].sort((a, b) => b.length - a.length);
    if (normalized.length > 256 || tokens.length > 16 || !integer(limit, 20) || limit < 1) throw new Error("grid_search_query_limit");
    let reservedBytes = 0;
    const local = new Map<string, Promise<unknown>>();
    const read = (url: string, fileProof: { bytes: number; sha256: string }, maximum = MAX_FILE_BYTES): Promise<unknown> => {
      signal?.throwIfAborted();
      if (!integer(fileProof.bytes, maximum) || fileProof.bytes < 1) throw new Error("grid_search_file_size_mismatch");
      const key = `${url}|${fileProof.sha256}`;
      const existing = cache.get(key);
      if (existing) { cache.delete(key); cache.set(key, existing); return Promise.resolve(existing.value); }
      const pending = local.get(key);
      if (pending) return pending;
      reservedBytes += fileProof.bytes;
      if (reservedBytes > MAX_QUERY_BYTES) throw new Error("grid_search_query_byte_limit");
      const request = (async () => {
        const response = await fetchData(url, { signal, credentials: "omit", cache: "force-cache", redirect: "error" });
        if (!response.ok) throw new Error(`grid_search_http_${response.status}`);
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let length = 0;
        if (reader) {
          try {
            for (;;) {
              signal?.throwIfAborted();
              const next = await reader.read();
              if (next.done) break;
              length += next.value.byteLength;
              if (length > fileProof.bytes || length > maximum) throw new Error("grid_search_file_size_mismatch");
              chunks.push(next.value);
            }
          } finally { try { await reader.cancel(); } catch { /* preserve original read error */ } reader.releaseLock(); }
        } else {
          const bytes = new Uint8Array(await response.arrayBuffer()); length = bytes.byteLength; chunks.push(bytes);
        }
        if (length !== fileProof.bytes || length > maximum) throw new Error("grid_search_file_size_mismatch");
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
        if (await digest(bytes) !== fileProof.sha256) throw new Error("grid_search_file_hash_mismatch");
        signal?.throwIfAborted();
        const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
        remember(key, value, length);
        return value;
      })();
      local.set(key, request);
      return request;
    };
    const index = manifest(await read(config.manifest_url, config), config.release_id);
    const buckets = await Promise.all(tokens.map(gridSearchTokenBucket));
    const shardEntries = [...new Set(buckets)].filter((bucket) => index.terms[bucket]);
    const termFiles = new Map(await parallel(shardEntries, async (bucket): Promise<[string, { terms: ObjectValue; names: ObjectValue }]> => {
      const file = index.terms[bucket];
      const value = common(await read(config.base_url + file.file, file, MAX_TERM_FILE_BYTES), config.release_id);
      if (!object(value.terms) || !object(value.names)) throw new Error("grid_search_invalid_terms");
      let count = 0;
      for (const [term, postings] of Object.entries(value.terms)) {
        if (normalizeGridSearchText(term) !== term || term.includes(" ")) throw new Error("grid_search_invalid_term");
        count += ids(postings, index.record_count).length;
      }
      if (count !== file.count) throw new Error("grid_search_posting_count_mismatch");
      let nameCount = 0;
      for (const [name, postings] of Object.entries(value.names)) {
        if (!name || normalizeGridSearchText(name) !== name) throw new Error("grid_search_invalid_name");
        nameCount += ids(postings, index.record_count).length;
      }
      if (nameCount !== file.name_count) throw new Error("grid_search_name_count_mismatch");
      return [bucket, { terms: value.terms, names: value.names }];
    }));
    let candidates: Set<number> | undefined;
    for (let indexToken = 0; indexToken < tokens.length; indexToken++) {
      const token = tokens[indexToken], terms = termFiles.get(buckets[indexToken])?.terms;
      if (!terms) return [];
      const matches = new Set<number>();
      for (const [term, postings] of Object.entries(terms)) {
        if ([...token].length === 1 ? term !== token : !term.startsWith(token)) continue;
        for (const id of postings as number[]) if (!candidates || candidates.has(id)) matches.add(id);
      }
      candidates = matches;
      if (!candidates.size) return [];
    }
    const selected = [...new Set(sourceIds)];
    if (selected.length > 512) throw new Error("grid_search_source_limit");
    if (selected.length) {
      const sourceMatches = new Set<number>();
      await parallel(selected.filter((id) => index.sources[id]), async (id) => {
        const file = index.sources[id];
        const value = common(await read(config.base_url + file.file, file), config.release_id);
        if (value.source_id !== id) throw new Error("grid_search_source_identity_mismatch");
        const postings = ids(value.ids, index.record_count);
        if (postings.length !== file.count) throw new Error("grid_search_posting_count_mismatch");
        for (const ordinal of postings) if (candidates!.has(ordinal)) sourceMatches.add(ordinal);
      });
      candidates = sourceMatches;
    }
    if (!candidates?.size) return [];
    // Choose exact/main-name prefixes before applying the page bound. Aliases,
    // operators and IDs remain searchable through the complete term postings.
    const nameRanks = new Map<number, number>();
    const names = termFiles.get(await gridSearchTokenBucket(normalized.split(" ")[0]))?.names ?? {};
    for (const [name, postings] of Object.entries(names)) {
      const rank = name === normalized ? 0 : name.startsWith(normalized) ? 1 : 2;
      if (rank === 2) continue;
      for (const ordinal of postings as number[]) if (candidates.has(ordinal)) nameRanks.set(ordinal, Math.min(nameRanks.get(ordinal) ?? 2, rank));
    }
    const pages = new Set<number>();
    for (const ordinal of [...candidates].sort((a, b) => (nameRanks.get(a) ?? 2) - (nameRanks.get(b) ?? 2) || a - b)) {
      pages.add(Math.floor(ordinal / 512)); if (pages.size >= MAX_RECORD_PAGES) break;
    }
    const results: GridSearchHit[] = [];
    await parallel([...pages], async (page) => {
      const file = index.records[page], value = common(await read(config.base_url + file.file, file), config.release_id);
      if (value.offset !== page * 512 || !Array.isArray(value.records) || value.records.length !== file.count) throw new Error("grid_search_invalid_record_page");
      for (let position = 0; position < value.records.length; position++) {
        if (!candidates!.has(page * 512 + position)) continue;
        const row = value.records[position];
        if (!object(row) || typeof row.canonical_id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(row.canonical_id) ||
            typeof row.name !== "string" || typeof row.entity_type !== "string" || !object(row.properties) ||
            typeof row.lon !== "number" || !Number.isFinite(row.lon) || Math.abs(row.lon) > 180 || typeof row.lat !== "number" || !Number.isFinite(row.lat) || Math.abs(row.lat) > 90 ||
            !Array.isArray(row.source_ids) || !row.source_ids.every((id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,255}$/.test(id))) throw new Error("grid_search_invalid_record");
        // Hash-verified postings already cover every alias/operator/identifier.
        // Keep that text out of record pages; it is not part of the displayed hit.
        if (selected.length && !row.source_ids.some((id) => selected.includes(id))) throw new Error("grid_search_record_posting_mismatch");
        results.push({ canonical_id: row.canonical_id, name: row.name, entity_type: row.entity_type, lon: row.lon, lat: row.lat,
          source_ids: row.source_ids as string[], properties: row.properties });
      }
    });
    const rank = (row: GridSearchHit) => { const name = normalizeGridSearchText(row.name); return name === normalized ? 0 : name.startsWith(normalized) ? 1 : 2; };
    return results.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name) || a.canonical_id.localeCompare(b.canonical_id)).slice(0, limit);
  };
}

export const searchStaticGridEntities = createGridStaticSearchClient();
