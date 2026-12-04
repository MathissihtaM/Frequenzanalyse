import {
  CWV_GUEST_DASHBOARD_BLOB_BATCH,
  getSessionCachedBlobs,
  storeSessionCachedBlobs,
} from "@/lib/cwv/entsoe-blob-session-cache";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { fetchScalarViaShards, storageObjectUrl, SHARD_DIRECT_MAX_MONTHS, utcMonthsSpanned } from "@/lib/entsoe-shard-direct";
import { ENTSOE_MAX_LOOKAHEAD_MS } from "@/lib/time-units";
import { zoneBlobPath } from "@/lib/zone-blob-path";

type PendingBlobBatch = {
  paths: Set<string>;
  from: string;
  to: string;
  zone?: string;
  promise: Promise<EntsoeBlobFetchEntry[]>;
};

const pendingBlobBatches: PendingBlobBatch[] = [];

function pendingSuperset(
  paths: string[],
  options: { from?: string; to?: string; zone?: string },
): PendingBlobBatch | undefined {
  const { from, to } = options;
  if (!from || !to) return undefined;
  return pendingBlobBatches.find(
    (batch) =>
      batch.from <= from &&
      batch.to >= to &&
      batch.zone === options.zone &&
      paths.every((path) => batch.paths.has(path)),
  );
}

function selectEntries(
  entries: EntsoeBlobFetchEntry[],
  paths: string[],
): EntsoeBlobFetchEntry[] {
  const wanted = new Set(paths);
  return entries.filter((entry) => wanted.has(entry.path));
}

export type EntsoeBlobFetchEntry = {
  path: string;
  ok: boolean;
  status: number;
  json: EntsoeScalarSeriesDoc & { error?: string };
  /** Bidding zone this entry was fetched for (set by zone-aware batch fetch). */
  zone?: string;
};

/** Lookup key for zone-scoped blob results (same path, different zones). */
export function entsoeBlobEntryKey(zone: string | undefined, path: string): string {
  return zone ? `${zone}:${path}` : path;
}

export type FetchEntsoeBlobsOptions = {
  /** Structured documents (e.g. outages) are fetched once, without scalar-history shards. */
  fullDocument?: boolean;
  /** Cancels a structured document load when its panel closes. */
  documentSignal?: AbortSignal;
  /** ISO-8601 UTC; omit both to load full history via month shards (see `fetchEntsoeBlobs`). */
  from?: string;
  to?: string;
  /** ENTSO-E bidding zone (DE_LU default). */
  zone?: string;
  /** Called as each history chunk is merged (for progressive charts). */
  onProgress?: (entries: EntsoeBlobFetchEntry[]) => void;
};

/** Earliest DE-LU ENTSO-E backfill (entsoe README). */
export const ENTSOE_HISTORY_START_ISO = "2015-10-01T00:00:00.000Z";

/** Must stay ≤ `entsoe_api` `_MAX_MONTHLY_SHARD_SPAN` (36). */
const MAX_SHARD_MONTHS = 36;

function utcMonthStart(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function addUtcMonths(ms: number, months: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1);
}

function* iterTimeChunks(
  startMs: number,
  endMs: number,
  maxMonths: number,
): Generator<{ from: string; to: string }> {
  let cur = utcMonthStart(startMs);
  while (cur < endMs) {
    const next = addUtcMonths(cur, maxMonths);
    const chunkEnd = Math.min(next, endMs);
    yield {
      from: new Date(cur).toISOString(),
      to: new Date(chunkEnd).toISOString(),
    };
    cur = chunkEnd;
  }
}

function mergeScalarData(
  a: EntsoeScalarSeriesDoc["data"] | undefined,
  b: EntsoeScalarSeriesDoc["data"] | undefined,
): EntsoeScalarSeriesDoc["data"] {
  if (
    a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    b &&
    typeof b === "object" &&
    !Array.isArray(b)
  ) {
    return { ...a, ...b };
  }
  return (b ?? a ?? {}) as EntsoeScalarSeriesDoc["data"];
}

function latestIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function mergeBlobEntries(
  prev: EntsoeBlobFetchEntry | undefined,
  next: EntsoeBlobFetchEntry,
): EntsoeBlobFetchEntry {
  if (!prev) return next;
  if (!next.ok) return prev.ok ? prev : next;
  if (!prev.ok) return next;
  return {
    path: next.path,
    ok: true,
    status: 200,
    json: {
      ...prev.json,
      ...next.json,
      data: mergeScalarData(prev.json.data, next.json.data),
      updatedAt: latestIso(prev.json.updatedAt, next.json.updatedAt),
    },
  };
}

function entriesFromMergedMap(
  uniq: string[],
  merged: Map<string, EntsoeBlobFetchEntry>,
): EntsoeBlobFetchEntry[] {
  return uniq.map(
    (path) =>
      merged.get(path) ?? {
        path,
        ok: false,
        status: 404,
        json: { error: "not_found" },
      },
  );
}

function entsoeBlobsBatchUrl(paths: string[], options: { from?: string; to?: string; zone?: string }): URL {
  const direct = process.env.ENTSOE_API_BASE_URL?.trim();
  const u =
    typeof window === "undefined" && direct
      ? new URL(`${direct.replace(/\/$/, "")}/blobs`)
      : new URL(
          "/api/entsoe/blobs",
          typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "http://localhost:3000",
        );
  for (const p of paths) u.searchParams.append("path", zoneBlobPath(p, options.zone));
  if (options.from) u.searchParams.set("from", options.from);
  if (options.to) u.searchParams.set("to", options.to);
  if (options.zone) u.searchParams.set("zone", options.zone);
  return u;
}

/**
 * Shards win for chart-sized requests (few series, no cold start, gzip). Large overview
 * batches stay one API request: whole month files for hundreds of series would be bigger.
 */
const SHARD_DIRECT_MAX_PATHS = 12;

function shardDirectApplicable(options: { from?: string; to?: string }, pathCount: number): boolean {
  if (typeof window === "undefined" || !options.from || !options.to || pathCount > SHARD_DIRECT_MAX_PATHS) return false;
  const months = utcMonthsSpanned(Date.parse(options.from), Date.parse(options.to)).length;
  return months > 0 && months <= SHARD_DIRECT_MAX_MONTHS;
}

/** Windowed scalar series from Storage month shards; missing ones go to the API. */
async function fetchViaShardsFirst(
  uniq: string[],
  options: { from?: string; to?: string; zone?: string },
): Promise<Map<string, EntsoeBlobFetchEntry>> {
  const direct = new Map<string, EntsoeBlobFetchEntry>();
  const { from, to } = options;
  if (typeof window === "undefined" || !from || !to) return direct;
  const docs = await Promise.all(uniq.map((path) => {
    let storagePath: string;
    try { storagePath = zoneBlobPath(path, options.zone); } catch { return Promise.resolve(null); }
    return fetchScalarViaShards(storagePath, from, to, { apiFallback: true });
  }));
  docs.forEach((doc, index) => {
    if (doc) direct.set(uniq[index]!, { path: uniq[index]!, ok: true, status: 200, json: doc as EntsoeBlobFetchEntry["json"] });
  });
  return direct;
}

async function fetchEntsoeBlobsBatch(
  paths: string[],
  options: { from?: string; to?: string; zone?: string },
): Promise<EntsoeBlobFetchEntry[]> {
  const all = [...new Set(paths.filter(Boolean))];
  if (all.length === 0) return [];
  // Decide synchronously so callers that only need the API keep issuing it immediately.
  if (!shardDirectApplicable(options, all.length)) return fetchEntsoeBlobsBatchApi(all, options);
  const direct = await fetchViaShardsFirst(all, options);
  if (direct.size === all.length) return all.map((path) => direct.get(path)!);
  const fromApi = await fetchEntsoeBlobsBatchApi(all.filter((path) => !direct.has(path)), options);
  const byPath = new Map(fromApi.map((entry) => [entry.path, entry]));
  return all.map((path) => direct.get(path) ?? byPath.get(path)!);
}

