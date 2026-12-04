import { FetchSource, type RangeResponse } from "pmtiles";

// Fixed slots bound disk use across archives, releases and concurrent tabs.
// A collision evicts an entry. The complete identity must match before reuse.
const SLOTS = 16;
const MAX_BYTES = 6 * 1024 * 1024;

export class PublicPmtilesRangeSource extends FetchSource {
  private readonly publicArchive: boolean;
  private rangeCache?: Promise<Cache>;
  private validatedVersion?: string;
  private validatedAt = 0;

  constructor(url: string) {
    super(url);
    this.publicArchive = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[\w.-]+\/o\/tiles%2F[\w.-]+\.pmtiles\?alt=media$/i.test(url);
  }

  override async getBytes(offset: number, length: number, signal?: AbortSignal, etag?: string): Promise<RangeResponse> {
    // PMTiles supplies the current header's strong ETag for directory/tile reads.
    // Header reads always go through the library's normal range validation.
    if (!this.publicArchive || typeof caches === "undefined") return super.getBytes(offset, length, signal, etag);
    if (!etag || this.validatedVersion !== etag || Date.now() - this.validatedAt >= 60_000 ||
        offset === 0 || length < 64 * 1024 || length > MAX_BYTES) {
      // Long-lived maps also recheck the origin. A version mismatch follows
      // PMTiles' native invalidation/retry path before cached bytes are used.
      const response = await super.getBytes(offset, length, signal, etag);
      this.validatedVersion = /\bno-store\b/i.test(response.cacheControl ?? "") ? undefined : response.etag;
      this.validatedAt = Date.now();
      return response;
    }
    const identity = JSON.stringify([this.url, etag, offset, length]);
    let hash = 2166136261;
    for (let i = 0; i < identity.length; i++) hash = Math.imul(hash ^ identity.charCodeAt(i), 16777619);
    const slot = new URL("/__pmtiles_range__/" + ((hash >>> 16) % SLOTS), location.origin).href;
    let cache: Cache | undefined;
    try {
      this.rangeCache ??= caches.open("powermonitor-public-pmtiles-v1");
      cache = await this.rangeCache;
      const hit = await cache.match(slot);
      if (hit?.headers.get("x-range-key") === identity) {
        const data = await hit.arrayBuffer();
        signal?.throwIfAborted();
        if (data.byteLength === length) {
          return {
            data, etag,
            cacheControl: hit.headers.get("cache-control") ?? undefined,
            expires: hit.headers.get("expires") ?? undefined,
          };
        }
      }
    } catch {
      // Browser storage can be unavailable in private browsing or under quota pressure.
      signal?.throwIfAborted();
    }
    signal?.throwIfAborted();
    const result = await super.getBytes(offset, length, signal, etag);
    if (cache && result.etag === etag && result.data.byteLength === length && !/\bno-store\b/i.test(result.cacheControl ?? "")) {
      const headers = new Headers({ "x-range-key": identity });
      if (result.cacheControl) headers.set("cache-control", result.cacheControl);
      if (result.expires) headers.set("expires", result.expires);
      void cache.put(slot, new Response(result.data, { headers })).catch(() => {});
    }
    return result;
  }
}
