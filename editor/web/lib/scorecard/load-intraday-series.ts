import fs from "node:fs";
import path from "node:path";

import { deliveryDayHours, normalizeUtcHour } from "@/lib/scorecard/delivery-hours";
import {
  parseCellKey,
  readZonalSeriesForHours,
  ROUTING_CELL_KEYS,
  sumSeries,
  TSO_SLUGS,
} from "@/lib/scorecard/entsoe-store";
import { loadScorecard } from "@/lib/scorecard/load-scorecards";

export type IntradaySeriesFlags = {
  forecast: boolean;
  da: boolean;
  actual: boolean;
  band: boolean;
};

export type IntradaySeries = {
  hoursUtc: string[];
  labelsBerlin: string[];
  oursMw: (number | null)[];
  daMw: (number | null)[];
  actualMw: (number | null)[];
  p10Mw?: (number | null)[];
  p90Mw?: (number | null)[];
  available: boolean;
  flags: IntradaySeriesFlags;
  cellKey: string | null;
  cellOptions: { cellKey: string; label: string }[];
  sources: {
    forecastPath: string | null;
    daPath: string | null;
    daSource: "snapshot" | "csv" | null;
    actualSource: "csv" | null;
  };
};

const DAY_AHEAD_REL = "WeatherForecast/day_ahead_forecast";

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function dayAheadRoot(): string {
  return path.join(repoRootFromWeb(), DAY_AHEAD_REL);
}

