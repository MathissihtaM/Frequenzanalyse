/**
 * Pure data preparation for the public dashboard overview (hero figures,
 * stacked generation/load/price chart, tomorrow outlook). No React, no fetch:
 * callers pass scalar points per logical blob path.
 */
import { dashboardAvailability, dashboardSource, dashboardAlignedSeries, DASHBOARD_SLOT_MS } from "./dashboard-completeness";
import { ZONE_NEIGHBORS, type SyncZoneCode } from "./zone-labels";
import { blobPathPhysicalExport, blobPathPhysicalImport } from "./physical-flows-aggregate";
import { MS_DAY, MS_HOUR } from "@/lib/time-units";

export type OverviewPoint = { t: number; v: number };
export type OverviewSeriesMap = ReadonlyMap<string, readonly OverviewPoint[]>;

export const OVERVIEW_PRICE_PATH = "market/prices/day_ahead.json";
export const OVERVIEW_LOAD_PATH = "load/actual_total_load.json";
export const OVERVIEW_LOAD_FORECAST_PATH = "load/load_forecast_day_ahead.json";
export const OVERVIEW_STORAGE_PATH = "generation/consumption/hydro_pumped_storage.json";
export function overviewPhysicalPaths(zone: SyncZoneCode): string[] {
  return ZONE_NEIGHBORS[zone].flatMap(nb => [blobPathPhysicalExport(nb), blobPathPhysicalImport(nb)]);
}
export const OVERVIEW_NET_POSITION_PATH = "market/net_position_day_ahead.json";
export const OVERVIEW_SOLAR_FORECAST_PATH = "generation/forecast/solar_day_ahead.json";
export const OVERVIEW_WIND_ONSHORE_FORECAST_PATH = "generation/forecast/wind_onshore_day_ahead.json";
export const OVERVIEW_WIND_OFFSHORE_FORECAST_PATH = "generation/forecast/wind_offshore_day_ahead.json";

export type OverviewGroupId =
  | "nuclear" | "other" | "gas" | "coal" | "renewableOther" | "windOffshore" | "windOnshore" | "solar";

export type OverviewGroup = {
  id: OverviewGroupId;
  /** ENTSO-E production types summed into this group. */
  psr: readonly string[];
  renewable: boolean;
  /** Weather-dependent output that the residual load subtracts. */
  variable: boolean;
};

/**
 * Stack order, bottom to top. Gas sits directly below biomass and hydro.
 */
export const OVERVIEW_GROUPS: readonly OverviewGroup[] = [
  { id: "nuclear", psr: ["B14"], renewable: false, variable: false },
  { id: "other", psr: ["B06", "B07", "B08", "B10", "B17", "B20"], renewable: false, variable: false },
  { id: "coal", psr: ["B02", "B05"], renewable: false, variable: false },
  { id: "gas", psr: ["B03", "B04"], renewable: false, variable: false },
  { id: "renewableOther", psr: ["B01", "B09", "B11", "B12", "B13", "B15"], renewable: true, variable: false },
  { id: "windOffshore", psr: ["B18"], renewable: true, variable: true },
  { id: "windOnshore", psr: ["B19"], renewable: true, variable: true },
  { id: "solar", psr: ["B16"], renewable: true, variable: true },
];

export function overviewGenerationPath(psr: string): string {
  return `generation/actual/${psr}.json`;
}

export const OVERVIEW_GENERATION_PATHS: readonly string[] = OVERVIEW_GROUPS.flatMap((group) =>
  group.psr.map(overviewGenerationPath),
);

export const OVERVIEW_BLOB_PATHS: readonly string[] = [
  ...OVERVIEW_GENERATION_PATHS,
  OVERVIEW_PRICE_PATH,
  OVERVIEW_LOAD_PATH,
  OVERVIEW_LOAD_FORECAST_PATH,
  OVERVIEW_STORAGE_PATH,
  OVERVIEW_SOLAR_FORECAST_PATH,
  OVERVIEW_WIND_ONSHORE_FORECAST_PATH,
  OVERVIEW_WIND_OFFSHORE_FORECAST_PATH,
];

