import { dashboardSource, DASHBOARD_MISSING_LIMIT_MS } from "./dashboard-completeness";
import {
  OVERVIEW_GROUPS, OVERVIEW_STORAGE_PATH, OVERVIEW_SOLAR_FORECAST_PATH,
  OVERVIEW_WIND_ONSHORE_FORECAST_PATH, OVERVIEW_WIND_OFFSHORE_FORECAST_PATH,
  overviewGenerationPath, PRICE_SLOT_MS, slotPrices, type OverviewSeriesMap, type OverviewDayBounds,
} from "./dashboard-overview";
import { blobPathPhysicalExport, blobPathPhysicalImport } from "./physical-flows-aggregate";
import { MS_HOUR } from "./time-units";

/** Match all inputs on their coarsest delivery interval, without filling holes. */
function matched(series: OverviewSeriesMap, paths: string[], now: number, lag = 0) {
  if (!paths.length) return null;
  const sources = paths.map(path => dashboardSource(series, path));
  if (sources.some(s => !s.points.length)) return null;
  const step = Math.max(...sources.map(s => s.step));
  const mean = (source: typeof sources[number], t: number) => {
    let total = 0;
    for (let offset = 0; offset < step; offset += source.step) {
      const p = source.at(t + offset);
      if (!p || p.t > now) return null;
      total += p.v;
    }
    return total / (step / source.step);
  };
  for (let t = Math.floor(now / step) * step; t >= now - DASHBOARD_MISSING_LIMIT_MS; t -= step) {
    const values: number[] = [];
    for (const source of sources) {
      const value = mean(source, t);
      const previous = lag ? mean(source, t - lag) : 0;
      if (value == null || previous == null) break;
      values.push(value - previous);
    }
    if (values.length === sources.length) return { t, values };
  }
  return null;
}

export function generationChanges(series: OverviewSeriesMap, now: number) {
  const codes = OVERVIEW_GROUPS.flatMap(g => g.psr).filter(code => series.get(overviewGenerationPath(code))?.length);
  const m = matched(series, codes.map(overviewGenerationPath), now, 3 * MS_HOUR);
  if (!m) return null;
  const changes = codes.map((code, i) => ({ code, mw: m.values[i]! })).sort((a, b) => b.mw - a.mw);
  return { t: m.t, up: changes.find(c => c.mw > 0), down: changes.findLast(c => c.mw < 0) };
}

export function renewableComparison(series: OverviewSeriesMap, now: number, wind: boolean) {
  const pairs = wind ? [["B19", OVERVIEW_WIND_ONSHORE_FORECAST_PATH], ["B18", OVERVIEW_WIND_OFFSHORE_FORECAST_PATH]]
    : [["B16", OVERVIEW_SOLAR_FORECAST_PATH]];
  const relevant = pairs.map(([code, forecast]) => [overviewGenerationPath(code!), forecast!])
    .filter(paths => paths.some(path => series.get(path)?.length));
  const m = matched(series, relevant.flat(), now);
  if (!m) return null;
  const sum = (offset: number) => relevant.reduce((s, _, i) => s + m.values[2 * i + offset]!, 0);
  return { t: m.t, actual: sum(0), forecast: sum(1) };
}

export function strongestBorders(series: OverviewSeriesMap, now: number, neighbors: readonly string[]) {
  const m = matched(series, neighbors.flatMap(n => [blobPathPhysicalImport(n), blobPathPhysicalExport(n)]), now);
  if (!m) return null;
  const net = neighbors.map((zone, i) => ({ zone, mw: m.values[2*i]! - m.values[2*i+1]! })).sort((a,b) => b.mw-a.mw);
  return { t: m.t, incoming: net.find(n => n.mw > 0), outgoing: net.findLast(n => n.mw < 0) };
}

export function pumping(series: OverviewSeriesMap, now: number) {
  const m = matched(series, [overviewGenerationPath("B10"), OVERVIEW_STORAGE_PATH], now);
  return m && { t: m.t, production: m.values[0]!, charging: m.values[1]!, net: m.values[0]! - m.values[1]! };
}

export function negativePrices(series: OverviewSeriesMap, now: number, bounds: OverviewDayBounds) {
  const slots = slotPrices(series, bounds.todayStart, bounds.tomorrowEnd);
  const today = slots.slice(0, (bounds.tomorrowStart - bounds.todayStart) / PRICE_SLOT_MS);
  const current = Math.floor((now - bounds.todayStart) / PRICE_SLOT_MS);
  const index = slots.findIndex((v,i) => i >= current && v != null && v < 0);
  let end = index;
  while (end >= 0 && slots[end] != null && slots[end]! < 0) end++;
  return {
    hours: today.every(v => v != null) ? today.filter(v => v! < 0).length / 4 : null,
    start: index < 0 ? null : bounds.todayStart + index * PRICE_SLOT_MS,
    active: index >= 0 && index === current,
    end: end >= 0 && slots[end] != null ? bounds.todayStart + end * PRICE_SLOT_MS : null,
  };
}
