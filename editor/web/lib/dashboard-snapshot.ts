/**
 * First-paint data for the public dashboard: one gzip file per zone in a public EU
 * bucket, written every 15 minutes by the `dashboard_snapshots` function with the same
 * loader as `/api/entsoe/blobs`. The page still asks the API right after, so these files
 * only decide how fast the first numbers appear, never what is shown in the end.
 *
 * `DashboardEarlyData` starts both downloads through an async bootstrap; the loaders
 * below reuse those requests.
 */
import type { EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import { filterByTime } from "@/lib/entsoe-shard-direct";
import { seriesPointsFromDoc } from "@/lib/entsoe-series";
import { MS_HOUR } from "@/lib/time-units";

export const DASHBOARD_SNAPSHOT_BASE = "https://storage.googleapis.com/entsomonitor-dashboard-euw3/v1";
/** Files are rebuilt every 15 minutes; an older one means the builder stopped. */
export const DASHBOARD_SNAPSHOT_MAX_AGE_MS = 45 * 60_000;
const SNAPSHOT_TIMEOUT_MS = 4000;

type SeriesData = Record<string, unknown>;

export type DashboardSnapshot = {
  v: 1;
  zone: string;
  builtAt: string;
  from: string;
  to: string;
  /** Logical blob path (`generation/actual/B16.json`) → API `data` map. */
  series: Record<string, SeriesData>;
  /** Paths the API answers with 404 (series not published for this zone). */
  absent: string[];
};

export type DashboardPrices = {
  v: 1;
  builtAt: string;
  from: string;
  to: string;
  /** Zone → day-ahead price `data` map around the build time. */
  zones: Record<string, SeriesData>;
};

export type DashboardEarlyData = {
  zone?: Promise<string>;
  country?: Promise<unknown>;
  snap?: Promise<unknown>;
  prices?: Promise<unknown>;
};

declare global {
  interface Window {
    __pmDash?: DashboardEarlyData;
  }
}

function early(): DashboardEarlyData | undefined {
  return typeof window === "undefined" ? undefined : window.__pmDash;
}

/** A consumer can win the race with the async asset; let the asset reuse that work. */
function sharedEarlyData(): DashboardEarlyData | undefined {
  if (typeof window === "undefined") return undefined;
  return window.__pmDash ??= {};
}

/** Visitor-country request already started by the dashboard bootstrap, if any. */
export function earlyVisitorCountry(): Promise<unknown> | undefined {
  return early()?.country;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isSnapshot(value: unknown, zone: string): value is DashboardSnapshot {
  return isRecord(value) && value.v === 1 && value.zone === zone && isRecord(value.series) && Array.isArray(value.absent)
    && typeof value.builtAt === "string" && typeof value.from === "string" && typeof value.to === "string";
}

function isPrices(value: unknown): value is DashboardPrices {
  return isRecord(value) && value.v === 1 && isRecord(value.zones) && typeof value.builtAt === "string"
    && typeof value.from === "string" && typeof value.to === "string";
}

async function getJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function fresh(builtAt: string, now: number): boolean {
  const built = Date.parse(builtAt);
  return Number.isFinite(built) && now - built <= DASHBOARD_SNAPSHOT_MAX_AGE_MS;
}

const RELOAD_MS = 15 * 60_000;
type TimedRequest<T> = { request: Promise<T | null>; expiresAt: number };
const snapshotRequests = new Map<string, TimedRequest<DashboardSnapshot>>();

export function loadDashboardSnapshot(zone: string): Promise<DashboardSnapshot | null> {
  const previous = snapshotRequests.get(zone);
  if (previous && Date.now() < previous.expiresAt) return previous.request;
  const started = previous ? undefined : early();
  const request = (async () => {
    if (started?.zone && started.snap && (await started.zone.catch(() => null)) === zone) {
      const value = await started.snap.catch(() => null);
      if (isSnapshot(value, zone)) return value;
    }
    const value = await getJson(`${DASHBOARD_SNAPSHOT_BASE}/${encodeURIComponent(zone)}.json`);
    return isSnapshot(value, zone) ? value : null;
  })();
  snapshotRequests.set(zone, { request, expiresAt: Date.now() + RELOAD_MS });
  const shared = sharedEarlyData();
  if (shared && !shared.snap) {
    shared.zone = Promise.resolve(zone);
    shared.snap = request;
  }
  return request;
}

let pricesRequest: TimedRequest<DashboardPrices> | undefined;

export function loadDashboardPrices(): Promise<DashboardPrices | null> {
  if (pricesRequest && Date.now() < pricesRequest.expiresAt) return pricesRequest.request;
  const started = pricesRequest ? undefined : early()?.prices;
  const request = (async () => {
    const value = started ? await started.catch(() => null) : await getJson(`${DASHBOARD_SNAPSHOT_BASE}/prices.json`);
    return isPrices(value) ? value : null;
  })();
  const shared = sharedEarlyData();
  if (shared && !shared.prices) shared.prices = request;
  pricesRequest = { request, expiresAt: Date.now() + RELOAD_MS };
  return request;
}

/**
 * The blob entries the API would return for `paths` over `[fromMs, toMs]`, or `null`
 * when the snapshot is stale, does not cover the window or lacks one of the paths.
 */
export function snapshotEntries(
  snapshot: DashboardSnapshot | null,
  paths: readonly string[],
  fromMs: number,
  toMs: number,
  now = Date.now(),
): EntsoeBlobFetchEntry[] | null {
  if (!snapshot || !fresh(snapshot.builtAt, now)) return null;
  if (!(Date.parse(snapshot.from) <= fromMs && Date.parse(snapshot.to) >= toMs)) return null;
  const absent = new Set(snapshot.absent);
  const entries: EntsoeBlobFetchEntry[] = [];
  for (const path of paths) {
    const data = snapshot.series[path];
    if (isRecord(data)) {
      entries.push({ path, ok: true, status: 200, json: { data: filterByTime(data, fromMs, toMs) } as EntsoeBlobFetchEntry["json"] });
    } else if (absent.has(path)) {
      entries.push({ path, ok: false, status: 404, json: { error: "not_found" } });
    } else {
      return null;
    }
  }
  return entries;
}

/** Current day-ahead price per zone, like the per-neighbour API reads (≤ 1 h old). */
export function pricesAt(
  prices: DashboardPrices | null,
  zones: readonly string[],
  at: number,
  now = Date.now(),
): { zone: string; price: number }[] | null {
  if (!prices || !fresh(prices.builtAt, now)) return null;
  if (!(Date.parse(prices.from) <= at - 3 * MS_HOUR && Date.parse(prices.to) >= at)) return null;
  const rows: { zone: string; price: number }[] = [];
  for (const zone of zones) {
    const data = prices.zones[zone];
    if (!isRecord(data)) continue;
    const points = seriesPointsFromDoc({ data } as Parameters<typeof seriesPointsFromDoc>[0]);
    let last: { t: number; mw: number } | null = null;
    for (const p of points) {
      if (p.t > at) break;
      last = p;
    }
    if (last && at - last.t <= MS_HOUR) rows.push({ zone, price: last.mw });
  }
  return rows.sort((a, b) => b.price - a.price);
}
