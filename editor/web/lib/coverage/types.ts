export type CoverageDataSource = "pipeline" | "fixtures";

export type CoverageCellEntry = {
  nInside: number;
  nScorable: number;
  coveragePct: number | null;
};

export type CoverageDailyRecord = {
  deliveryDate: string;
  coveragePct: number | null;
  nInside: number;
  nScorable: number;
  cellsScored: number;
  forecastSource: string | null;
  cells: Record<string, CoverageCellEntry> | null;
};

export type CoverageRollSummary = {
  windowDays: number;
  nDaysAvailable: number;
  nInside: number;
  nScorable: number;
  coveragePct: number | null;
  deliveryDates: string[];
  dailyCoveragePct: (number | null)[];
};

export type CoverageCellRollEntry = {
  roll3dCoveragePct: number | null;
  nInside: number;
  nScorable: number;
  level: CoverageAlertLevel | null;
};

export type CoverageAlertLevel = "warn" | "critical";

export type CoverageCellBreach = {
  cell: string;
  roll3dPct: number | null;
  level: CoverageAlertLevel;
};

export type CoverageDayAlert = {
  asofDate: string;
  level: CoverageAlertLevel;
  rule: string;
  roll3dCoveragePct: number | null;
  poolLevel: CoverageAlertLevel | null;
  cellBreaches: CoverageCellBreach[];
};

export type CoverageDashboardData = {
  records: CoverageDailyRecord[];
  latest: CoverageDailyRecord | null;
  pooledRoll3d: CoverageRollSummary | null;
  cellRoll3d: Record<string, CoverageCellRollEntry>;
  latestAlert: CoverageDayAlert | null;
  alertHistory: CoverageDayAlert[];
  cellKeys: string[];
};
