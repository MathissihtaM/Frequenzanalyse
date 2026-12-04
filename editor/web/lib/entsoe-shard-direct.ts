/**
 * Fast path for windowed scalar series: read `meta.json` + the monthly shards straight
 * from Firebase Storage (public, gzip-encoded, no Cloud Function cold start) instead of
 * `GET /api/entsoe/blobs`. Mirrors `entsoe_api._try_load_via_monthly_shards`: the result
 * is the meta document plus the merged shard data filtered to `[from, to]` (inclusive).
 * Any missing piece returns `null`, so the caller falls back to the API unchanged.
 */

const STORAGE_BUCKET = "entsomonitor.firebasestorage.app";
/** Larger windows stay on the API (fewer requests than one shard per month). */
export const SHARD_DIRECT_MAX_MONTHS = 4;
const SHARD_TIMEOUT_MS = 12_000;
export const SHARD_RECENT_CACHE_TTL_MS = 60_000;
export const SHARD_HISTORY_CACHE_TTL_MS = 5 * 60_000;
const MISSING_RETRY_MS = 30_000;
const MAX_CACHE_OBJECTS = 64;
const MAX_CACHE_TEXT_BYTES = 16 * 1024 * 1024;

type CacheEntry = { value: unknown; expiresAt: number; bytes: number };
type ShardCache = { objects: Map<string, CacheEntry>; pending: Map<string, Promise<unknown | undefined>>; bytes: number };
// Keep injected fetchers isolated in tests and alternate transports. No persistent
// browser storage: data corrections are observed after the short freshness window.
let caches = new WeakMap<typeof fetch, ShardCache>();

export type ShardDirectDoc = Record<string, unknown> & { data: Record<string, unknown> };

