import type { CanvasTimeSeriesAxis, CanvasTimeSeriesConfig } from "@/components/charts/CanvasTimeSeriesChart";
import type { TimeDomain } from "./canvas-time-series";
import { normalizedTimeDomain } from "./canvas-time-series";
import type { VectorChartModel } from "./vector-chart-svg";

type Options = {
  data: [number[], ...(number | null)[][]];
  series: readonly CanvasTimeSeriesConfig[];
  axes: readonly CanvasTimeSeriesAxis[];
  domain: TimeDomain;
  width: number;
  height: number;
  formatTime?: (value: number) => string;
  formatValue?: (value: number, key: string) => string;
  foreground?: string;
  background?: string;
  gridColor?: string;
};

export function nearestTimeSeriesIndex(times: readonly number[], value: number): number {
  if (!times.length) return -1;
  let low = 0, high = times.length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid]! < value) low = mid + 1; else high = mid;
  }
  return low > 0 && Math.abs(times[low - 1]! - value) <= Math.abs(times[low]! - value) ? low - 1 : low;
}

/** Native SVG keeps real paths and explicit gaps; edge neighbours keep clipped lines continuous. */
export function svgTimeSeriesModel({ data, series, axes, domain, width, height, formatTime, formatValue, foreground, background, gridColor }: Options): VectorChartModel {
  const full = normalizedTimeDomain(domain);
  const leftAxes = axes.filter((a) => a.side !== "right").length;
  const rightAxes = axes.length - leftAxes;
  const axisSpace = Math.min(64, Math.max(32, (width - 100) / Math.max(1, axes.length)));
  const left = 8 + leftAxes * axisSpace, right = 12 + rightAxes * axisSpace;
  const plot = { left, top: 12, width: Math.max(20, width - left - right), height: Math.max(40, height - 54) };
  let start = 0, end = data[0].length;
  while (start < end && data[0][start]! < full[0]) start++;
  let stop = start;
  while (stop < end && data[0][stop]! <= full[1]) stop++;
  start = Math.max(0, start - 1); end = Math.min(end, stop + 1);
  const plotted = series.map((item, i) => {
    const points = data[0].slice(start, end).map((x, index) => ({ x, y: data[i + 1]?.[index + start] ?? null }));
    return { ...item, axisId: item.axisId ?? axes[0]?.id ?? "y", points, kind: points.filter((p) => p.y != null).length === 1 ? "points" as const : "line" as const };
  });
  const vectorAxes = axes.map((axis) => {
    const values = plotted.filter((s) => !s.hidden && s.axisId === axis.id).flatMap((s) => s.points.flatMap((p) => p.y == null ? [] : [p.y]));
    let low = Infinity, high = -Infinity;
    for (const value of values) { low = Math.min(low, value); high = Math.max(high, value); }
    if (!Number.isFinite(low) || !Number.isFinite(high)) { low = 0; high = 1; }
    const span = high - low || Math.max(1, Math.abs(high) * 0.1);
    const min = low >= 0 ? 0 : low - span * 0.05;
    const max = high <= 0 && low < 0 ? 0 : high + span * 0.05;
    const key = plotted.find((s) => s.axisId === axis.id)?.key ?? "";
    return { ...axis, domain: normalizedTimeDomain([min, max]), format: (value: number) => formatValue?.(value, key) ?? String(value) };
  });
  return { width, height, plot, x: { domain: full, color: foreground, format: formatTime }, axes: vectorAxes, series: plotted, foreground, background, gridColor };
}
