import { MS_HOUR } from "@/lib/time-units";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { seriesPointsFromDoc } from "@/lib/entsoe-series";

/** Buckets timestamps to UTC hour start ms. */
export function hourBucketMs(ms: number): number {
  return Math.floor(ms / MS_HOUR) * MS_HOUR;
}

export function scalarPointsFromDoc(doc: EntsoeScalarSeriesDoc): { t: number; v: number }[] {
  return seriesPointsFromDoc(doc).map((p) => ({ t: p.t, v: p.mw }));
}

/** Average values that fall in the same UTC hour (handles duplicate or sub-hourly points). */
export function averageByHour(points: { t: number; v: number }[]): Map<number, number> {
  return averageByInterval(points, MS_HOUR);
}

/** Keep quarter-hour values distinct; finer sources are averaged within each 15-minute interval. */
export function averageByQuarterHour(points: { t: number; v: number }[]): Map<number, number> {
  return averageByInterval(points, MS_HOUR / 4);
}

/**
 * Quarter-hour series for charts that mix 15-minute and hourly sources: an hourly (or 30-minute)
 * value is repeated for each quarter hour it covers, so lines stay continuous next to 15-minute data.
 */
export function quarterHourSeries(points: { t: number; v: number }[]): Map<number, number> {
  const quarter = MS_HOUR / 4;
  const out = averageByQuarterHour(points);
  const keys = [...out.keys()].sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < keys.length; i += 1) step = Math.min(step, keys[i]! - keys[i - 1]!);
  if (!(step > quarter) || step > MS_HOUR) return out;
  for (const k of keys) {
    const v = out.get(k)!;
    for (let s = k + quarter; s < k + step; s += quarter) if (!out.has(s)) out.set(s, v);
  }
  return out;
}

function averageByInterval(points: { t: number; v: number }[], intervalMs: number): Map<number, number> {
  const acc = new Map<number, { sum: number; n: number }>();
  for (const { t, v } of points) {
    if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
    const h = Math.floor(t / intervalMs) * intervalMs;
    const cur = acc.get(h) ?? { sum: 0, n: 0 };
    cur.sum += v;
    cur.n += 1;
    acc.set(h, cur);
  }
  const out = new Map<number, number>();
  for (const [h, { sum, n }] of acc) {
    if (n > 0) out.set(h, sum / n);
  }
  return out;
}

export function mergeHourlyMapsToRows(
  mapsWithKeys: { map: Map<number, number>; dataKey: string }[],
): Array<{ t: number } & Record<string, number | undefined>> {
  const keys = new Set<number>();
  for (const { map } of mapsWithKeys) {
    for (const k of map.keys()) keys.add(k);
  }
  const sorted = [...keys].sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < sorted.length; i += 1) step = Math.min(step, sorted[i]! - sorted[i - 1]!);
  const out: Array<{ t: number } & Record<string, number | undefined>> = [];
  sorted.forEach((t, i) => {
    // An empty row inside a gap makes the chart break the line instead of bridging missing data.
    const prev = sorted[i - 1];
    if (prev !== undefined && Number.isFinite(step) && t - prev > 3 * step) out.push({ t: prev + step });
    const row: { t: number } & Record<string, number | undefined> = { t };
    for (const { map, dataKey } of mapsWithKeys) {
      row[dataKey] = map.get(t);
    }
    out.push(row);
  });
  return out;
}

/** Sum hourly buckets across maps only where all maps have that hour. */
export function sumHourlyMapsIntersection(maps: Map<number, number>[]): Map<number, number> {
  if (maps.length === 0) return new Map();
  let keys = [...maps[0].keys()];
  for (let i = 1; i < maps.length; i++) {
    keys = keys.filter((k) => maps[i].has(k));
  }
  const out = new Map<number, number>();
  for (const k of keys) {
    out.set(k, maps.reduce((s, m) => s + (m.get(k) ?? 0), 0));
  }
  return out;
}

/** Hour keys present in every map. */
export function intersectHourlyMapKeys(maps: Map<number, number>[]): number[] {
  if (maps.length === 0) return [];
  let keys = [...maps[0].keys()];
  for (let i = 1; i < maps.length; i++) {
    keys = keys.filter((k) => maps[i].has(k));
  }
  return keys.sort((a, b) => a - b);
}

