import { EtagMismatch, PMTiles, SharedPromiseCache, type Header, type Protocol, type Source } from "pmtiles";
import { PublicPmtilesRangeSource } from "./public-pmtiles-range-source";

type HeaderResult = { ok: true } | { ok: false; detail: string };
type RetryWait = (milliseconds: number, signal?: AbortSignal) => Promise<void>;
const BACKOFF_MS = [300, 900];

function wait(milliseconds: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener("abort", abort); };
    const abort = () => { cleanup(); reject(signal?.reason ?? new DOMException("Aborted", "AbortError")); };
    const timer = setTimeout(() => { cleanup(); resolve(); }, milliseconds);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function temporaryRangeError(error: unknown): boolean {
  if (error instanceof EtagMismatch || !(error instanceof Error)) return false;
  if (/^Bad response code: (?:429|502|503|504)$/.test(error.message)) return true;
  return error.name === "NetworkError" || (error instanceof TypeError &&
    /^(?:failed to fetch|fetch failed|load failed|networkerror when attempting to fetch resource)\.?$/i.test(error.message));
}

/** All archive ranges share bounded retries; the complete header attempt retains its 15-second deadline. */
export class StartupHeaderSource extends PublicPmtilesRangeSource {
  constructor(url: string, private readonly waitForRetry: RetryWait = wait) { super(url); }

  override async getBytes(offset: number, length: number, signal?: AbortSignal, etag?: string) {
    const deadline = offset === 0 ? AbortSignal.timeout(15_000) : undefined;
    const requestSignal = deadline && signal ? AbortSignal.any([signal, deadline]) : deadline ?? signal;
    for (let attempt = 0; ; attempt++) {
      requestSignal?.throwIfAborted();
      try {
        return await super.getBytes(offset, length, requestSignal, etag);
      } catch (error) {
        requestSignal?.throwIfAborted();
        if (attempt >= BACKOFF_MS.length || !temporaryRangeError(error)) throw error;
        await this.waitForRetry(BACKOFF_MS[attempt], requestSignal);
      }
    }
  }
}

/** PMTiles 4 retains rejected directory/header promises; evict only the same failed entry. */
export class RecoveringSharedPromiseCache extends SharedPromiseCache {
  override async getHeader(source: Source) {
    const key = source.getKey();
    const pending = super.getHeader(source);
    const entry = this.cache.get(key);
    try { return await pending; }
    catch (error) { if (this.cache.get(key) === entry) this.cache.delete(key); throw error; }
  }

  override async getDirectory(source: Source, offset: number, length: number, header: Header) {
    const key = `${source.getKey()}|${header.etag || ""}|${offset}|${length}`;
    const pending = super.getDirectory(source, offset, length, header);
    const entry = this.cache.get(key);
    try { return await pending; }
    catch (error) { if (this.cache.get(key) === entry) this.cache.delete(key); throw error; }
  }

  override invalidate(source: Source): Promise<void> {
    const key = source.getKey();
    const existing = this.invalidations.get(key);
    if (existing) return existing;
    this.cache.delete(key);
    const pending = this.getHeader(source).then(() => {});
    const tracked: Promise<void> = pending.finally(() => {
      if (this.invalidations.get(key) === tracked) this.invalidations.delete(key);
    });
    this.invalidations.set(key, tracked);
    // PMTiles.getZxy starts invalidation without awaiting its return value.
    // Mark that exact returned promise handled while preserving its rejection
    // for callers which do await it; an async wrapper would create a new,
    // unhandled rejected promise for the fire-and-forget upstream caller.
    void tracked.catch(() => {});
    return tracked;
  }
}

/** Warm the same header/root cache that MapLibre's PMTiles protocol will consume. */
export function createPmtilesHeaderPrewarmer(protocol: Pick<Protocol, "get" | "add">, { waitForRetry = wait }: { waitForRetry?: RetryWait } = {}) {
  const attempts = new Map<string, Promise<HeaderResult>>();
  const createArchive = (url: string) => new PMTiles(new StartupHeaderSource(url, waitForRetry), new RecoveringSharedPromiseCache());
  return (url: string): Promise<HeaderResult> => {
    const existing = attempts.get(url);
    if (existing) return existing;

    const archive = protocol.get(url) ?? createArchive(url);
    protocol.add(archive);
    const attempt = archive.getHeader().then<HeaderResult, HeaderResult>(
      () => ({ ok: true }),
      (error: unknown) => {
        attempts.delete(url);
        if (protocol.get(url) === archive) protocol.add(createArchive(url));
        return { ok: false, detail: error instanceof Error ? error.message : String(error) };
      },
    );
    attempts.set(url, attempt);
    return attempt;
  };
}
