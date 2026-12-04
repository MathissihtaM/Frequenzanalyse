import { loadDashboardSnapshot, snapshotEntries } from "@/lib/dashboard-snapshot";
import { fetchEntsoeBlobs, type EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";

import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";

import { seriesPointsFromDoc } from "@/lib/entsoe-series";

import { averageByHour, scalarPointsFromDoc } from "@/lib/hourly-merge";

import type { StatMetricDef } from "@/lib/statistics-overview-meta";

import { formatStatValue } from "@/lib/statistics-format";

import {

  isOverviewLiveAt,

  MS_DAY_OVERVIEW,

  overviewFetchWindow,

  type StatisticsOverviewAtMs,

} from "@/lib/statistics-overview-time";




export type StatSnapshot = {

  metricId: string;

  href: string;

  label: string;

  unit: string;

  value: number | null;

  valueFormatted: string;

  delta: number;

  /** Legacy-Feld aus Firestore-Cache. */

  deltaLabel: string;
  series: number[];
  /** Zeitstempel des angezeigten Werts (ms). */
  valueAtMs?: number;
  updatedAt?: string;

  loading: boolean;

  error?: string;

};



export type StatSnapshotMap = Map<string, StatSnapshot>;

/** Cache rows with missing values must not suppress a fresh source request. */
export function hasUsableStatSnapshots(metrics: StatMetricDef[], snapshots: StatSnapshotMap): boolean {
  return metrics.every((metric) => {
    const snapshot = snapshots.get(metric.id);
    return snapshot != null && snapshot.value != null && Number.isFinite(snapshot.value) && !snapshot.error;
  });
}



type SeriesPoint = { t: number; mw: number };

/** Missing offshore/onshore values are unknown, never silently zero. */
export function sumAlignedOverviewPoints(inputs: readonly (readonly SeriesPoint[])[]): SeriesPoint[] {
  if (!inputs.length) return [];
  const maps = inputs.map((points) => new Map(points.filter((p) => Number.isFinite(p.mw)).map((p) => [p.t, p.mw])));
  return [...maps[0]!.keys()].filter((t) => maps.every((map) => map.has(t)))
    .map((t) => ({ t, mw: maps.reduce((sum, map) => sum + map.get(t)!, 0) }))
    .sort((a, b) => a.t - b.t);
}



function pointsInWindow(doc: EntsoeScalarSeriesDoc, fromMs: number, toMs: number): SeriesPoint[] {

  const raw = seriesPointsFromDoc(doc);

  if (!raw.length) return [];



  const inRange = raw

    .filter((p) => p.t >= fromMs && p.t <= toMs)

    .map((p) => ({ t: p.t, mw: p.mw }));

  if (inRange.length) return inRange;



  const hourly = averageByHour(scalarPointsFromDoc(doc));

  const hourKeys = [...hourly.keys()].filter((t) => t >= fromMs && t <= toMs).sort((a, b) => a - b);

  if (hourKeys.length) {

    return hourKeys.map((t) => ({ t, mw: hourly.get(t)! }));

  }



  return raw.filter((p) => p.t <= toMs).map((p) => ({ t: p.t, mw: p.mw }));

}



function findClosestPoint(points: SeriesPoint[], targetMs: number): SeriesPoint | undefined {

  if (!points.length) return undefined;

  let best = points[0]!;

  let bestDist = Math.abs(best.t - targetMs);

  for (const p of points) {

    const dist = Math.abs(p.t - targetMs);

    if (dist < bestDist) {

      best = p;

      bestDist = dist;

    }

  }

  return best;

}



function valueAtTime(points: SeriesPoint[], atMs: number): SeriesPoint | undefined {

  if (!points.length) return undefined;

  // The value valid at `atMs`: the last interval that started at or before it (15 min, 1 h, …).
  let best: SeriesPoint | undefined;

  for (const p of points) {

    if (p.t <= atMs) best = p;

    else break;

  }

  return best ?? findClosestPoint(points, atMs);

}



function computeDeltaVsYesterday(points: SeriesPoint[], atMs: number): number {

  const at = valueAtTime(points, atMs);

  if (!at) return 0;

  const ref = findClosestPoint(points, at.t - MS_DAY_OVERVIEW);

  if (!ref) return 0;

  return at.mw - ref.mw;

}



/** Fallback wenn nur Werte ohne Zeitstempel (z. B. Firestore-Cache). */

function computeDeltaFromValueSeries(values: number[]): number {

  if (values.length < 1) return 0;

  const last = values[values.length - 1]!;

  const refIdx = values.length - 1 - 24;

  if (refIdx >= 0) return last - values[refIdx]!;

  if (values.length >= 2) return last - values[0]!;

  return 0;

}



/** Delta für UI neu berechnen (z. B. nach Firestore-Cache). */

export function reapplySnapshotDeltas(

  snapshots: StatSnapshotMap,

  atMs: StatisticsOverviewAtMs,

): StatSnapshotMap {

  const out: StatSnapshotMap = new Map();

  for (const [id, snap] of snapshots) {

    if (snap.value == null || snap.series.length < 1) {

      out.set(id, snap);

      continue;

    }

    if (atMs != null) {

      out.set(id, snap);

      continue;

    }

    const delta = computeDeltaFromValueSeries(snap.series);

    out.set(id, { ...snap, delta });

  }

  return out;

}



export async function fetchStatSnapshots(

  metrics: StatMetricDef[],

  atMs: StatisticsOverviewAtMs = null,

  zone?: string,
  onPreview?: (snapshots: StatSnapshotMap) => void,

): Promise<StatSnapshotMap> {

  const { fromMs, toMs } = overviewFetchWindow(atMs);

  const pathsFor = (items: StatMetricDef[]) => [...new Set(items.flatMap((m) => m.sumPaths ?? [m.series.path]))];
  const result: StatSnapshotMap = new Map();
  if (zone && metrics.length && atMs == null && typeof window !== "undefined") {
    const snapshot = await loadDashboardSnapshot(zone);
    if (snapshot && toMs - Date.parse(snapshot.builtAt) <= 20 * 60_000) {
      const start = Math.max(fromMs, Date.parse(snapshot.from));
      const entries = pathsFor(metrics).flatMap((p) => snapshotEntries(snapshot, [p], start, toMs) ?? []);
      const preview = buildStatSnapshots(metrics, entries, start, toMs, atMs, start > fromMs);
      for (const [id, row] of preview) if (row.value != null) result.set(id, row);
      if (result.size) onPreview?.(new Map(result));
    }
  }
  const remaining = metrics.filter((metric) => !result.has(metric.id));
  const paths = pathsFor(remaining);
  if (paths.length) {
    const entries = await fetchEntsoeBlobs(paths, { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(), zone });
    for (const [id, row] of buildStatSnapshots(remaining, entries, fromMs, toMs, atMs)) result.set(id, row);
  }
  return result;
}

function buildStatSnapshots(
  metrics: StatMetricDef[], entries: EntsoeBlobFetchEntry[], fromMs: number, toMs: number,
  atMs: StatisticsOverviewAtMs, partialWindow = false,
): StatSnapshotMap {
  const byPath = new Map<string, EntsoeScalarSeriesDoc>();

  for (const e of entries) {

    if (e.ok && e.json) byPath.set(e.path, e.json as EntsoeScalarSeriesDoc);

  }



  const out: StatSnapshotMap = new Map();

  const live = isOverviewLiveAt(atMs);



  for (const metric of metrics) {

    const doc = byPath.get(metric.series.path);

    if (!doc || metric.sumPaths?.some((path) => !byPath.has(path))) {

      out.set(metric.id, {

        metricId: metric.id,

        href: metric.href,

        label: metric.label,

        unit: metric.unit,

        value: null,

        valueFormatted: "—",

        delta: 0,

        deltaLabel: "24 h",

        series: [],

        loading: false,

        error: "Keine Daten",

      });

      continue;

    }



    const points = metric.sumPaths
      ? sumAlignedOverviewPoints(metric.sumPaths.map((path) => pointsInWindow(byPath.get(path)!, fromMs, toMs)))
      : pointsInWindow(doc, fromMs, toMs);

    const valuePoint = live

      ? points.length

        ? points[points.length - 1]

        : undefined

      : valueAtTime(points, atMs!);

    // A shorter snapshot must contain every sample used by the tile and bracket its 24 h reference.
    if (partialWindow && (!valuePoint || points.length < 48 || points[0]!.t > valuePoint.t - MS_DAY_OVERVIEW)) continue;
    const value = valuePoint?.mw ?? null;

    const delta = valuePoint

      ? computeDeltaVsYesterday(points, valuePoint.t)

      : 0;



    out.set(metric.id, {

      metricId: metric.id,

      href: metric.href,

      label: metric.label,

      unit: metric.unit,

      value,

      valueFormatted: value != null ? formatStatValue(value, metric.unit) : "—",

      delta,

      deltaLabel: "24 h",

      series: points.map((p) => p.mw).slice(-48),
      valueAtMs: valuePoint?.t,
      updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : undefined,

      loading: false,

    });

  }



  return out;

}



export function latestUpdatedAt(snapshots: StatSnapshotMap): string | undefined {
  let latest: string | undefined;
  for (const s of snapshots.values()) {
    if (s.updatedAt && (!latest || s.updatedAt > latest)) latest = s.updatedAt;
  }
  return latest;
}

/** Spätester Daten-Zeitpunkt über alle Kacheln (für „Jetzt“-Label in der Übersicht). */
export function overviewDisplayedValueAtMs(snapshots: StatSnapshotMap): number | undefined {
  let latest: number | undefined;
  for (const s of snapshots.values()) {
    if (s.valueAtMs != null && (!latest || s.valueAtMs > latest)) latest = s.valueAtMs;
  }
  return latest;
}

export function snapshotDisplayValue(

  snap: StatSnapshot | undefined,

  fallback = "—",

): string {

  if (!snap || snap.value == null) return fallback;

  return snap.valueFormatted;

}