function pointsOf(series: OverviewSeriesMap, path: string): readonly OverviewPoint[] {
  return series.get(path) ?? [];
}

/** Last point with `t <= at` (points sorted ascending). */
export function lastPointAtOrBefore(points: readonly OverviewPoint[], at: number): OverviewPoint | null {
  let lo = 0;
  let hi = points.length - 1;
  let found: OverviewPoint | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const point = points[mid]!;
    if (point.t <= at) {
      found = point;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** Mean per bucket; bucket index is counted from `originMs`. */
export function bucketMeans(
  points: readonly OverviewPoint[],
  originMs: number,
  bucketMs: number,
  bucketCount: number,
): (number | null)[] {
  const sums = new Array<number>(bucketCount).fill(0);
  const counts = new Array<number>(bucketCount).fill(0);
  for (const { t, v } of points) {
    if (!Number.isFinite(v)) continue;
    const index = Math.floor((t - originMs) / bucketMs);
    if (index < 0 || index >= bucketCount) continue;
    sums[index] += v;
    counts[index] += 1;
  }
  return sums.map((sum, index) => (counts[index]! > 0 ? sum / counts[index]! : null));
}

/**
 * Local calendar-day starts in `[startMs, endMs)`. Days are 23 or 25 hours long at the
 * daylight-saving changes, so daily buckets must not be fixed 24-hour steps.
 */
export function localDayStarts(startMs: number, endMs: number): number[] {
  const out: number[] = [];
  const first = new Date(startMs);
  for (let i = 0; i < 400; i += 1) {
    const t = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i).getTime();
    if (t >= endMs) break;
    if (t >= startMs) out.push(t);
  }
  return out;
}

/** Mean per bucket for explicit (variable-length) bucket starts; last bucket ends at `endMs`. */
export function bucketMeansByStarts(
  points: readonly OverviewPoint[],
  starts: readonly number[],
  endMs: number,
): (number | null)[] {
  const sums = new Array<number>(starts.length).fill(0);
  const counts = new Array<number>(starts.length).fill(0);
  for (const { t, v } of points) {
    if (!Number.isFinite(v) || starts.length === 0 || t < starts[0]! || t >= endMs) continue;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= t) lo = mid;
      else hi = mid - 1;
    }
    sums[lo] += v;
    counts[lo] += 1;
  }
  return sums.map((sum, index) => (counts[index]! > 0 ? sum / counts[index]! : null));
}

export type OverviewPriceStats = {
  mean: number;
  min: { t: number; price: number };
  max: { t: number; price: number };
};

/** Day-ahead market time unit since 1 Oct 2025 (SDAC 15-minute products). */
export const PRICE_SLOT_MS = MS_HOUR / 4;

/**
 * 15-minute prices inside `[startMs, endMs)`; null where no price is published.
 * Zones that still publish hourly keep their hourly value for all four slots of that hour.
 */
export function slotPrices(series: OverviewSeriesMap, startMs: number, endMs: number): (number | null)[] {
  const points = pointsOf(series, OVERVIEW_PRICE_PATH);
  const slots = Math.max(0, Math.round((endMs - startMs) / PRICE_SLOT_MS));
  const out = bucketMeans(points, startMs, PRICE_SLOT_MS, slots);
  let step = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const diff = points[i]!.t - points[i - 1]!.t;
    if (diff > 0 && diff < step) step = diff;
  }
  if (!(step > PRICE_SLOT_MS) || step > MS_HOUR) return out;
  return out.map((value, index) => {
    if (value != null) return value;
    const slotStart = startMs + index * PRICE_SLOT_MS;
    const prev = lastPointAtOrBefore(points, slotStart);
    return prev && slotStart - prev.t < step && Number.isFinite(prev.v) ? prev.v : null;
  });
}

