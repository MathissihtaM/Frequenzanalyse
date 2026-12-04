import { getGridDataBaseUrl } from "./grid-data";
import { fetchGridFirestorePayload, getGridFirestoreProjectId } from "./grid-firestore-details";

type ObjectValue = Record<string, unknown>;
const INDEX_IDS = ["jao_index_202603_v3", "jao_index_202603_v2", "jao_index_202603_v1"] as const;
type IndexId = typeof INDEX_IDS[number];
export type GridJaoIndex = {
  canonical_id: IndexId; schema_version: 1; release_id: string;
  profile_version?: "202603_v1";
  model_reference: string; source_url: string; by_entity: Record<string, string[]>;
  relations?: Record<string, Record<string, { role: "model_branch" | "model_branch_segment" | "device" | "station_device" | "station_connection" | "source_identity"; method: string }>>;
};
export type GridJaoProfile = {
  canonical_id: string; schema_version: 1; release_id: string; profile_id: string;
  entity_type: "line" | "cable" | "transformer"; name: string; model_reference: string;
  eic?: string | null; operator?: string | null; country?: string | null;
  properties: ObjectValue; rating_modes?: string[]; pst?: ObjectValue | null;
  seasonal_context?: ObjectValue | null; raw?: ObjectValue; source?: ObjectValue;
  evidence?: ObjectValue; comment?: string | null;
  related_observations?: ObjectValue[];
};
export type GridJaoDetails = { canonical_id: string; index: GridJaoIndex; profiles: GridJaoProfile[]; total_profiles: number; offset: number };
type ReadDocument = (id: string, release: string, signal: AbortSignal) => Promise<unknown>;
const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/;
const ENTITY = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/;
const PROFILE = /^jao_202603_v1_[a-f0-9]{32}$/;
const object = (value: unknown): value is ObjectValue => value !== null && typeof value === "object" && !Array.isArray(value);
const invalid = (part: string): never => { throw new Error(`grid_jao_invalid_${part}`); };

export function gridJaoFeatureEligible(properties: Record<string, unknown> | undefined): boolean {
  const type = properties?.entity_type === "aggregate" ? properties.legacy_entity_type : properties?.entity_type;
  return typeof type === "string" && ["line", "cable", "transformer", "substation"].includes(type);
}

export function gridJaoSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function parseGridJaoIndex(value: unknown, release: string, expectedId?: IndexId): GridJaoIndex {
  if (!object(value) || !INDEX_IDS.some(id => value.canonical_id === id) || (expectedId !== undefined && value.canonical_id !== expectedId) || value.schema_version !== 1 || value.release_id !== release ||
      typeof value.model_reference !== "string" || typeof value.source_url !== "string" || !object(value.by_entity)) return invalid("index");
  // Every immutable index refers to the original, unchanged profile documents.
  if (value.profile_version !== undefined && value.profile_version !== "202603_v1") return invalid("profile_version");
  if (value.supplement_version !== undefined && value.canonical_id !== `jao_index_${value.supplement_version}`) return invalid("index_version");
  const entries = Object.entries(value.by_entity);
  if (entries.length > 100_000) return invalid("index_size");
  for (const [id, profiles] of entries) {
    if (!ENTITY.test(id) || !Array.isArray(profiles) || profiles.length > 128 ||
        profiles.some(profile => typeof profile !== "string" || !PROFILE.test(profile)) || new Set(profiles).size !== profiles.length) return invalid("index_link");
  }
  if (value.relations !== undefined) {
    if (!object(value.relations)) return invalid("relations");
    for (const [entityId, relations] of Object.entries(value.relations)) {
      if (!Object.hasOwn(value.by_entity, entityId) || !object(relations)) return invalid("relations");
      for (const [profileId, relation] of Object.entries(relations)) {
        if (!(value.by_entity[entityId] as string[]).includes(profileId) || !object(relation) || typeof relation.method !== "string" ||
            !["model_branch", "model_branch_segment", "device", "station_device", "station_connection", "source_identity"].includes(String(relation.role))) return invalid("relation");
      }
    }
  }
  return value as GridJaoIndex;
}

export function parseGridJaoProfile(value: unknown, id: string, release: string): GridJaoProfile {
  if (!PROFILE.test(id) || !object(value) || value.canonical_id !== id || value.schema_version !== 1 || value.release_id !== release ||
      typeof value.profile_id !== "string" || !value.profile_id || typeof value.name !== "string" || typeof value.model_reference !== "string" ||
      !["line", "cable", "transformer"].includes(String(value.entity_type)) || !object(value.properties)) return invalid("profile");
  if (value.supplement_version !== undefined && value.supplement_version !== "202603_v1") return invalid("profile_version");
  for (const field of ["eic", "operator", "country", "comment"] as const) {
    if (value[field] != null && typeof value[field] !== "string") return invalid("profile_text");
  }
  for (const field of ["pst", "seasonal_context", "raw", "source", "evidence"] as const) {
    if (value[field] != null && !object(value[field])) return invalid("profile_object");
  }
  if (value.rating_modes !== undefined && (!Array.isArray(value.rating_modes) || value.rating_modes.some(mode => typeof mode !== "string"))) return invalid("rating_modes");
  if (value.related_observations !== undefined && (!Array.isArray(value.related_observations) || value.related_observations.some(item => !object(item)))) return invalid("related_observations");
  return value as GridJaoProfile;
}

