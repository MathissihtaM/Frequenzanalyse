import type {
  CoverageCellRollEntry,
  CoverageDailyRecord,
  CoverageRollSummary,
} from "@/lib/coverage/types";
import { cellCoverageAlertLevel, coverageAlertLevel } from "@/lib/coverage/alert";

export function computeRollNdCoverage(
  records: CoverageDailyRecord[],
  windowDays = 3,
): CoverageRollSummary {
  const window = windowDays > 0 ? records.slice(-windowDays) : [...records];
  const nDaysAvailable = window.length;
  const nInside = window.reduce((sum, r) => sum + r.nInside, 0);
  const nScorable = window.reduce((sum, r) => sum + r.nScorable, 0);
  const coveragePct =
    nScorable > 0 ? Math.round((nInside / nScorable) * 1000) / 10 : null;

  return {
    windowDays,
    nDaysAvailable,
    nInside,
    nScorable,
    coveragePct,
    deliveryDates: window.map((r) => r.deliveryDate),
    dailyCoveragePct: window.map((r) => r.coveragePct),
  };
}

export function computeCellRollNdCoverage(
  records: CoverageDailyRecord[],
  windowDays = 3,
): Record<string, CoverageCellRollEntry> {
  const window = windowDays > 0 ? records.slice(-windowDays) : [...records];
  const cellAcc = new Map<string, { nInside: number; nScorable: number }>();

  for (const rec of window) {
    if (!rec.cells) continue;
    for (const [cellKey, cellData] of Object.entries(rec.cells)) {
      if (cellData.nScorable <= 0) continue;
      const acc = cellAcc.get(cellKey) ?? { nInside: 0, nScorable: 0 };
      acc.nInside += cellData.nInside;
      acc.nScorable += cellData.nScorable;
      cellAcc.set(cellKey, acc);
    }
  }

  const result: Record<string, CoverageCellRollEntry> = {};
  for (const [cellKey, acc] of [...cellAcc.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const pct =
      acc.nScorable > 0
        ? Math.round((acc.nInside / acc.nScorable) * 1000) / 10
        : null;
    result[cellKey] = {
      roll3dCoveragePct: pct,
      nInside: acc.nInside,
      nScorable: acc.nScorable,
      level: cellCoverageAlertLevel(pct),
    };
  }
  return result;
}

export function roll3dSeries(
  records: CoverageDailyRecord[],
  windowDays = 3,
): { date: string; roll3dPct: number | null; level: ReturnType<typeof coverageAlertLevel> }[] {
  return records.map((_, index) => {
    const slice = records.slice(Math.max(0, index + 1 - windowDays), index + 1);
    const summary = computeRollNdCoverage(slice, windowDays);
    return {
      date: records[index]!.deliveryDate,
      roll3dPct: summary.coveragePct,
      level: coverageAlertLevel(summary.coveragePct),
    };
  });
}
