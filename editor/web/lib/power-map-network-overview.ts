import type { VectorSourceSpecification } from "maplibre-gl";
import type { Protocol } from "pmtiles";
import networkOverrides from "./map-network-overrides.json";
import { createPowerMapNetworkTileProtocol, type PowerNetworkChildLoader } from "./power-map-network-zoom-tiles";

type TileLoader = Protocol["tilev4"];
const RELEASE_ID = networkOverrides.release_id;
const ARCHIVE_PATH = `/releases/${RELEASE_ID}/power.pmtiles`;
const MAX_ATTEMPTS = 24;
const RETRY_BUDGET_MS = 60_000;
const MAX_RETRY_DELAY_MS = 3000;

function pinnedArchive(tileUrl: string): URL | null {
  if (tileUrl !== tileUrl.trim() || tileUrl.includes("?") || tileUrl.includes("#")) return null;
  try {
    const archive = new URL(tileUrl);
    if (!["http:", "https:"].includes(archive.protocol) || archive.username || archive.password
      || archive.search || archive.hash || archive.pathname !== ARCHIVE_PATH) return null;
    return archive;
  } catch {
    return null;
  }
}

/** Only the frozen export needs an auxiliary network source at zoom 8 and 9. */
export function networkOverviewSource(tileUrl: string): VectorSourceSpecification | null {
  if (!pinnedArchive(tileUrl)) return null;
  return {
    type: "vector",
    tiles: [`power-network://${tileUrl}/{z}/{x}/{y}`],
    minzoom: 8,
    maxzoom: 9,
  };
}

function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Network tile request aborted", "AbortError");
}

function waitForRetry(milliseconds: number, signal: AbortSignal): Promise<void> {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Network tile request aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

function retryDelay(response: Response, attempt: number): number {
  const backoff = Math.min(MAX_RETRY_DELAY_MS, 100 * 2 ** attempt);
  const header = response.headers.get("Retry-After");
  if (header !== null && header.trim() !== "") {
    const seconds = Number(header);
    const milliseconds = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
    if (Number.isFinite(milliseconds)) return Math.min(MAX_RETRY_DELAY_MS, Math.max(backoff, milliseconds));
  }
  return backoff;
}

/** Load the small network-only endpoint without blocking or fetching main-map tiles. */
export function createPowerMapNetworkOverviewProtocol(protocol: Protocol, {
  fetch: fetchTile = globalThis.fetch,
  now = () => performance.now(),
  waitForRetry: retryWait = waitForRetry,
}: {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  waitForRetry?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
} = {}): TileLoader {
  const handlers = new Map<string, TileLoader>();
  return async (params, abortController) => {
    const match = /^power-network:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(params.url);
    const archive = match ? pinnedArchive(match[1]) : null;
    const [z, x, y] = match ? match.slice(2).map(Number) : [];
    if ((params.type !== undefined && params.type !== "arrayBuffer")
      || !archive || ![z, x, y].every(Number.isSafeInteger)
      || (z !== 8 && z !== 9) || x >= 2 ** z || y >= 2 ** z) {
      throw new Error("Unsupported or unpinned power-network tile request");
    }
    checkAbort(abortController.signal);
    let handler = handlers.get(archive.href);
    if (!handler) {
      const readChild: PowerNetworkChildLoader = async (childZ, childX, childY, signal) => {
        const url = `${archive.origin}/releases/${RELEASE_ID}/network-tiles/${childZ}/${childX}/${childY}.pbf`;
        checkAbort(signal);
        const deadline = now() + RETRY_BUDGET_MS;
        const requestController = new AbortController();
        const abortRequest = () => requestController.abort();
        signal.addEventListener("abort", abortRequest, { once: true });
        let expired = false;
        const watchdog = setTimeout(() => {
          expired = true;
          abortRequest();
        }, RETRY_BUDGET_MS);
        const timeoutError = () => new Error("Network tile request exceeded its 60-second retry deadline");
        const checkBudget = () => {
          checkAbort(signal);
          if (expired || now() >= deadline) {
            expired = true;
            abortRequest();
            throw timeoutError();
          }
        };
        try {
          for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            checkBudget();
            const response = await fetchTile(url, { credentials: "omit", signal: requestController.signal, redirect: "error" });
            checkBudget();
            if (response.ok) {
              const data = await response.arrayBuffer();
              checkBudget();
              return { data };
            }
            await response.body?.cancel();
            if (![429, 503].includes(response.status) || attempt === MAX_ATTEMPTS - 1) {
              throw new Error(`Network tile request failed with HTTP ${response.status}`);
            }
            checkBudget();
            await retryWait(Math.min(retryDelay(response, attempt), deadline - now()), requestController.signal);
          }
          throw new Error("Network tile retry limit reached");
        } catch (error) {
          abortRequest();
          checkAbort(signal);
          if (expired || now() >= deadline) throw timeoutError();
          throw error;
        } finally {
          clearTimeout(watchdog);
          signal.removeEventListener("abort", abortRequest);
        }
      };
      // MapLibre transfers and detaches every response buffer, including empty
      // ones. Each response must own its buffer rather than share a sentinel.
      handler = createPowerMapNetworkTileProtocol(protocol, async () => ({ data: new Uint8Array() }), { readChild, overview: true });
      handlers.set(archive.href, handler);
    }
    return handler({ ...params, url: `pmtiles://${archive.href}/${z}/${x}/${y}` }, abortController);
  };
}