async function fetchSingleBlob(path: string, options: { from?: string; to?: string; zone?: string }, signal?: AbortSignal): Promise<EntsoeBlobFetchEntry> {
  const url = entsoeBlobsBatchUrl([path], options);
  url.pathname = url.pathname.replace(/\/blobs$/, "/blob");
  const timeout = AbortSignal.timeout(30_000);
  try {
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    const json = await response.json() as EntsoeBlobFetchEntry["json"];
    return { path, ok: response.ok, status: response.status, json };
  } catch {
    return { path, ok: false, status: 502, json: { error: "upstream_unreachable" } };
  }
}

async function fetchEntsoeBlobsBatchApi(
  paths: string[],
  options: { from?: string; to?: string; zone?: string },
): Promise<EntsoeBlobFetchEntry[]> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (uniq.length === 0) return [];

  const u = entsoeBlobsBatchUrl(uniq, options);
  try {
    const res = await fetch(u, { method: "GET", signal: AbortSignal.timeout(30_000) });
    const payload = await res.json() as { results?: Array<{ path: string; status: number; json: EntsoeBlobFetchEntry["json"] }> };
    if (res.ok && Array.isArray(payload?.results)) {
      return uniq.map((path) => {
        const row = payload.results!.find((r) => r.path === path || r.path === zoneBlobPath(path, options.zone));
        return row ? { path, ok: row.status >= 200 && row.status < 300, status: row.status, json: row.json }
          : { path, ok: false, status: 502, json: { error: "missing_batch_result" } };
      });
    }
  } catch { /* A broken batch must not hide every healthy series. */ }

  const entries: EntsoeBlobFetchEntry[] = new Array(uniq.length);
  let next = 0;
  async function worker() {
    while (next < uniq.length) {
      const index = next++;
      const path = uniq[index]!;
      entries[index] = await fetchSingleBlob(path, options);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, uniq.length) }, worker));
  return entries;
}

async function fetchEntsoeBlobsFullHistory(
  paths: string[],
  onProgress?: (entries: EntsoeBlobFetchEntry[]) => void,
  zone?: string,
): Promise<EntsoeBlobFetchEntry[]> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (uniq.length === 0) return [];

  const startMs = Date.parse(ENTSOE_HISTORY_START_ISO);
  const endMs = Date.now() + ENTSOE_MAX_LOOKAHEAD_MS;
  const chunks = [...iterTimeChunks(startMs, endMs, MAX_SHARD_MONTHS)];
  const merged = new Map<string, EntsoeBlobFetchEntry>();

  const emit = () => onProgress?.(entriesFromMergedMap(uniq, merged));

  /** Serialize merges; fetch chunks in parallel. */
  let mergeChain = Promise.resolve();
  await Promise.all(
    chunks.map((chunk) =>
      fetchEntsoeBlobsBatch(uniq, { ...chunk, zone }).then((batch) => {
        mergeChain = mergeChain.then(() => {
          for (const entry of batch) {
            merged.set(entry.path, mergeBlobEntries(merged.get(entry.path), entry));
          }
          emit();
        });
      }),
    ),
  );
  await mergeChain;

  return entriesFromMergedMap(uniq, merged);
}

/** 5-minute grid: rolling windows computed from `Date.now()` otherwise differ per call. */
const RANGE_QUANTUM_MS = 5 * 60_000;

export function quantizeRange(from?: string, to?: string): { from?: string; to?: string } {
  if (!from || !to) return { from, to };
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { from, to };
  return {
    from: new Date(Math.floor(a / RANGE_QUANTUM_MS) * RANGE_QUANTUM_MS).toISOString(),
    to: new Date(Math.ceil(b / RANGE_QUANTUM_MS) * RANGE_QUANTUM_MS).toISOString(),
  };
}

/**
 * Loads one or more Storage blobs via the Next.js proxy in a single HTTP round-trip.
 * Upstream Cloud Function requests run in parallel on the server.
 * Pass `from`/`to` to limit the scalar `data` map before transfer (entsoe_api /blob).
 * Omitting both loads the full history in ≤36-month shards (parallel requests).
 */
