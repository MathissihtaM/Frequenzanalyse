/** T-967 — MONTHLY_SUMMARY.json (T-965). */

export type MonthlyDayExtreme = {
  date: string;
  zonalAsOfPct: number | null;
};

export type MonthlyWorstCell = {
  cellKey: string;
  meanSkillPct: number | null;
};

export type MonthlySummaryEntry = {
  month: string;
  nDays: number;
  nScored: number;
  meanZonalAsOfPct: number | null;
  meanZonalMeanPct: number | null;
  meanNationalSkillPct: number | null;
  bestDay: MonthlyDayExtreme;
  worstDay: MonthlyDayExtreme;
  gateCStatus: string;
  gateCPass: boolean;
  gateCViolations: { cells: number; zonal: number } | null;
  worstCellMonthly: MonthlyWorstCell | null;
  isHistoricalReplay: boolean;
  isIncomplete: boolean;
};

export type MonthlySummary = {
  task: string | null;
  generatedAtUtc: string | null;
  totalScorecards: number | null;
  dateRange: { min: string | null; max: string | null };
  months: MonthlySummaryEntry[];
};

export type MonthlySummaryDataSource = "pipeline" | "fixtures";
