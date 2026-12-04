import type {
  ActualsStatus,
  DailyScorecard,
  ScorecardCell,
  ScorecardListEntry,
  ScorecardNational,
  ScorecardRolling7d,
} from "@/lib/scorecard/types";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asActualsStatus(value: unknown): ActualsStatus {
  if (value === "complete" || value === "partial" || value === "pending") return value;
  return "pending";
}

function normalizeNational(raw: unknown, fallbackStatus: ActualsStatus): ScorecardNational {
  const o = asRecord(raw);
  if (!o) {
    return {
      status: fallbackStatus,
      maeModelMw: null,
      maeDaMw: null,
      skillPct: null,
      nHours: null,
      p10P90CoveragePct: null,
    };
  }
  return {
    status: asActualsStatus(o.status ?? fallbackStatus),
    maeModelMw: asNumber(o.mae_model_mw),
    maeDaMw: asNumber(o.mae_da_mw),
    skillPct: asNumber(o.skill_pct),
    nHours: asNumber(o.n_hours),
    p10P90CoveragePct: asNumber(o.p10_p90_coverage_pct),
  };
}

function normalizeCell(raw: unknown): ScorecardCell {
  const o = asRecord(raw);
  if (!o) {
    return {
      cellKey: "—",
      tech: "—",
      tso: "—",
      capMw: null,
      capWeightPct: null,
      weightSource: null,
      scorable: false,
      skillPct: null,
      mae: null,
      maeDa: null,
      n: null,
      p10P90CoveragePct: null,
    };
  }
  return {
    cellKey: asString(o.cell_key) ?? "—",
    tech: asString(o.tech) ?? "—",
    tso: asString(o.tso) ?? "—",
    capMw: asNumber(o.cap_mw),
    capWeightPct: asNumber(o.cap_weight_pct),
    weightSource: asString(o.weight_source),
    scorable: asBool(o.scorable),
    skillPct: asNumber(o.skill_pct),
    mae: asNumber(o.mae),
    maeDa: asNumber(o.mae_da),
    n: asNumber(o.n),
    p10P90CoveragePct: asNumber(o.p10_p90_coverage_pct),
  };
}

function normalizeRolling7d(raw: unknown): ScorecardRolling7d | null {
  const o = asRecord(raw);
  if (!o) return null;
  const weakest = asRecord(o.weakest_cell);
  return {
    windowDays: asNumber(o.window_days),
    nDaysAvailable: asNumber(o.n_days_available),
    status: asString(o.status),
    nationalZonalAsOfPct: asNumber(o.national_zonal_asof_pct),
    weakestCellKey: asString(weakest?.cell_key),
    weakestCellMeanSkillPct: asNumber(weakest?.mean_skill_pct),
  };
}

/** Parse raw JSON from T-824 scorecard files; missing fields → null / pending. */
export function normalizeScorecard(raw: unknown, fallbackDate?: string): DailyScorecard | null {
  const o = asRecord(raw);
  if (!o) return null;

  const targetDate = asString(o.target_date) ?? fallbackDate;
  if (!targetDate) return null;

  const actualsStatus = asActualsStatus(o.actuals_status);
  const cellsRaw = Array.isArray(o.cells) ? o.cells : [];
  const weakest = asRecord(o.weakest_cell_today);

  return {
    schemaVersion: asString(o.schema_version),
    targetDate,
    generatedAtUtc: asString(o.generated_at_utc),
    forecastSource: asString(o.forecast_source),
    actualsStatus,
    zonalAsOfPct: asNumber(o.zonal_asof_pct),
    zonalMeanSkillPct: asNumber(o.zonal_mean_skill_pct),
    trafficLight: asString(o.traffic_light),
    national: normalizeNational(o.national, actualsStatus),
    cells: cellsRaw.map(normalizeCell),
    rolling7d: normalizeRolling7d(o.rolling_7d),
    weakestCellToday: weakest
      ? {
          cellKey: asString(weakest.cell_key),
          skillPct: asNumber(weakest.skill_pct),
        }
      : null,
  };
}

export function toListEntry(card: DailyScorecard): ScorecardListEntry {
  return {
    date: card.targetDate,
    zonalAsOfPct: card.zonalAsOfPct,
    zonalMeanSkillPct: card.zonalMeanSkillPct,
    trafficLight: card.trafficLight,
    actualsStatus: card.actualsStatus,
    forecastSource: card.forecastSource,
  };
}