async function readDocument(id: string, release: string, signal: AbortSignal): Promise<unknown> {
  if (getGridFirestoreProjectId()) return (await fetchGridFirestorePayload(id, release, signal, true)).value;
  const base = getGridDataBaseUrl();
  if (!base) throw new Error("grid_jao_http_404");
  // The static companion documents share the frozen map release, never its tiles.
  const response = await fetch(`${base}/entities/${encodeURIComponent(id)}.json?${new URLSearchParams({ release })}`,
    { signal, credentials: "omit", cache: "no-cache" });
  if (!response.ok) throw new Error(`grid_jao_http_${response.status}`);
  return response.json();
}

function subscribe<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener("abort", abort); reject(signal.reason ?? new DOMException("Aborted", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    promise.then(value => { signal.removeEventListener("abort", abort); resolve(value); }, error => { signal.removeEventListener("abort", abort); reject(error); });
  });
}

type CacheEntry<T> = { promise: Promise<T>; expires: number };
/** Shared reads survive one closed popup; callers stop receiving results immediately. */
export function createGridJaoLoader({ read = readDocument, now = Date.now, retryDelayMs = 300, timeoutMs = 15_000 }:
  { read?: ReadDocument; now?: () => number; retryDelayMs?: number; timeoutMs?: number } = {}) {
  const indexes = new Map<string, CacheEntry<GridJaoIndex | null>>();
  const profiles = new Map<string, CacheEntry<GridJaoProfile>>();
  let activeReads = 0;
  const queuedReads: (() => void)[] = [];
  async function readBounded(id: string, release: string) {
    await new Promise<void>(resolve => {
      const start = () => { activeReads++; resolve(); };
      if (activeReads < 4) start(); else queuedReads.push(start);
    });
    try { return await read(id, release, AbortSignal.timeout(timeoutMs)); }
    finally { activeReads--; queuedReads.shift()?.(); }
  }
  async function readWithRetry(id: string, release: string) {
    for (let attempt = 0; ; attempt++) {
      try { return await readBounded(id, release); }
      catch (error) {
        const retryable = error instanceof TypeError || (error instanceof Error && /http_(?:408|429|5\d\d)$/.test(error.message));
        if (attempt || !retryable) throw error;
        await new Promise(resolve => setTimeout(resolve, retryDelayMs));
      }
    }
  }
  function cached<T>(cache: Map<string, CacheEntry<T>>, key: string, load: () => Promise<T>, maximum: number): Promise<T> {
    const existing = cache.get(key);
    if (existing && existing.expires > now()) return existing.promise;
    const entry: CacheEntry<T> = { promise: Promise.resolve().then(load), expires: Infinity };
    cache.delete(key); cache.set(key, entry);
    while (cache.size > maximum) cache.delete(cache.keys().next().value!);
    entry.promise = entry.promise.then(value => {
      // An additive supplement can appear later; absence is not cached forever.
      if (value === null) entry.expires = now() + 60_000;
      return value;
    }, error => { if (cache.get(key) === entry) cache.delete(key); throw error; });
    return entry.promise;
  }
  return async (canonicalId: string, release: string | undefined, signal?: AbortSignal,
    page: { offset?: number; limit?: number } = {}): Promise<GridJaoDetails | null> => {
    signal?.throwIfAborted();
    if (!release || !RELEASE.test(release) || !ENTITY.test(canonicalId)) return null;
    const offset = page.offset ?? 0, limit = page.limit ?? 8;
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 32) return invalid("page");
    let index: GridJaoIndex | null = null;
    for (const id of INDEX_IDS) {
      signal?.throwIfAborted();
      index = await subscribe(cached(indexes, `${release}:${id}`, async () => {
        try { return parseGridJaoIndex(await readWithRetry(id, release), release, id); }
        catch (error) { if (error instanceof Error && /http_404$/.test(error.message)) return null; throw error; }
      }, 8), signal);
      if (index) break;
    }
    if (!index || !Object.hasOwn(index.by_entity, canonicalId) || !index.by_entity[canonicalId].length) return null;
    const allIds = index.by_entity[canonicalId], ids = allIds.slice(offset, offset + limit), loaded = new Array<GridJaoProfile>(ids.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, ids.length) }, async () => {
      while (next < ids.length) {
        signal?.throwIfAborted();
        const offset = next++, id = ids[offset];
        loaded[offset] = await subscribe(cached(profiles, `${release}:${id}`, async () => {
          const profile = parseGridJaoProfile(await readWithRetry(id, release), id, release);
          if (profile.model_reference !== index.model_reference) return invalid("model_reference");
          return profile;
        }, 256), signal);
      }
    }));
    signal?.throwIfAborted();
    return { canonical_id: canonicalId, index, profiles: loaded, total_profiles: allIds.length, offset };
  };
}

export const fetchGridJaoDetails = createGridJaoLoader();