export function storageObjectUrl(objectPath: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/${encodeURIComponent(objectPath)}?alt=media`;
}

/** UTC `YYYY-MM` months touched by `[fromMs, toMs]` (same as `_year_months_spanned`). */
export function utcMonthsSpanned(fromMs: number, toMs: number): string[] {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs < fromMs) return [];
  const out: string[] = [];
  const start = new Date(fromMs);
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth();
  const end = new Date(toMs);
  const endKey = end.getUTCFullYear() * 12 + end.getUTCMonth();
  while (y * 12 + m <= endKey) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m += 1;
    if (m === 12) { m = 0; y += 1; }
  }
  return out;
}

/** `zones/BE/generation/actual/B14.json` + `2026-11` → `data/zones/BE/generation/actual/B14/11-2026-B14.json`. */
export function shardObjectPath(storagePath: string, yearMonth: string): string {
  const folder = storagePath.replace(/\.json$/, "");
  const base = folder.slice(folder.lastIndexOf("/") + 1);
  const [year, month] = yearMonth.split("-");
  return `data/${folder}/${month}-${year}-${base}.json`;
}

export function metaObjectPath(storagePath: string): string {
  return `data/${storagePath.replace(/\.json$/, "")}/meta.json`;
}

/** `undefined` = not found; throws on network/parse errors. */
async function getJson(
  url: string, fetchImpl: typeof fetch, ttlMs: number, kind: "meta" | "shard", apiFallback: boolean,
): Promise<unknown | undefined> {
  let cache = caches.get(fetchImpl);
  if (!cache) caches.set(fetchImpl, cache = { objects: new Map(), pending: new Map(), bytes: 0 });
  const cached = cache.objects.get(url);
  if (cached) {
    cache.objects.delete(url);
    if (cached.expiresAt > Date.now() && (cached.value !== undefined || apiFallback)) {
      cache.objects.set(url, cached);
      return cached.value;
    }
    cache.bytes -= cached.bytes;
  }
  const inflight = cache.pending.get(url);
  if (inflight) return inflight;
  const state = cache;
  const pending = (async () => {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(SHARD_TIMEOUT_MS) });
    if (res.status === 404) {
      // Only skip duplicate Storage probes when the caller can still obtain the data from the API.
      if (apiFallback && state.objects.size < MAX_CACHE_OBJECTS) {
        state.objects.set(url, { value: undefined, expiresAt: Date.now() + MISSING_RETRY_MS, bytes: 0 });
      }
      return undefined;
    }
    if (!res.ok) throw new Error(`storage ${res.status}`);
    const text = await res.text();
    const value: unknown = JSON.parse(text);
    const valid = isRecord(value) && !value.error && (kind === "meta"
      ? Object.keys(value).length > 0
      : isRecord(value.data) && Object.keys(value.data).length > 0);
    // Keep only well-formed documents in the data cache.
    const bytes = text.length * 2;
    if (valid && bytes <= MAX_CACHE_TEXT_BYTES) {
      state.objects.set(url, { value, expiresAt: Date.now() + ttlMs, bytes });
      state.bytes += bytes;
      while (state.objects.size > MAX_CACHE_OBJECTS || state.bytes > MAX_CACHE_TEXT_BYTES) {
        const oldest = state.objects.keys().next().value!;
        state.bytes -= state.objects.get(oldest)!.bytes;
        state.objects.delete(oldest);
      }
    }
    return value;
  })();
  state.pending.set(url, pending);
  try {
    return await pending;
  } finally {
    if (state.pending.get(url) === pending) state.pending.delete(url);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Keep keys inside `[fromMs, toMs]`; unparseable keys pass through like the API filter. */
export function filterByTime(data: Record<string, unknown>, fromMs: number, toMs: number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const t = Date.parse(key);
    if (Number.isFinite(t) && (t < fromMs || t > toMs)) continue;
    out[key] = value;
  }
  return out;
}

/**
 * @param storagePath zone-resolved logical path (`market/prices/day_ahead.json`, `zones/BE/…`).
 * @returns the API-equivalent document, or `null` when the API must answer instead.
 */
export async function fetchScalarViaShards(
  storagePath: string,
  fromIso: string,
  toIso: string,
  options: { now?: number; fetchImpl?: typeof fetch; apiFallback?: boolean } = {},
): Promise<ShardDirectDoc | null> {
  if (!/^[A-Za-z0-9_./-]+\.json$/.test(storagePath) || storagePath.includes("..")) return null;
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  const months = utcMonthsSpanned(fromMs, toMs);
  if (months.length === 0 || months.length > SHARD_DIRECT_MAX_MONTHS) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now();
  const current = new Date(now);
  const currentMonth = Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 1);
  try {
    const [meta, ...shards] = await Promise.all([
      getJson(storageObjectUrl(metaObjectPath(storagePath)), fetchImpl, SHARD_RECENT_CACHE_TTL_MS, "meta", options.apiFallback === true),
      ...months.map((ym) => {
        const [year, month] = ym.split("-").map(Number);
        const monthStart = Date.UTC(year!, month! - 1, 1);
        const historical = monthStart < currentMonth;
        return getJson(storageObjectUrl(shardObjectPath(storagePath, ym)), fetchImpl,
          historical ? SHARD_HISTORY_CACHE_TTL_MS : SHARD_RECENT_CACHE_TTL_MS, "shard", options.apiFallback === true && monthStart <= currentMonth);
      }),
    ]);
    if (!isRecord(meta) || Object.keys(meta).length === 0 || meta.error) return null;
    const merged: Record<string, unknown> = {};
    for (let i = 0; i < months.length; i += 1) {
      const shard = shards[i];
      if (shard === undefined) {
        // A month that has not started yet simply has no observations; any other gap
        // means the shards may be incomplete, so the API decides.
        const [y, m] = months[i]!.split("-").map(Number);
        if (Date.UTC(y!, m! - 1, 1) > now) continue;
        return null;
      }
      if (!isRecord(shard) || !isRecord(shard.data)) return null;
      Object.assign(merged, shard.data);
    }
    const { data: _ignored, ...metaBase } = meta;
    void _ignored;
    return { ...metaBase, data: filterByTime(merged, fromMs, toMs) };
  } catch {
    return null;
  }
}

export function clearShardDirectCacheForTests(): void {
  caches = new WeakMap();
}