export function priceStats(
  prices: readonly (number | null)[],
  startMs: number,
  stepMs: number = PRICE_SLOT_MS,
): OverviewPriceStats | null {
  let sum = 0;
  let n = 0;
  let min: OverviewPriceStats["min"] | null = null;
  let max: OverviewPriceStats["max"] | null = null;
  prices.forEach((price, index) => {
    if (price == null) return;
    const t = startMs + index * stepMs;
    sum += price;
    n += 1;
    if (!min || price < min.price) min = { t, price };
    if (!max || price > max.price) max = { t, price };
  });
  return n > 0 && min && max ? { mean: sum / n, min, max } : null;
}

export type OverviewMixEntry = { id: OverviewGroupId; mw: number; renewable: boolean };

export type OverviewNow = {
  price: { t: number; price: number } | null;
  today: OverviewPriceStats | null;
  tomorrow: OverviewPriceStats | null;
  /** Common reference time for every source in the generation-mix block. */
  mixAt: number | null;
  /** Groups with data, in stack order (bottom to top). */
  mix: OverviewMixEntry[];
  generationMw: number | null;
  renewableShare: number | null;
  loadMw: number | null;
  residualLoadMw: number | null;
  mixExcluded: string[];
  balance: {
    at: number | null; generationMw: number | null; loadMw: number | null;
    netImportMw: number | null; storageMw: number | null;
    residualLoadMw: number | null; coverageMw: number | null; differenceMw: number | null; excluded: string[];
  };
};

export type OverviewDayBounds = { todayStart: number; tomorrowStart: number; tomorrowEnd: number };

/** Local-day boundaries for `now`, DST-safe because they come from calendar dates. */
export function localDayBounds(now: number): OverviewDayBounds {
  const d = new Date(now);
  const start = (offsetDays: number) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays).getTime();
  return { todayStart: start(0), tomorrowStart: start(1), tomorrowEnd: start(2) };
}

export function buildOverviewNow(series: OverviewSeriesMap, now: number, bounds: OverviewDayBounds, zone: SyncZoneCode = "DE_LU"): OverviewNow {
  const pricePoint = lastPointAtOrBefore(pointsOf(series, OVERVIEW_PRICE_PATH), now);
  const price = pricePoint ? { t: pricePoint.t, price: pricePoint.v } : null;

  const generationPaths = OVERVIEW_GENERATION_PATHS.filter(path => (series.get(path)?.length ?? 0) > 0);
  const mixAvailability = dashboardAvailability(series, generationPaths, now);
  const mixAt = mixAvailability.at;
  const mixAtTime = (at: number | null, excluded: readonly string[]): OverviewMixEntry[] => {
    if (at == null) return [];
    return OVERVIEW_GROUPS.flatMap(group => {
      const points = group.psr.map(overviewGenerationPath)
        .filter(path => generationPaths.includes(path) && !excluded.includes(path))
        .map(path => dashboardSource(series, path).at(at));
      return points.some(p => p != null) ? [{ id: group.id,
        mw: points.reduce((sum, p) => sum + Math.max(0, p?.v ?? 0), 0), renewable: group.renewable }] : [];
    });
  };
  const mix = mixAtTime(mixAt, mixAvailability.excluded);
  const generationMw = mix.length ? mix.reduce((sum, entry) => sum + entry.mw, 0) : null;
  const renewableMw = mix.filter(entry => entry.renewable).reduce((sum, entry) => sum + entry.mw, 0);
  const physicalPaths = overviewPhysicalPaths(zone);
  const balanceAvailability = dashboardAvailability(series,
    [...generationPaths, OVERVIEW_LOAD_PATH, OVERVIEW_STORAGE_PATH, ...physicalPaths], now);
  const balanceAt = balanceAvailability.at;
  const value = (path: string) => balanceAt == null || balanceAvailability.excluded.includes(path)
    ? null : dashboardSource(series, path).at(balanceAt)?.v ?? null;
  const sum = (paths: readonly string[]) => {
    const values = paths.map(value);
    return values.length && values.every(v => v != null) ? values.reduce<number>((total, v) => total + (v ?? 0), 0) : null;
  };
  const balanceGeneration = sum(generationPaths);
  const loadMw = value(OVERVIEW_LOAD_PATH);
  const storageMw = value(OVERVIEW_STORAGE_PATH);
  const exports = sum(physicalPaths.filter(path => path.includes("/export_to_")));
  const imports = sum(physicalPaths.filter(path => path.includes("/import_from_")));
  const netImportMw = exports != null && imports != null ? imports - exports : null;
  const variablePaths = OVERVIEW_GROUPS.filter(group => group.variable).flatMap(group => group.psr.map(overviewGenerationPath))
    .filter(path => generationPaths.includes(path));
  const variableMw = sum(variablePaths);
  const residualLoadMw = loadMw != null && variableMw != null ? loadMw - variableMw : null;
  const coverageMw = balanceGeneration != null && netImportMw != null && storageMw != null
    ? balanceGeneration + netImportMw - storageMw : null;
  const differenceMw = loadMw != null && coverageMw != null ? loadMw - coverageMw : null;

  return {
    price,
    today: priceStats(slotPrices(series, bounds.todayStart, bounds.tomorrowStart), bounds.todayStart),
    tomorrow: priceStats(slotPrices(series, bounds.tomorrowStart, bounds.tomorrowEnd), bounds.tomorrowStart),
    mixAt,
    mix,
    generationMw,
    renewableShare: !mixAvailability.excluded.length && generationMw != null && generationMw > 0 ? renewableMw / generationMw : null,
    loadMw,
    residualLoadMw,
    mixExcluded: mixAvailability.excluded,
    balance: { at: balanceAt, generationMw: balanceGeneration, loadMw, netImportMw, storageMw,
      residualLoadMw, coverageMw, differenceMw, excluded: balanceAvailability.excluded },
  };
}