/** Merge hourly maps; keep only hours where every series has a value. */
export function mergeHourlyMapsToRowsIntersection(
  mapsWithKeys: { map: Map<number, number>; dataKey: string }[],
): Array<{ t: number } & Record<string, number | undefined>> {
  if (mapsWithKeys.length === 0) return [];
  const keys = intersectHourlyMapKeys(mapsWithKeys.map(({ map }) => map));
  return keys.map((t) => {
    const row: { t: number } & Record<string, number | undefined> = { t };
    for (const { map, dataKey } of mapsWithKeys) {
      row[dataKey] = map.get(t);
    }
    return row;
  });
}

/** Hourly bucket with sub-hourly completeness (ENTSO-E: 4 × 15 min). */
export type HourlyBucket = {
  avg: number;
  quarters: number;
};

export const FORECAST_DELTA_GESAMT_FORECAST_PATH = "generation/forecast/total_day_ahead.json";
export const FORECAST_DELTA_GESAMT_ACTUAL_PATH = "generation/actual/total.json";

/** Quality gate defaults (see Jahresanalyse 2015–2026). */
export const FORECAST_DELTA_QUALITY_DEFAULTS = {
  minQuartersPerHour: 4,
  /** >15 GW |Δ| only in Ausreißer-Clustern (z. B. Apr 2026). */
  maxAbsDeltaMw: 15_000,
  maxGenerationMw: 85_000,
  minGenerationMw: -100,
} as const;

export type ForecastDeltaQualityContext = {
  forecastPaths?: readonly string[];
  actualPaths?: readonly string[];
  minQuartersPerHour?: number;
  maxAbsDeltaMw?: number;
};

export type ForecastActualDeltaRow = {
  t: number;
  forecastMw: number;
  actualMw: number;
  deltaMw: number;
  /** Δ/Prognose/Ist auf 0 gesetzt wegen Datenqualitätsverdacht. */
  qualityFiltered?: boolean;
  qualityReason?: string;
  rawForecastMw?: number;
  rawActualMw?: number;
  rawDeltaMw?: number;
};

export type SummedHourlyBucket = {
  avg: number;
  minQuarters: number;
};

/** Average values per UTC hour; tracks 15-min point count. */
export function averageByHourDetailed(points: { t: number; v: number }[]): Map<number, HourlyBucket> {
  const acc = new Map<number, { sum: number; n: number }>();
  for (const { t, v } of points) {
    if (!Number.isFinite(v)) continue;
    const h = hourBucketMs(t);
    const cur = acc.get(h) ?? { sum: 0, n: 0 };
    cur.sum += v;
    cur.n += 1;
    acc.set(h, cur);
  }
  const out = new Map<number, HourlyBucket>();
  for (const [h, { sum, n }] of acc) {
    if (n > 0) out.set(h, { avg: sum / n, quarters: n });
  }
  return out;
}

/** Sum hourly buckets where every map has the hour; minQuarters = minimum across maps. */
export function sumHourlyBucketsIntersection(
  maps: Map<number, HourlyBucket>[],
): Map<number, SummedHourlyBucket> {
  if (maps.length === 0) return new Map();
  let keys = [...maps[0].keys()];
  for (let i = 1; i < maps.length; i++) {
    keys = keys.filter((k) => maps[i].has(k));
  }
  const out = new Map<number, SummedHourlyBucket>();
  for (const k of keys) {
    out.set(k, {
      avg: maps.reduce((s, m) => s + m.get(k)!.avg, 0),
      minQuarters: Math.min(...maps.map((m) => m.get(k)!.quarters)),
    });
  }
  return out;
}

export function isGesamtForecastDeltaComparison(ctx?: ForecastDeltaQualityContext): boolean {
  return (
    ctx?.forecastPaths?.includes(FORECAST_DELTA_GESAMT_FORECAST_PATH) === true &&
    ctx?.actualPaths?.includes(FORECAST_DELTA_GESAMT_ACTUAL_PATH) === true
  );
}

