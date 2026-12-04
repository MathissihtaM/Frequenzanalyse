import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { seriesPointsFromDoc } from "@/lib/entsoe-series";
import {
  latestSeriesTimestamp,
  MAP_CURRENT_BORDER_COVERAGE,
  latestCoveredTimestamp,
} from "@/lib/physical-flows-aggregate";
import type { MapStatMode } from "@/lib/physical-flows-aggregate";
import type { SyncZoneCode } from "@/lib/zone-registry.generated";

export type ZoneMapStatMode = "latest" | "mean" | "median" | "max";

function meanOf(nums: number[]): number {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function medianOf(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function parseZoneMapStat(stat: string | null | undefined): ZoneMapStatMode {
  if (!stat) return "latest";
  const s = stat.toLowerCase();
  if (s === "mean") return "mean";
  if (s === "median") return "median";
  if (s === "max" || s.startsWith("max_")) return "max";
  return "latest";
}

const FLOW_ONLY_MAP_STATS: ReadonlySet<MapStatMode> = new Set([
  "max_export",
  "max_import",
  "max_export_gesamt",
  "max_import_gesamt",
]);

/**
 * Choropleth scalar stat for the map time-range toolbar.
 * Flow-only modes (max export/import per border) do not apply to blob metrics → mean.
 */
export function blobChoroplethStatFromFlowStat(
  stat: MapStatMode | "latest",
): ZoneMapStatMode {
  if (stat === "latest") return "latest";
  if (stat === "mean" || stat === "median") return stat;
  if (FLOW_ONLY_MAP_STATS.has(stat)) return "mean";
  return "mean";
}

/** @deprecated Use blobChoroplethStatFromFlowStat for map choropleth. */
export function flowStatToZoneMapStat(stat: string): ZoneMapStatMode {
  return parseZoneMapStat(stat);
}

export function filterSeriesPoints(
  doc: EntsoeScalarSeriesDoc,
  options: { from?: string; to?: string },
): { t: number; mw: number }[] {
  let pts = seriesPointsFromDoc(doc);
  if (options.from) {
    const fromMs = new Date(options.from).getTime();
    if (Number.isFinite(fromMs)) pts = pts.filter((p) => p.t >= fromMs);
  }
  if (options.to) {
    const toMs = new Date(options.to).getTime();
    if (Number.isFinite(toMs)) pts = pts.filter((p) => p.t <= toMs);
  }
  return pts;
}

/**
 * Most recent shared timestamp, covered by at least 90% of zones with data.
 */
export function findMapCurrentReferenceTimeFromZoneSeries(
  zonePoints: Iterable<{ zone: SyncZoneCode; points: { t: number; mw: number }[] }>,
  coverage = MAP_CURRENT_BORDER_COVERAGE,
): number | null {
  const starts: number[] = [];
  for (const { points } of zonePoints) {
    const t = latestSeriesTimestamp(points);
    if (t != null) starts.push(t);
  }
  return latestCoveredTimestamp(starts, coverage);
}

export function aggregateScalarDocAtReferenceTime(
  doc: EntsoeScalarSeriesDoc,
  tRef: number,
  options: { from?: string; to?: string },
): number | null {
  const pts = filterSeriesPoints(doc, options);
  if (!pts.length) return null;
  const nearest = pts.reduce((best, point) => Math.abs(point.t - tRef) < Math.abs(best.t - tRef) ? point : best);
  return Math.abs(nearest.t - tRef) <= 3_600_000 ? nearest.mw : null;
}

export function aggregateScalarDoc(
  doc: EntsoeScalarSeriesDoc,
  options: { from?: string; to?: string; stat?: ZoneMapStatMode },
): number | null {
  const pts = filterSeriesPoints(doc, options);
  if (!pts.length) return null;

  const stat = options.stat ?? "latest";
  const values = pts.map((p) => p.mw);

  switch (stat) {
    case "mean":
      return meanOf(values);
    case "median":
      return medianOf(values);
    case "max":
      return Math.max(...values);
    case "latest":
    default:
      return pts[pts.length - 1]!.mw;
  }
}
