import fs from "node:fs";
import path from "node:path";

/**
 * Server-side loader for the cell_bestof live product forecasts.
 *
 * Reads `live_forecasts/forecast_YYYY-MM-DD.json` produced by
 * `ops/live_forecast_day.py` (repo-local pipeline output). Mirrors the
 * path-resolution approach of `lib/morning/load-morning-packages.ts`.
 *
 * Per-ÜNB + per-technology hourly p50/p10/p90 in MW.
 */

export const FORECAST_TSOS = [
  { slug: "50hertz", label: "50Hertz" },
  { slug: "amprion", label: "Amprion" },
  { slug: "tennet", label: "TenneT" },
  { slug: "transnetbw", label: "TransnetBW" },
] as const;

export type ForecastTsoSlug = (typeof FORECAST_TSOS)[number]["slug"];

export const FORECAST_TECHS = [
  { key: "solar", label: "Solar" },
  { key: "wind_onshore", label: "Wind Onshore" },
  { key: "wind_offshore", label: "Wind Offshore" },
] as const;

export type ForecastTechKey = (typeof FORECAST_TECHS)[number]["key"];

export type TechHour = {
  hourUtc: string;
  p50: number | null;
  p10: number | null;
  p90: number | null;
};

export type TsoForecast = {
  slug: ForecastTsoSlug;
  label: string;
  technologies: Partial<Record<ForecastTechKey, TechHour[]>>;
};

export type CellBestofForecast = {
  date: string;
  generatedAtUtc: string | null;
  modelStack: string;
  byTso: TsoForecast[];
};

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function liveForecastsDir(): string {
  const override = process.env.CELL_BESTOF_FORECAST_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(
    repoRootFromWeb(),
    "WeatherForecast/day_ahead_forecast/evaluation/runs/EXP-CELL-BESTOF/live_forecasts",
  );
}

const FILENAME_RE = /^forecast_(\d{4}-\d{2}-\d{2})\.json$/;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function num(value: unknown): number | null {
  return isFiniteNumber(value) ? value : null;
}

/** Available delivery dates (newest first), excluding regen/backup variants. */
export function listCellBestofDates(): string[] {
  const dir = liveForecastsDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((name) => FILENAME_RE.exec(name)?.[1] ?? null)
    .filter((date): date is string => date !== null)
    .sort((a, b) => b.localeCompare(a));
}

type RawHour = {
  hour_utc?: unknown;
  p50_mw?: unknown;
  p10_mw?: unknown;
  p90_mw?: unknown;
};

function normalizeHours(raw: unknown): TechHour[] {
  if (!Array.isArray(raw)) return [];
  const out: TechHour[] = [];
  for (const entry of raw as RawHour[]) {
    const hourUtc = typeof entry?.hour_utc === "string" ? entry.hour_utc : null;
    if (!hourUtc) continue;
    out.push({
      hourUtc,
      p50: num(entry.p50_mw),
      p10: num(entry.p10_mw),
      p90: num(entry.p90_mw),
    });
  }
  return out.sort((a, b) => a.hourUtc.localeCompare(b.hourUtc));
}

/** Load one delivery date; null when the file is missing or unparseable. */
export function loadCellBestofForecast(date: string): CellBestofForecast | null {
  if (!FILENAME_RE.test(`forecast_${date}.json`)) return null;
  const filePath = path.join(liveForecastsDir(), `forecast_${date}.json`);
  if (!fs.existsSync(filePath)) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }

  const perTso = (parsed.per_tso ?? {}) as Record<string, Record<string, { hours?: unknown }>>;
  const byTso: TsoForecast[] = FORECAST_TSOS.map(({ slug, label }) => {
    const tsoEntry = perTso[slug] ?? {};
    const technologies: TsoForecast["technologies"] = {};
    for (const { key } of FORECAST_TECHS) {
      const hours = normalizeHours(tsoEntry[key]?.hours);
      if (hours.length > 0) technologies[key] = hours;
    }
    return { slug, label, technologies };
  });

  return {
    date,
    generatedAtUtc: typeof parsed.generated_at_utc === "string" ? parsed.generated_at_utc : null,
    modelStack:
      typeof parsed.inference_path === "string" && parsed.inference_path.length > 0
        ? parsed.inference_path
        : "cell_bestof",
    byTso,
  };
}
