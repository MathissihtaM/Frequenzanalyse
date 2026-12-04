export type CanvasTimeSeriesRow = { t: number } & Record<string, unknown>;
export type TimeDomain = readonly [number, number];
export type TimeViewport = { bounds: TimeDomain; range: TimeDomain; resetKey: string };

/** Rolling refreshes keep an inspected interval; explicit range/source choices reset it. */
export function reconcileTimeViewport(previous: TimeViewport | null, bounds: TimeDomain, resetKey: string): TimeViewport {
  const full = normalizedTimeDomain(bounds);
  if (!previous || previous.resetKey !== resetKey) return { bounds: full, range: full, resetKey };
  const tolerance = Math.max(1, (previous.bounds[1] - previous.bounds[0]) * 1e-9);
  const wasOverview = Math.abs(previous.range[0] - previous.bounds[0]) <= tolerance
    && Math.abs(previous.range[1] - previous.bounds[1]) <= tolerance;
  return { bounds: full, range: wasOverview ? full : clampTimeDomain(full, previous.range), resetKey };
}

/** Keep every observation and explicit gap; uPlot reduces drawing work at pixel level. */
export function canvasTimeSeriesData(rows: readonly CanvasTimeSeriesRow[], keys: readonly string[]): [number[], ...(number | null)[][]] {
  const sorted = rows.every((row, index) => Number.isFinite(row.t) && (index === 0 || row.t >= rows[index - 1]!.t))
    ? rows
    : rows.filter((row) => Number.isFinite(row.t)).sort((a, b) => a.t - b.t);
  const x: number[] = [];
  const ys = keys.map(() => [] as (number | null)[]);
  for (const row of sorted) {
    if (!Number.isFinite(row.t)) continue;
    // Duplicate timestamps represent one observation; the latest row wins as in the loaders.
    const index = x.length > 0 && x[x.length - 1] === row.t ? x.length - 1 : x.push(row.t) - 1;
    keys.forEach((key, i) => {
      const value = row[key];
      ys[i]![index] = typeof value === "number" && Number.isFinite(value) ? value : null;
    });
  }
  return [x, ...ys];
}

export function normalizedTimeDomain(domain: TimeDomain): [number, number] {
  const min = Number.isFinite(domain[0]) ? domain[0] : 0;
  const max = Number.isFinite(domain[1]) ? domain[1] : min + 1;
  return max > min ? [min, max] : [min - 500, min + 500];
}

export function clampTimeDomain(full: TimeDomain, requested: TimeDomain): [number, number] {
  const [low, high] = normalizedTimeDomain(full);
  const width = Math.min(high - low, Math.max(Math.min(60_000, high - low), requested[1] - requested[0]));
  const start = Math.max(low, Math.min(high - width, requested[0]));
  return [start, start + width];
}

export function zoomTimeDomain(full: TimeDomain, current: TimeDomain, factor: number, anchor = 0.5): [number, number] {
  const fraction = Math.max(0, Math.min(1, anchor));
  const fullWidth = full[1] - full[0];
  const width = Math.max(Math.min(60_000, fullWidth), Math.min(fullWidth, (current[1] - current[0]) * factor));
  const point = current[0] + (current[1] - current[0]) * fraction;
  return clampTimeDomain(full, [point - width * fraction, point + width * (1 - fraction)]);
}
