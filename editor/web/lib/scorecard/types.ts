/** T-836 — tolerant schema for T-824 daily scorecards (`daily_scorecard_v1`). */

export type ActualsStatus = "complete" | "partial" | "pending";

export type ScorecardCell = {
  cellKey: string;
  tech: string;
  tso: string;
  capMw: number | null;
  capWeightPct: number | null;
  weightSource: string | null;
  scorable: boolean;
  skillPct: number | null;
  mae: number | null;
  maeDa: number | null;
  n: number | null;
  p10P90CoveragePct: number | null;
};

export type ScorecardNational = {
  status: ActualsStatus;
  maeModelMw: number | null;
  maeDaMw: number | null;
  skillPct: number | null;
  nHours: number | null;
  p10P90CoveragePct: number | null;
};

export type ScorecardRolling7d = {
  windowDays: number | null;
  nDaysAvailable: number | null;
  status: string | null;
  nationalZonalAsOfPct: number | null;
  weakestCellKey: string | null;
  weakestCellMeanSkillPct: number | null;
};

export type DailyScorecard = {
  schemaVersion: string | null;
  targetDate: string;
  generatedAtUtc: string | null;
  forecastSource: string | null;
  actualsStatus: ActualsStatus;
  zonalAsOfPct: number | null;
  zonalMeanSkillPct: number | null;
  trafficLight: string | null;
  national: ScorecardNational;
  cells: ScorecardCell[];
  rolling7d: ScorecardRolling7d | null;
  weakestCellToday: { cellKey: string | null; skillPct: number | null } | null;
};

export type ScorecardListEntry = {
  date: string;
  zonalAsOfPct: number | null;
  zonalMeanSkillPct: number | null;
  trafficLight: string | null;
  actualsStatus: ActualsStatus;
  forecastSource: string | null;
};

export type ScorecardDataSource = "pipeline" | "fixtures";
