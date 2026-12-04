import { BORDER_FLOWS_MAP_METRICS } from "@/lib/border-flows-map-metrics";
import { SYNC_ZONE_CODES, type SyncZoneCode } from "@/lib/zone-registry.generated";
import type { EuropeZoneMetricResult, FetchEuropeZoneMetricOptions } from "@/lib/fetch-europe-zone-metric";

type MetricBundle = {
  schemaVersion: 1;
  blobPath: string;
  generatedAt: string;
  from: string;
  to: string;
  unit: string;
  series: Partial<Record<SyncZoneCode, [number, number][]>>;
};

const BUNDLE_PATHS = new Set(BORDER_FLOWS_MAP_METRICS.flatMap((metric) =>
  metric.kind === "blob" ? [metric.blobPath] : []));
const MAX_BUNDLE_AGE_MS = 20 * 60_000;
const RETENTION_MS = 7 * 86_400_000;
const bundles = new Map<string, { bundle: unknown; expiresAt: number }>();
const pendingBundles = new Map<string, Promise<unknown>>();
const failedBundles = new Map<string, { error: unknown; expiresAt: number }>();
const MAX_BUNDLES = 16;

export function metricBundleUrl(blobPath: string): string {
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || "entsomonitor.firebasestorage.app";
  const prefix = process.env.NEXT_PUBLIC_ZONE_METRIC_BUNDLE_PREFIX?.trim() || "data/maps/zone-metrics";
  return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(`${prefix}/${blobPath}`)}?alt=media`;
}

/** Same current-window, 90% reference time and one-hour tolerance as the API. */
export function currentMetricFromBundle(
  raw: unknown,
  options: FetchEuropeZoneMetricOptions,
  now = Date.now(),
): EuropeZoneMetricResult | null {
  if (!raw || typeof raw !== "object") return null;
  const bundle = raw as MetricBundle;
  const generatedAt = Date.parse(bundle.generatedAt);
  if (bundle.schemaVersion !== 1 || bundle.blobPath !== options.blobPath || bundle.unit !== options.unit
    || !Number.isFinite(generatedAt) || now - generatedAt > MAX_BUNDLE_AGE_MS || generatedAt > now + 60_000
    || !(Date.parse(bundle.from) <= now - RETENTION_MS) || !(Date.parse(bundle.to) >= now)
    || !bundle.series || typeof bundle.series !== "object" || Array.isArray(bundle.series)) return null;

  const zones = options.zones?.length ? [...new Set(options.zones)] : [...SYNC_ZONE_CODES];
  const series: { zone: SyncZoneCode; points: [number, number][] }[] = [];
  for (const zone of zones) {
    const rawPoints = bundle.series[zone];
    // An explicit empty series means unpublished; an omitted zone is incomplete.
    if (!Array.isArray(rawPoints)) return null;
    let previous = -Infinity;
    const points: [number, number][] = [];
    for (const point of rawPoints) {
      if (!Array.isArray(point) || point.length !== 2 || !Number.isFinite(point[0])
        || !Number.isFinite(point[1]) || point[0] <= previous) return null;
      previous = point[0];
      if (point[0] >= now - RETENTION_MS && point[0] <= now) points.push(point);
    }
    series.push({ zone, points });
  }
  const ends = series.flatMap(({ points }) => points.length ? [points[points.length - 1]![0]] : [])
    .sort((a, b) => b - a);
  const reference = ends[Math.max(0, Math.ceil(0.9 * ends.length) - 1)];
  const values: EuropeZoneMetricResult["values"] = {};
  const missingZones: SyncZoneCode[] = [];
  for (const { zone, points } of series) {
    const nearest = reference === undefined ? undefined : points.reduce<[number, number] | undefined>(
      (best, point) => !best || Math.abs(point[0] - reference) < Math.abs(best[0] - reference) ? point : best,
      undefined,
    );
    if (!nearest || reference === undefined || Math.abs(nearest[0] - reference) > 3_600_000) missingZones.push(zone);
    else values[zone] = nearest[1];
  }
  return { values, missingZones, unit: bundle.unit,
    valueAt: reference === undefined ? undefined : new Date(reference).toISOString() };
}

export async function loadMapBundle(url: string): Promise<unknown> {
  const cached = bundles.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.bundle;
  if (cached) bundles.delete(url);
  const failure = failedBundles.get(url);
  if (failure && failure.expiresAt > Date.now()) throw failure.error;
  failedBundles.delete(url);
  const pending = pendingBundles.get(url);
  if (pending) return pending;
  const request = fetch(url, { signal: AbortSignal.timeout(1_500) }).then(async (response) => {
    if (!response.ok) throw new Error(`Metric snapshot unavailable (${response.status})`);
    const bundle: unknown = await response.json();
    for (const [key, entry] of bundles) if (entry.expiresAt <= Date.now()) bundles.delete(key);
    if (bundles.size >= MAX_BUNDLES) bundles.delete(bundles.keys().next().value!);
    bundles.set(url, { bundle, expiresAt: Date.now() + 60_000 });
    return bundle;
  }).catch((error: unknown) => {
    // A failed snapshot still falls back to the API. Briefly reuse the failure
    // so navigating between zones cannot hammer a missing/offline object.
    if (failedBundles.size >= MAX_BUNDLES) failedBundles.delete(failedBundles.keys().next().value!);
    failedBundles.set(url, { error, expiresAt: Date.now() + 30_000 });
    throw error;
  }).finally(() => { pendingBundles.delete(url); });
  pendingBundles.set(url, request);
  return request;
}

export async function fetchCurrentMetricBundle(
  options: FetchEuropeZoneMetricOptions,
): Promise<EuropeZoneMetricResult | null> {
  if (options.from || options.to || (options.stat && options.stat !== "latest") || !BUNDLE_PATHS.has(options.blobPath)) return null;
  try {
    const url = metricBundleUrl(options.blobPath);
    const result = currentMetricFromBundle(await loadMapBundle(url), options);
    if (!result) bundles.delete(url);
    return result;
  } catch {
    return null;
  }
}