/** Returns a filter reason, or null if the hour looks usable. */
export function suspectForecastDeltaReason(
  forecastMw: number,
  actualMw: number,
  meta: { minForecastQuarters: number; minActualQuarters: number },
  ctx?: ForecastDeltaQualityContext,
): string | null {
  const minQ = ctx?.minQuartersPerHour ?? FORECAST_DELTA_QUALITY_DEFAULTS.minQuartersPerHour;
  const maxDelta = ctx?.maxAbsDeltaMw ?? FORECAST_DELTA_QUALITY_DEFAULTS.maxAbsDeltaMw;
  const { maxGenerationMw, minGenerationMw } = FORECAST_DELTA_QUALITY_DEFAULTS;

  if (!Number.isFinite(forecastMw) || !Number.isFinite(actualMw)) {
    return "non_finite";
  }
  if (meta.minForecastQuarters < minQ || meta.minActualQuarters < minQ) {
    return "incomplete_hour";
  }
  if (forecastMw < minGenerationMw || actualMw < minGenerationMw) {
    return "negative_generation";
  }
  if (forecastMw > maxGenerationMw || actualMw > maxGenerationMw) {
    return "implausible_level";
  }
  if (isGesamtForecastDeltaComparison(ctx)) {
    return "gesamt_mismatch";
  }

  const deltaMw = forecastMw - actualMw;
  if (Math.abs(deltaMw) > maxDelta) {
    return "extreme_delta";
  }

  return null;
}

const QUALITY_REASON_LABEL_DE: Record<string, string> = {
  non_finite: "ungültige Werte",
  incomplete_hour: "unvollständige Stunde",
  negative_generation: "negative Erzeugung",
  implausible_level: "unplausible Leistung",
  gesamt_mismatch: "Gesamt-Prognose ≠ Gesamt-Ist",
  extreme_delta: "extreme Abweichung",
};

export function forecastDeltaQualityReasonLabel(reason: string): string {
  return QUALITY_REASON_LABEL_DE[reason] ?? reason;
}

function applyQualityZero(row: Omit<ForecastActualDeltaRow, "qualityFiltered">, reason: string): ForecastActualDeltaRow {
  return {
    ...row,
    rawForecastMw: row.forecastMw,
    rawActualMw: row.actualMw,
    rawDeltaMw: row.deltaMw,
    forecastMw: 0,
    actualMw: 0,
    deltaMw: 0,
    qualityFiltered: true,
    qualityReason: reason,
  };
}

/** Delta = forecast − actual; suspicious hours → Δ/Prognose/Ist = 0. */
export function buildForecastActualDeltaRowsFromBuckets(
  forecastMap: Map<number, SummedHourlyBucket>,
  actualMap: Map<number, SummedHourlyBucket>,
  ctx?: ForecastDeltaQualityContext,
): ForecastActualDeltaRow[] {
  const keys = intersectHourlyMapKeys([
    new Map([...forecastMap.entries()].map(([k, v]) => [k, v.avg])),
    new Map([...actualMap.entries()].map(([k, v]) => [k, v.avg])),
  ]);

  return keys.map((t) => {
    const f = forecastMap.get(t)!;
    const a = actualMap.get(t)!;
    const base = {
      t,
      forecastMw: f.avg,
      actualMw: a.avg,
      deltaMw: f.avg - a.avg,
    };
    const reason = suspectForecastDeltaReason(f.avg, a.avg, {
      minForecastQuarters: f.minQuarters,
      minActualQuarters: a.minQuarters,
    }, ctx);
    if (reason) {
      return applyQualityZero(base, reason);
    }
    return base;
  });
}

/** Delta = forecast − actual; only hours with both values (simple maps, no quarter metadata). */
export function buildForecastActualDeltaRows(
  forecastMap: Map<number, number>,
  actualMap: Map<number, number>,
  ctx?: ForecastDeltaQualityContext,
): ForecastActualDeltaRow[] {
  const toBucket = (m: Map<number, number>) => {
    const out = new Map<number, SummedHourlyBucket>();
    for (const [k, avg] of m) {
      out.set(k, { avg, minQuarters: FORECAST_DELTA_QUALITY_DEFAULTS.minQuartersPerHour });
    }
    return out;
  };
  return buildForecastActualDeltaRowsFromBuckets(toBucket(forecastMap), toBucket(actualMap), ctx);
}
