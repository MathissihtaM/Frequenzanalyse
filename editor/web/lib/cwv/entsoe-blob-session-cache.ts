/**
 * PR-CWV-4 (P0-2): session-scoped ENTSO-E blob cache for coordinated guest-dashboard batching.
 * Revert PR-CWV-4 by setting CWV_GUEST_DASHBOARD_BLOB_BATCH to false.
 */
export const CWV_GUEST_DASHBOARD_BLOB_BATCH = true;

import type { EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";

export type BlobSessionCacheKeyParts = {
  path: string;
  from?: string;
  to?: string;
  zone?: string;
};

export function blobSessionCacheKey(parts: BlobSessionCacheKeyParts): string {
  const zone = parts.zone ?? "DE_LU";
  return `${zone}::${parts.from ?? ""}::${parts.to ?? ""}::${parts.path}`;
}

export const BLOB_SESSION_CACHE_TTL_MS = 120_000;
const MAX_CACHE_ENTRIES = 128;
const sessionCache = new Map<string, { entry: EntsoeBlobFetchEntry; expiresAt: number }>();

export function getSessionCachedBlob(key: string): EntsoeBlobFetchEntry | undefined {
  const cached = sessionCache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    sessionCache.delete(key);
    return undefined;
  }
  return cached.entry;
}

export function setSessionCachedBlob(key: string, entry: EntsoeBlobFetchEntry): void {
  // A transient failure must be retried on the next visit, not cached for the
  // entire browser session. An empty successful response may be a temporarily
  // incomplete data window, so the next request must also go back to the source.
  sessionCache.delete(key);
  if (!entry.ok || !entry.json.data || Object.keys(entry.json.data).length === 0) return;
  sessionCache.set(key, { entry, expiresAt: Date.now() + BLOB_SESSION_CACHE_TTL_MS });
  while (sessionCache.size > MAX_CACHE_ENTRIES) {
    sessionCache.delete(sessionCache.keys().next().value!);
  }
}

export function getSessionCachedBlobs(
  paths: string[],
  options: { from?: string; to?: string; zone?: string },
): EntsoeBlobFetchEntry[] | null {
  const entries: EntsoeBlobFetchEntry[] = [];
  for (const path of paths) {
    const key = blobSessionCacheKey({ path, ...options });
    const exact = getSessionCachedBlob(key);
    const hit =
      exact ??
      [...sessionCache.keys()].flatMap((candidateKey) => {
        const entry = getSessionCachedBlob(candidateKey);
        if (!entry) return [];
        const [zone, from, to, ...pathParts] = candidateKey.split("::");
        const candidatePath = pathParts.join("::");
        const matches = (
          zone === (options.zone ?? "DE_LU") &&
          candidatePath === path &&
          !!from &&
          !!to &&
          !!options.from &&
          !!options.to &&
          from <= options.from &&
          to >= options.to
        );
        return matches ? [entry] : [];
      })[0];
    if (!hit) return null;
    entries.push(hit);
  }
  return entries;
}

export function storeSessionCachedBlobs(
  entries: EntsoeBlobFetchEntry[],
  options: { from?: string; to?: string; zone?: string },
): void {
  for (const entry of entries) {
    const key = blobSessionCacheKey({ path: entry.path, ...options, zone: entry.zone ?? options.zone });
    setSessionCachedBlob(key, entry);
  }
}

/** Test helper — not used in production paths. */
export function clearSessionBlobCacheForTests(): void {
  sessionCache.clear();
}
