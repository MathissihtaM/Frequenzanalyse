import type { MapStatMode } from "@/lib/physical-flows-aggregate";
import type { SyncZoneCode } from "@/lib/zone-labels";
import { blobChoroplethStatFromFlowStat } from "@/lib/zone-map-values-aggregate";
import { fetchCurrentMetricBundle } from "@/lib/europe-zone-metric-bundle";

export type EuropeZoneMetricResult = {
  values: Partial<Record<SyncZoneCode, number>>;
  unit: string;
  valueAt?: string;
  missingZones: SyncZoneCode[];
};

export type FetchEuropeZoneMetricOptions = {
  blobPath: string;
  unit: string;
  zones?: SyncZoneCode[];
  from?: string;
  to?: string;
  stat?: MapStatMode | "latest";
};

// Shared by the lightweight loader and the map. A flow refresh must not restart
// an expensive metric request, and revisiting a metric should reuse fresh data.
const metricResults = new Map<string, { result: EuropeZoneMetricResult; expiresAt: number }>();
const metricRequests = new Map<string, Promise<EuropeZoneMetricResult>>();
const METRIC_CACHE_MS = 60_000;
const MAX_METRIC_RESULTS = 32;

function metricRequestKey(options: FetchEuropeZoneMetricOptions): string {
  const stat = blobChoroplethStatFromFlowStat(options.stat ?? "latest");
  const zones = [...new Set(options.zones ?? [])].sort().join(",");
  return `${europeMetricCacheKey(options.blobPath, stat, options.from, options.to)}\0${zones}`;
}

export function getCachedEuropeZoneMetric(
  options: FetchEuropeZoneMetricOptions,
): EuropeZoneMetricResult | undefined {
  const key = metricRequestKey(options);
  const cached = metricResults.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  metricResults.delete(key);
  return undefined;
}

export function europeMetricCacheKey(
  blobPath: string,
  stat: string,
  from?: string,
  to?: string,
): string {
  return `${blobPath}\0${stat}\0${from ?? ""}\0${to ?? ""}`;
}

/** Zone-scoped „Aktuell“ cache key — never merged into the Europe-wide entry. */
export function europeMetricZoneScopeCacheKey(
  blobPath: string,
  zones: SyncZoneCode[],
): string {
  const sorted = [...zones].sort().join(",");
  return `${blobPath}\0latest\0zones\0${sorted}`;
}

export function subsetZoneMetricValues(
  values: Partial<Record<SyncZoneCode, number>> | undefined,
  zones: SyncZoneCode[],
): Partial<Record<SyncZoneCode, number>> {
  const src = values ?? {};
  const out: Partial<Record<SyncZoneCode, number>> = {};
  for (const zone of zones) {
    const v = src[zone];
    if (v != null && Number.isFinite(v)) out[zone] = v;
  }
  return out;
}

export function mergeZoneMetricValues(
  base: Partial<Record<SyncZoneCode, number>> | undefined,
  patch: Partial<Record<SyncZoneCode, number>> | undefined,
): Partial<Record<SyncZoneCode, number>> {
  return { ...(base ?? {}), ...(patch ?? {}) };
}

export type EuropeMetricCacheEntry = {
  values: Partial<Record<SyncZoneCode, number>>;
  /** True when fetched for all zones (no `zones` filter). */
  complete: boolean;
  /** Synchronized tRef for `stat=latest` (current mode). */
  valueAt?: string;
};

/** Accepts current `{ values, complete }` entries and legacy plain value maps. */
export function normalizeEuropeMetricCacheEntry(
  raw: EuropeMetricCacheEntry | Partial<Record<SyncZoneCode, number>> | undefined,
): EuropeMetricCacheEntry | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  if ("values" in raw && raw.values != null && typeof raw.values === "object") {
    return {
      values: raw.values,
      complete: Boolean((raw as EuropeMetricCacheEntry).complete),
      valueAt: (raw as EuropeMetricCacheEntry).valueAt,
    };
  }
  return { values: raw as Partial<Record<SyncZoneCode, number>>, complete: false };
}

async function requestEuropeZoneMetric(
  options: FetchEuropeZoneMetricOptions,
): Promise<EuropeZoneMetricResult> {
  const snapshot = await fetchCurrentMetricBundle(options);
  if (snapshot) return snapshot;
  const u = new URL(
    "/api/entsoe/zone-map-values",
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost:3000",
  );
  u.searchParams.set("path", options.blobPath);
  if (options.from) u.searchParams.set("from", options.from);
  if (options.to) u.searchParams.set("to", options.to);
  const stat =
    options.stat === "latest" || !options.stat
      ? "latest"
      : blobChoroplethStatFromFlowStat(options.stat);
  u.searchParams.set("stat", stat);
  if (options.zones?.length) u.searchParams.set("zones", [...new Set(options.zones)].sort().join(","));

  const res = await fetch(u, { method: "GET", signal: AbortSignal.timeout(45_000) });
  const payload = (await res.json()) as EuropeZoneMetricResult & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error ?? `zone-map-values failed (${res.status})`);
  }
  return {
    values: payload.values ?? {},
    unit: payload.unit ?? options.unit,
    valueAt: payload.valueAt,
    missingZones: payload.missingZones ?? [],
  };
}

export function fetchEuropeZoneMetric(
  options: FetchEuropeZoneMetricOptions,
): Promise<EuropeZoneMetricResult> {
  const cached = getCachedEuropeZoneMetric(options);
  if (cached) return Promise.resolve(cached);
  const key = metricRequestKey(options);
  const pending = metricRequests.get(key);
  if (pending) return pending;

  const startedAt = Date.now();
  const request = requestEuropeZoneMetric(options).then((result) => {
    // Never carry a cached current price across its next delivery interval.
    const nextQuarter = (Math.floor(startedAt / 900_000) + 1) * 900_000;
    const expiresAt = Math.min(startedAt + METRIC_CACHE_MS, nextQuarter);
    metricResults.set(key, { result, expiresAt });
    if (metricResults.size > MAX_METRIC_RESULTS) {
      metricResults.delete(metricResults.keys().next().value!);
    }
    return result;
  }).finally(() => {
    metricRequests.delete(key);
  });
  metricRequests.set(key, request);
  return request;
}