export type OverviewBucket = {
  t: number;
  /** MW per group, aligned with `groups`; null where no generation value exists. */
  generation: (number | null)[];
  totalMw: number | null;
  loadMw: number | null;
  price: number | null;
};

export type OverviewTimeline = {
  startMs: number;
  endMs: number;
  bucketMs: number;
  /** Groups that carry data in this window, in stack order. */
  groups: OverviewGroupId[];
  buckets: OverviewBucket[];
  excluded: string[];
  /** Day-ahead prices in 15-minute slots from `startMs`, independent of `bucketMs`. */
  prices: (number | null)[];
};

export function buildOverviewTimeline(
  series: OverviewSeriesMap,
  window: { startMs: number; endMs: number; bucketMs: number },
): OverviewTimeline {
  const { startMs, endMs, bucketMs } = window;
  const paths = [...OVERVIEW_GENERATION_PATHS.filter(path => (series.get(path)?.length ?? 0) > 0), OVERVIEW_LOAD_PATH, OVERVIEW_PRICE_PATH];
  const aligned = dashboardAlignedSeries(series, paths, startMs, endMs, Math.min(Date.now(), endMs - DASHBOARD_SLOT_MS));
  series = aligned.series;
  // Daily buckets follow local midnights (DST-safe); shorter buckets stay fixed-width.
  const dayStarts = bucketMs >= MS_DAY ? localDayStarts(startMs, endMs) : null;
  const count = dayStarts ? dayStarts.length : Math.max(0, Math.ceil((endMs - startMs) / bucketMs));
  const means = (points: readonly OverviewPoint[]) =>
    dayStarts ? bucketMeansByStarts(points, dayStarts, endMs) : bucketMeans(points, startMs, bucketMs, count);
  const perGroup = OVERVIEW_GROUPS.map((group) => {
    const parts = group.psr.map((psr) => means(pointsOf(series, overviewGenerationPath(psr))));
    const summed: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      let sum = 0;
      let has = false;
      for (const part of parts) {
        const value = part[i];
        if (value == null) continue;
        sum += Math.max(0, value);
        has = true;
      }
      summed.push(has ? sum : null);
    }
    return { id: group.id, values: summed, hasData: summed.some((value) => value != null) };
  }).filter((group) => group.hasData);

  const load = means(pointsOf(series, OVERVIEW_LOAD_PATH));
  const price = means(pointsOf(series, OVERVIEW_PRICE_PATH));

  const buckets: OverviewBucket[] = [];
  for (let i = 0; i < count; i += 1) {
    const generation = perGroup.map((group) => group.values[i] ?? null);
    // Every displayed source uses the same available quarter hours.
    const reported = generation.filter((value) => value != null).length;
    // The alignment has already enforced all required sources. An explicitly
    // omitted long-missing group may stay null while the remaining stack renders.
    const complete = reported > 0;
    buckets.push({
      t: dayStarts ? dayStarts[i]! : startMs + i * bucketMs,
      generation: complete ? generation : generation.map(() => null),
      totalMw: complete ? generation.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null,
      loadMw: load[i] ?? null,
      price: price[i] ?? null,
    });
  }
  return {
    startMs,
    endMs,
    bucketMs,
    excluded: aligned.excluded,
    groups: perGroup.map((group) => group.id),
    buckets,
    prices: slotPrices(series, startMs, endMs),
  };
}

