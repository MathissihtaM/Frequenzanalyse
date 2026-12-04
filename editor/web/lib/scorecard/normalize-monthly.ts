import { operationText } from "@/lib/i18n/operations";
import { formatNumber } from "@/lib/i18n/format";
import type {
  MonthlyDayExtreme,
  MonthlySummary,
  MonthlySummaryEntry,
  MonthlyWorstCell,
} from "@/lib/scorecard/monthly-types";

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

function calendarDaysInMonth(month: string): number | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) return null;
  return new Date(year, mon, 0).getDate();
}

function parseGateCViolations(status: string): { cells: number; zonal: number } | null {
  const m = /FAIL\s*\((\d+)c\+(\d+)z\)/i.exec(status);
  if (!m) return null;
  return { cells: Number(m[1]), zonal: Number(m[2]) };
}

function normalizeDayExtreme(raw: unknown): MonthlyDayExtreme {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    date: str(o.date) ?? "",
    zonalAsOfPct: num(o.zonal_asof_pct),
  };
}

function normalizeWorstCell(raw: unknown): MonthlyWorstCell | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const cellKey = str(o.cell_key);
  if (!cellKey) return null;
  return { cellKey, meanSkillPct: num(o.mean_skill_pct) };
}

function normalizeMonthEntry(raw: unknown): MonthlySummaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const month = str(o.month);
  if (!month) return null;

  const nDays = num(o.n_days) ?? 0;
  const calendarDays = calendarDaysInMonth(month);
  const gateCStatus = str(o.gate_c_status) ?? "—";
  const gateCPass = gateCStatus.toUpperCase().startsWith("PASS");

  return {
    month,
    nDays,
    nScored: num(o.n_scored) ?? 0,
    meanZonalAsOfPct: num(o.mean_zonal_asof_pct),
    meanZonalMeanPct: num(o.mean_zonal_mean_pct),
    meanNationalSkillPct: num(o.mean_national_skill_pct),
    bestDay: normalizeDayExtreme(o.best_day),
    worstDay: normalizeDayExtreme(o.worst_day),
    gateCStatus,
    gateCPass,
    gateCViolations: parseGateCViolations(gateCStatus),
    worstCellMonthly: normalizeWorstCell(o.worst_cell_monthly),
    isHistoricalReplay: month.startsWith("2025-"),
    isIncomplete: calendarDays !== null && nDays < calendarDays,
  };
}

export function normalizeMonthlySummary(raw: unknown): MonthlySummary | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const monthsRaw = Array.isArray(o.months) ? o.months : [];
  const months = monthsRaw
    .map(normalizeMonthEntry)
    .filter((m): m is MonthlySummaryEntry => m !== null)
    .sort((a, b) => b.month.localeCompare(a.month));

  if (months.length === 0) return null;

  const dateRangeRaw =
    o.date_range && typeof o.date_range === "object"
      ? (o.date_range as Record<string, unknown>)
      : {};

  return {
    task: str(o.task),
    generatedAtUtc: str(o.generated_at_utc),
    totalScorecards: num(o.total_scorecards),
    dateRange: {
      min: str(dateRangeRaw.min),
      max: str(dateRangeRaw.max),
    },
    months,
  };
}

export function gateCTooltip(entry: MonthlySummaryEntry): string {
  if (entry.gateCPass) {
    return operationText("gateCPassTooltip");
  }
  const parts: string[] = [operationText("gateCFailTooltip")];
  if (entry.gateCViolations) {
    const { cells, zonal } = entry.gateCViolations;
    if (cells > 0) parts.push(operationText("gateCCellViolations", { count: cells }));
    if (zonal > 0) parts.push(operationText("gateCZonalViolations", { count: zonal }));
  } else {
    parts.push(entry.gateCStatus);
  }
  if (entry.worstCellMonthly) {
    parts.push(
      operationText("gateCWorstCell", { cell: entry.worstCellMonthly.cellKey, value: entry.worstCellMonthly.meanSkillPct == null ? "—" : formatNumber(entry.worstCellMonthly.meanSkillPct, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }),
    );
  }
  return parts.join(" ");
}