export async function fetchEntsoeBlobs(
  paths: string[],
  options?: FetchEntsoeBlobsOptions,
): Promise<EntsoeBlobFetchEntry[]> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (uniq.length === 0) return [];

  const quantized = quantizeRange(options?.from, options?.to);
  const rangeOpts = { from: quantized.from, to: quantized.to, zone: options?.zone };

  if (options?.fullDocument) {
    const direct = new Map<string, EntsoeBlobFetchEntry>();
    await Promise.all(uniq.map(async (path) => {
      const storagePath = zoneBlobPath(path, options.zone);
      if (!/^generation\/outages\/(production_units|generation_units|withdrawn_generation_units)\.json$/.test(storagePath)) return;
      const folder = storagePath.slice(0, -5);
      const filename = storagePath.slice(storagePath.lastIndexOf("/") + 1);
      try {
        const timeout = AbortSignal.timeout(45_000);
        const signal = options.documentSignal ? AbortSignal.any([options.documentSignal, timeout]) : timeout;
        const response = await fetch(storageObjectUrl(`data/${folder}/${filename}`), { signal });
        if (!response.ok) throw new Error(String(response.status));
        const json = await response.json() as EntsoeBlobFetchEntry["json"];
        if (!json?.data || typeof json.data !== "object" || Array.isArray(json.data)) throw new Error("invalid_outages");
        direct.set(path, { path, ok: true, status: 200, json });
      } catch {
        const failed = options.documentSignal?.aborted
          ? { path, ok: false, status: 499, json: { error: "aborted" } }
          : await fetchSingleBlob(path, { zone: options.zone }, options.documentSignal);
        direct.set(path, failed);
      }
    }));
    const remaining = uniq.filter((path) => !direct.has(path));
    for (const entry of await fetchEntsoeBlobsBatchApi(remaining, { zone: options.zone })) direct.set(entry.path, entry);
    return uniq.map((path) => direct.get(path)!);
  }

  if (!options?.from && !options?.to) {
    return fetchEntsoeBlobsFullHistory(uniq, options?.onProgress, options?.zone);
  }

  const reusable = new Map<string, EntsoeBlobFetchEntry>();
  const waiting = new Map<PendingBlobBatch, string[]>();
  const missing: string[] = [];
  for (const path of uniq) {
    const cached = CWV_GUEST_DASHBOARD_BLOB_BATCH && options?.from && options?.to
      ? getSessionCachedBlobs([path], rangeOpts)?.[0]
      : undefined;
    if (cached) {
      reusable.set(path, cached);
      continue;
    }
    const pending = pendingSuperset([path], rangeOpts);
    if (pending) {
      const subset = waiting.get(pending) ?? [];
      subset.push(path);
      waiting.set(pending, subset);
    } else {
      missing.push(path);
    }
  }

  // A deferred widget can share only some of the hero's series. Reuse those
  // cached/in-flight blobs and fetch its additional series without downloading
  // the healthy shared data again.
  const promise = fetchEntsoeBlobsBatch(missing, rangeOpts);
  const batch: PendingBlobBatch | null =
    missing.length > 0 && rangeOpts.from && rangeOpts.to
      ? {
          paths: new Set(missing),
          from: rangeOpts.from,
          to: rangeOpts.to,
          zone: rangeOpts.zone,
          promise,
        }
      : null;
  if (batch) pendingBlobBatches.push(batch);

  try {
    const [entries, ...shared] = await Promise.all([
      promise,
      ...[...waiting].map(async ([pending, subset]) => selectEntries(await pending.promise, subset)),
    ]);
    if (CWV_GUEST_DASHBOARD_BLOB_BATCH && options?.from && options?.to) {
      storeSessionCachedBlobs(entries, rangeOpts);
    }
    for (const entry of [...entries, ...shared.flat()]) reusable.set(entry.path, entry);
    return uniq.map((path) => reusable.get(path)!);
  } finally {
    if (batch) {
      const index = pendingBlobBatches.indexOf(batch);
      if (index >= 0) pendingBlobBatches.splice(index, 1);
    }
  }
}