/** Renewable share of generation for `[startMs, endMs)`, weighted by energy. */
export function renewableShareInWindow(timeline: OverviewTimeline, startMs: number, endMs: number): number | null {
  if (timeline.excluded.some(path => OVERVIEW_GENERATION_PATHS.includes(path))) return null;
  const renewableIndexes = timeline.groups
    .map((id, index) => (OVERVIEW_GROUPS.find((group) => group.id === id)?.renewable ? index : -1))
    .filter((index) => index >= 0);
  let renewable = 0;
  let total = 0;
  for (const bucket of timeline.buckets) {
    if (bucket.t < startMs || bucket.t >= endMs || bucket.totalMw == null) continue;
    total += bucket.totalMw;
    for (const index of renewableIndexes) renewable += bucket.generation[index] ?? 0;
  }
  return total > 0 ? renewable / total : null;
}

export type OverviewTomorrow = {
  startMs: number;
  excluded: string[];
  /** 15-minute day-ahead prices; index 0 is the first slot of tomorrow. */
  prices: (number | null)[];
  stats: OverviewPriceStats | null;
  /** Cheapest run of `windowHours` consecutive hours, on 15-minute boundaries. */
  cheapestWindow: { startMs: number; endMs: number; mean: number } | null;
  /** Hourly forecasts in MW. */
  solar: (number | null)[];
  windOnshore: (number | null)[];
  windOffshore: (number | null)[];
  load: (number | null)[];
  /** Forecast wind + solar energy over forecast load energy. */
  windSolarShare: number | null;
  loadPeak: { t: number; mw: number } | null;
};

