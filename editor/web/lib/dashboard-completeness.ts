import { MS_HOUR } from "./time-units";

type Point = { t: number; v: number };
type Series = ReadonlyMap<string, readonly Point[]>;
export const DASHBOARD_SLOT_MS = MS_HOUR / 4;
export const DASHBOARD_MISSING_LIMIT_MS = 5 * MS_HOUR;

/** Native hourly observations cover their hour; quarter-hour gaps stay gaps. */
export function dashboardSource(series: Series, path: string) {
  const points = (series.get(path) ?? []).filter(p => Number.isFinite(p.t) && Number.isFinite(p.v));
  let step = MS_HOUR;
  for (let i = 1; i < points.length; i++) {
    const diff = points[i].t - points[i - 1].t;
    if (diff > 0) step = Math.min(step, diff);
  }
  if (points.length < 2) step = DASHBOARD_SLOT_MS;
  const at = (time: number): Point | null => {
    let lo = 0, hi = points.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid].t <= time) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    const p = points[found];
    return p && time < p.t + step ? p : null;
  };
  return { path, points, at, step };
}

/** Only one source with a continuous outage longer than five hours may be omitted. */
export function dashboardAvailability(series: Series, paths: readonly string[], reference: number) {
  const sources = [...new Set(paths)].map(path => dashboardSource(series, path));
  const stale = sources.filter(source => {
    const last = source.points.findLast(p => p.t <= reference);
    // No sample at all does not prove an outage has lasted five hours (it could
    // be a just-failed request). Such a source must keep the block incomplete.
    return last != null && reference - (last.t + source.step) > DASHBOARD_MISSING_LIMIT_MS;
  });
  const excluded = stale.length === 1 && sources.length > 1 ? [stale[0].path] : [];
  const required = sources.filter(source => !excluded.includes(source.path));
  const completeAt = (time: number) => required.length > 0 && sources.every(source => {
    if (source.at(time) != null) return true;
    if (!excluded.includes(source.path)) return false;
    const last = source.points.findLast(p => p.t <= time);
    return last != null && time - last.t - source.step > DASHBOARD_MISSING_LIMIT_MS;
  });
  let at: number | null = null;
  const earliest = Math.min(...required.flatMap(source => source.points.slice(0, 1).map(p => p.t)));
  for (let time = Math.floor(reference / DASHBOARD_SLOT_MS) * DASHBOARD_SLOT_MS; time >= earliest; time -= DASHBOARD_SLOT_MS) {
    if (completeAt(time)) { at = time; break; }
  }
  return { at, excluded, sources, completeAt };
}

/** Resample only common quarter hours; aggregators must not average incomplete buckets. */
export function dashboardAlignedSeries(series: Series, paths: readonly string[], start: number, end: number, reference: number) {
  const availability = dashboardAvailability(series, paths, reference);
  const aligned = new Map<string, Point[]>(paths.map(path => [path, []]));
  for (let time = start; time < end; time += DASHBOARD_SLOT_MS) {
    if (!availability.completeAt(time)) continue;
    for (const source of availability.sources) {
      const p = source.at(time);
      if (p) aligned.get(source.path)!.push({ t: time, v: p.v });
    }
  }
  return { series: aligned, excluded: availability.excluded };
}