function readJsonFile(absPath: string): unknown {
  if (!fs.existsSync(absPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(absPath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumberArray(value: unknown): (number | null)[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));
}

function resolveForecastPath(date: string, scorecardRaw: Record<string, unknown> | null): string | null {
  const artifact = scorecardRaw?.forecast_artifact;
  if (typeof artifact === "string" && artifact.trim()) {
    return path.join(dayAheadRoot(), artifact);
  }
  const live = path.join(dayAheadRoot(), "evaluation/runs/EXP-CELL-BESTOF/live_forecasts", `forecast_${date}.json`);
  if (fs.existsSync(live)) return live;
  const shadow = path.join(dayAheadRoot(), "evaluation/runs/EXP-CELL-BESTOF/shadow_track", `${date}.json`);
  if (fs.existsSync(shadow)) return shadow;
  return null;
}

function resolveDaSnapshotPath(date: string, scorecardRaw: Record<string, unknown> | null): string | null {
  const daMeta = asRecord(scorecardRaw?.da_meta);
  const rel = daMeta?.da_path;
  if (typeof rel === "string" && rel.trim()) {
    return path.join(dayAheadRoot(), rel);
  }
  const defaultPath = path.join(dayAheadRoot(), "data/ops_internal/da_snapshots", `da_${date}.json`);
  return fs.existsSync(defaultPath) ? defaultPath : null;
}

function readScorecardRaw(date: string): Record<string, unknown> | null {
  const pipelineDir = path.join(dayAheadRoot(), "evaluation/runs/EXP-CELL-BESTOF/scorecards");
  const fixturesDir = path.join(process.cwd(), "fixtures/scorecards");
  for (const dir of [pipelineDir, fixturesDir]) {
    const raw = readJsonFile(path.join(dir, `${date}.json`));
    if (raw) return asRecord(raw);
  }
  if (!loadScorecard(date)) return null;
  return null;
}

type BandArrays = { p50: (number | null)[]; p10?: (number | null)[]; p90?: (number | null)[] };

function extractNationalForecast(payload: Record<string, unknown>): BandArrays | null {
  const national = asRecord(payload.national);
  const p50 = asNumberArray(national?.p50_mw);
  if (!p50 || p50.length !== 24) return null;
  return {
    p50,
    p10: asNumberArray(national?.p10_mw) ?? undefined,
    p90: asNumberArray(national?.p90_mw) ?? undefined,
  };
}

function extractCellForecast(payload: Record<string, unknown>, cellKey: string): BandArrays | null {
  const parsed = parseCellKey(cellKey);
  if (!parsed) return null;
  const slug = TSO_SLUGS[parsed.tso];
  if (!slug) return null;

  const perTso = asRecord(payload.per_tso);
  const tsoBucket = asRecord(perTso?.[slug]);
  const techBucket = asRecord(tsoBucket?.[parsed.tech]);
  if (!techBucket) return null;

  const p50Direct = asNumberArray(techBucket.p50_mw);
  if (p50Direct && p50Direct.length === 24) {
    return {
      p50: p50Direct,
      p10: asNumberArray(techBucket.p10_mw) ?? undefined,
      p90: asNumberArray(techBucket.p90_mw) ?? undefined,
    };
  }

  const hours = Array.isArray(techBucket.hours) ? techBucket.hours : [];
  if (hours.length !== 24) return null;
  const p50: (number | null)[] = [];
  const p10: (number | null)[] = [];
  const p90: (number | null)[] = [];
  for (const row of hours) {
    const o = asRecord(row);
    p50.push(typeof o?.p50_mw === "number" ? o.p50_mw : null);
    p10.push(typeof o?.p10_mw === "number" ? o.p10_mw : null);
    p90.push(typeof o?.p90_mw === "number" ? o.p90_mw : null);
  }
  return { p50, p10, p90 };
}

function listCellOptions(payload: Record<string, unknown> | null): { cellKey: string; label: string }[] {
  if (!payload) return [];
  const perTso = asRecord(payload.per_tso);
  if (!perTso) return [];
  const out: { cellKey: string; label: string }[] = [];
  for (const cellKey of ROUTING_CELL_KEYS) {
    const parsed = parseCellKey(cellKey);
    if (!parsed) continue;
    const slug = TSO_SLUGS[parsed.tso];
    const techBucket = asRecord(asRecord(perTso[slug])?.[parsed.tech]);
    if (!techBucket) continue;
    if (techBucket.p50_mw || techBucket.hours) {
      out.push({ cellKey, label: cellKey.replace("_", " ") });
    }
  }
  return out;
}

function loadDaFromSnapshot(
  snapshotPath: string,
  hoursUtc: string[],
  cellKey: string | null,
): (number | null)[] | null {
  const raw = readJsonFile(snapshotPath);
  const doc = asRecord(raw);
  const canonical = asRecord(doc?.canonical);
  const series = asRecord(canonical?.series);
  if (!series) return null;

  const hourIndex = new Map(hoursUtc.map((h, i) => [normalizeUtcHour(h), i]));
  const sums = hoursUtc.map(() => null as number | null);

  const cells = cellKey ? [cellKey] : [...ROUTING_CELL_KEYS];
  for (const ck of cells) {
    const parsed = parseCellKey(ck);
    if (!parsed) continue;
    const tsoBucket = asRecord(series[parsed.tso]);
    const cell = asRecord(tsoBucket?.[parsed.tech]);
    if (!cell) continue;
    const snapHours = Array.isArray(cell.hours_utc) ? cell.hours_utc : [];
    const daValues = Array.isArray(cell.da_mw) ? cell.da_mw : [];
    for (let i = 0; i < snapHours.length; i += 1) {
      const idx = hourIndex.get(normalizeUtcHour(String(snapHours[i])));
      if (idx === undefined) continue;
      const v = daValues[i];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      sums[idx] = (sums[idx] ?? 0) + v;
    }
  }

  return sums.some((v) => v !== null) ? sums : null;
}

function loadDaFromCsv(
  date: string,
  hoursUtc: string[],
  cellKey: string | null,
): (number | null)[] {
  const year = date.slice(0, 4);
  const repoRoot = repoRootFromWeb();
  const cells = cellKey ? [cellKey] : [...ROUTING_CELL_KEYS];
  const rows: (number | null)[][] = [];
  for (const ck of cells) {
    const parsed = parseCellKey(ck);
    if (!parsed) continue;
    rows.push(readZonalSeriesForHours(repoRoot, parsed.tso, parsed.tech, "A69", year, hoursUtc));
  }
  return sumSeries(rows);
}

function loadActualFromCsv(date: string, hoursUtc: string[], cellKey: string | null): (number | null)[] {
  const year = date.slice(0, 4);
  const repoRoot = repoRootFromWeb();
  const cells = cellKey ? [cellKey] : [...ROUTING_CELL_KEYS];
  const rows: (number | null)[][] = [];
  for (const ck of cells) {
    const parsed = parseCellKey(ck);
    if (!parsed) continue;
    rows.push(readZonalSeriesForHours(repoRoot, parsed.tso, parsed.tech, "A75", year, hoursUtc));
  }
  return sumSeries(rows);
}

function hasFinite(values: (number | null)[]): boolean {
  return values.some((v) => v !== null && Number.isFinite(v));
}

/** Load 24h national or zonal intraday comparison series for a scorecard date. */
export function loadIntradaySeries(date: string, cellKey: string | null = null): IntradaySeries {
  const { hoursUtc, labelsBerlin } = deliveryDayHours(date);
  const scorecardRaw = readScorecardRaw(date);
  const forecastPath = resolveForecastPath(date, scorecardRaw);
  const daPath = resolveDaSnapshotPath(date, scorecardRaw);

  const forecastPayload = forecastPath ? asRecord(readJsonFile(forecastPath)) : null;
  const cellOptions = listCellOptions(forecastPayload);

  const forecast =
    cellKey && forecastPayload
      ? extractCellForecast(forecastPayload, cellKey)
      : forecastPayload
        ? extractNationalForecast(forecastPayload)
        : null;

  let daMw: (number | null)[] = hoursUtc.map(() => null);
  let daSource: "snapshot" | "csv" | null = null;
  if (daPath) {
    const fromSnap = loadDaFromSnapshot(daPath, hoursUtc, cellKey);
    if (fromSnap && hasFinite(fromSnap)) {
      daMw = fromSnap;
      daSource = "snapshot";
    }
  }
  if (!hasFinite(daMw)) {
    daMw = loadDaFromCsv(date, hoursUtc, cellKey);
    daSource = hasFinite(daMw) ? "csv" : null;
  }

  const actualMw = loadActualFromCsv(date, hoursUtc, cellKey);

  const flags: IntradaySeriesFlags = {
    forecast: forecast !== null && hasFinite(forecast.p50),
    da: hasFinite(daMw),
    actual: hasFinite(actualMw),
    band: Boolean(forecast?.p10 && forecast?.p90 && hasFinite(forecast.p10) && hasFinite(forecast.p90)),
  };

  const available = flags.forecast && (flags.da || flags.actual);

  return {
    hoursUtc,
    labelsBerlin,
    oursMw: forecast?.p50 ?? hoursUtc.map(() => null),
    daMw,
    actualMw,
    p10Mw: forecast?.p10,
    p90Mw: forecast?.p90,
    available,
    flags,
    cellKey,
    cellOptions,
    sources: {
      forecastPath,
      daPath: daSource === "snapshot" ? daPath : null,
      daSource,
      actualSource: flags.actual ? "csv" : null,
    },
  };
}

export type IntradayAvailabilityRow = {
  date: string;
  forecast: boolean;
  da: boolean;
  actual: boolean;
  chart: boolean;
};

/** Matrix: which dates have hourly series for the intraday chart. */
export function intradayAvailabilityMatrix(dates: string[]): IntradayAvailabilityRow[] {
  return dates.map((date) => {
    const s = loadIntradaySeries(date);
    return {
      date,
      forecast: s.flags.forecast,
      da: s.flags.da,
      actual: s.flags.actual,
      chart: s.available,
    };
  });
}