export function buildOverviewTomorrow(
  series: OverviewSeriesMap,
  bounds: OverviewDayBounds,
  windowHours = 3,
): OverviewTomorrow {
  const startMs = bounds.tomorrowStart;
  const paths = [OVERVIEW_PRICE_PATH, ...[OVERVIEW_SOLAR_FORECAST_PATH, OVERVIEW_WIND_ONSHORE_FORECAST_PATH,
    OVERVIEW_WIND_OFFSHORE_FORECAST_PATH, OVERVIEW_LOAD_FORECAST_PATH].filter(path => series.has(path))];
  const latest = Math.max(startMs, ...paths.flatMap(path => pointsOf(series, path).filter(p => p.t >= startMs && p.t < bounds.tomorrowEnd).map(p => p.t)));
  const aligned = dashboardAlignedSeries(series, paths, startMs, bounds.tomorrowEnd, latest);
  series = aligned.series;
  const hours = Math.max(0, Math.round((bounds.tomorrowEnd - startMs) / MS_HOUR));
  const hourly = (path: string) => bucketMeans(pointsOf(series, path), startMs, MS_HOUR, hours);
  const prices = slotPrices(series, startMs, bounds.tomorrowEnd);
  const solar = hourly(OVERVIEW_SOLAR_FORECAST_PATH);
  const windOnshore = hourly(OVERVIEW_WIND_ONSHORE_FORECAST_PATH);
  const windOffshore = hourly(OVERVIEW_WIND_OFFSHORE_FORECAST_PATH);
  const load = hourly(OVERVIEW_LOAD_FORECAST_PATH);

  let cheapestWindow: OverviewTomorrow["cheapestWindow"] = null;
  const windowSlots = Math.round((windowHours * MS_HOUR) / PRICE_SLOT_MS);
  for (let i = 0; i + windowSlots <= prices.length; i += 1) {
    const slice = prices.slice(i, i + windowSlots);
    if (slice.some((price) => price == null)) continue;
    const mean = slice.reduce<number>((sum, price) => sum + (price ?? 0), 0) / windowSlots;
    if (!cheapestWindow || mean < cheapestWindow.mean) {
      cheapestWindow = {
        startMs: startMs + i * PRICE_SLOT_MS,
        endMs: startMs + (i + windowSlots) * PRICE_SLOT_MS,
        mean,
      };
    }
  }

  let variableSum = 0;
  let loadSum = 0;
  let loadPeak: OverviewTomorrow["loadPeak"] = null;
  for (let i = 0; i < hours; i += 1) {
    const loadMw = load[i];
    if (loadMw == null) continue;
    if (!loadPeak || loadMw > loadPeak.mw) loadPeak = { t: startMs + i * MS_HOUR, mw: loadMw };
    const parts = [solar[i], windOnshore[i], windOffshore[i]];
    if (parts.every((part) => part == null)) continue;
    variableSum += parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
    loadSum += loadMw;
  }

  return {
    startMs,
    excluded: aligned.excluded,
    prices,
    stats: priceStats(prices, startMs),
    cheapestWindow,
    solar,
    windOnshore,
    windOffshore,
    load,
    windSolarShare: !aligned.excluded.length && loadSum > 0 ? variableSum / loadSum : null,
    loadPeak,
  };
}

/** Round an axis maximum up to a value that splits into `steps` readable ticks. */
export function niceAxisMax(value: number, steps = 3): number {
  if (!Number.isFinite(value) || value <= 0) return steps;
  const rawStep = value / steps;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const candidates = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const factor = candidates.find((candidate) => candidate * magnitude >= rawStep) ?? 10;
  return factor * magnitude * steps;
}

export type OverviewRangeId = "today" | "week" | "month";

/** Chart window per range; all ranges end with the local day that contains `now`. */
export function overviewRangeWindow(
  range: OverviewRangeId,
  bounds: OverviewDayBounds,
): { startMs: number; endMs: number; bucketMs: number; days: number } {
  const days = range === "today" ? 1 : range === "week" ? 7 : 30;
  const end = new Date(bounds.tomorrowStart);
  const startMs = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days).getTime();
  const bucketMs = range === "today" ? MS_HOUR / 4 : range === "week" ? MS_HOUR : MS_DAY;
  return { startMs, endMs: bounds.tomorrowStart, bucketMs, days };
}

/** Overview cards a user can show, hide and reorder on the dashboard. */
export const DEFAULT_OVERVIEW_BLOCKS = ["price", "mix", "ramps", "week", "tomorrow", "neighbors"] as const;
export const OVERVIEW_BLOCKS = [...DEFAULT_OVERVIEW_BLOCKS, "demand", "forecastCheck", "borderLeaders", "negativePrices", "pumping", "loadTrade"] as const;
export type OverviewBlockId = (typeof OVERVIEW_BLOCKS)[number];

/** Keeps known ids once each, in stored order; `undefined` for missing/invalid data. */
export function parseOverviewBlocks(raw: unknown): OverviewBlockId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const known = new Set<string>(OVERVIEW_BLOCKS);
  const out: OverviewBlockId[] = [];
  for (const v of raw) {
    if (typeof v === "string" && known.has(v) && !out.includes(v as OverviewBlockId)) out.push(v as OverviewBlockId);
  }
  return out;
}
