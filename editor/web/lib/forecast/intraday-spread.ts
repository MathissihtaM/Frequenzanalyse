import fs from "node:fs";
import path from "node:path";

/**
 * Server-side loader for intraday spread forecasts (EXP-IDS product).
 *
 * Reads `forecasts/spread_forecast_YYYY-MM-DD_<mode>.json` produced by
 * `WeatherForecast/intraday_price_forecast/ops/predict_daily.py` and daily
 * scorecards from `scorecards/`. Mirrors `lib/forecast/cell-bestof.ts`.
 */

export type SpreadHour = {
  hourUtc: string;
  hourCet: string;
  daEurMwh: number | null;
  spreadP50: number | null;
  spreadP10: number | null;
  spreadP90: number | null;
  idPriceP50: number | null;
  signal: "long_id" | "short_id" | "flat";
  confidence: number;
  highConfidence?: boolean;
  /** t3: IDA3 minus day-ahead spread (EUR/MWh). */
  ida3MinusDa?: number | null;
  /** morning: IDA1 minus day-ahead spread (EUR/MWh). */
  idaMinusDa?: number | null;
  /** t3/morning: model spread signal before auction override. */
  signalModel?: string;
};

export type SpreadForecast = {
  date: string;
  mode: string;
  generatedAtUtc: string;
  nQh: number;
  summary: {
    spreadP50Mean: number;
    nLong: number;
    nShort: number;
    nHighConfidence?: number;
    /** t3: hours where signal follows IDA3 direction. */
    nSignalFollowsIda3?: number;
    /** morning: QH with |IDA1−DA| ≥ 4 € (IDS-160). */
    nIda1Thr4?: number;
  };
  hours: SpreadHour[];
};

export type SpreadScorecard = {
  date: string;
  mode: string;
  skillPct: number | null;
  signHit: number;
  netto: number;
};

function forecastsDir(): string {
  const override = process.env.INTRADAY_SPREAD_FORECAST_DIR?.trim();
  if (override) return path.resolve(override);
  return path.resolve(
    process.cwd(),
    "..",
    "WeatherForecast/intraday_price_forecast/forecasts",
  );
}

function scorecardsDir(): string {
  return path.resolve(
    process.cwd(),
    "..",
    "WeatherForecast/intraday_price_forecast/scorecards",
  );
}

const FILENAME_RE = /^spread_forecast_(\d{4}-\d{2}-\d{2})_(gate|postida|morning|t3)\.json$/;

export function listSpreadForecasts(): { date: string; mode: string }[] {
  const dir = forecastsDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((name) => {
      const m = FILENAME_RE.exec(name);
      return m ? { date: m[1], mode: m[2] } : null;
    })
    .filter((x): x is { date: string; mode: string } => x !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function loadSpreadForecast(date: string, mode: string): SpreadForecast | null {
  const filePath = path.join(forecastsDir(), `spread_forecast_${date}_${mode}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return {
      date: raw.delivery_date,
      mode: raw.mode,
      generatedAtUtc: raw.generated_at_utc,
      nQh: raw.n_qh,
      summary: {
        spreadP50Mean: raw.summary?.spread_p50_mean ?? 0,
        nLong: raw.summary?.n_long ?? 0,
        nShort: raw.summary?.n_short ?? 0,
        nHighConfidence: raw.summary?.n_high_confidence,
        nSignalFollowsIda3: raw.summary?.n_signal_follows_ida3,
        nIda1Thr4: raw.summary?.n_ida1_thr4,
      },
      hours: (raw.hours ?? []).map((h: Record<string, unknown>) => ({
        hourUtc: h.hour_utc,
        hourCet: h.hour_cet,
        daEurMwh: h.da_eur_mwh,
        spreadP50: h.spread_p50,
        spreadP10: h.spread_p10,
        spreadP90: h.spread_p90,
        idPriceP50: h.id_price_p50,
        signal: h.signal,
        confidence: h.confidence,
        highConfidence: h.high_confidence as boolean | undefined,
        ida3MinusDa: h.ida3_minus_da as number | null | undefined,
        idaMinusDa: h.ida_minus_da as number | null | undefined,
        signalModel: h.signal_model as string | undefined,
      })),
    };
  } catch {
    return null;
  }
}

export function loadSpreadScorecards(limit = 30): SpreadScorecard[] {
  const idx = path.join(scorecardsDir(), "index.jsonl");
  if (!fs.existsSync(idx)) return [];
  const byKey = new Map<string, SpreadScorecard>();
  for (const line of fs.readFileSync(idx, "utf8").split("\n").filter(Boolean)) {
    try {
      const j = JSON.parse(line);
      const entry: SpreadScorecard = {
        date: j.date,
        mode: j.mode,
        skillPct: j.skill_pct,
        signHit: j.sign_hit,
        netto: j.netto,
      };
      byKey.set(`${entry.date}|${entry.mode}`, entry);
    } catch {
      // skip malformed lines
    }
  }
  return [...byKey.values()].slice(-limit);
}
