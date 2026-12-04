import {
  CELL_COVERAGE_CRIT_PCT,
  CELL_COVERAGE_WARN_PCT,
  COVERAGE_CRITICAL_PCT,
  COVERAGE_ROLL_DAYS,
  COVERAGE_WARNING_PCT,
} from "@/lib/coverage/constants";
import { computeCellRollNdCoverage, computeRollNdCoverage } from "@/lib/coverage/roll";
import type {
  CoverageAlertLevel,
  CoverageCellBreach,
  CoverageDailyRecord,
  CoverageDayAlert,
} from "@/lib/coverage/types";

const ALERT_LEVEL_RANK: Record<CoverageAlertLevel, number> = {
  warn: 1,
  critical: 2,
};

export function coverageAlertLevel(roll3dPct: number | null): CoverageAlertLevel | null {
  if (roll3dPct === null) return null;
  if (roll3dPct < COVERAGE_CRITICAL_PCT) return "critical";
  if (roll3dPct < COVERAGE_WARNING_PCT) return "warn";
  return null;
}

export function cellCoverageAlertLevel(roll3dPct: number | null): CoverageAlertLevel | null {
  if (roll3dPct === null) return null;
  if (roll3dPct < CELL_COVERAGE_CRIT_PCT) return "critical";
  if (roll3dPct < CELL_COVERAGE_WARN_PCT) return "warn";
  return null;
}

function maxAlertLevel(...levels: (CoverageAlertLevel | null)[]): CoverageAlertLevel | null {
  let best: CoverageAlertLevel | null = null;
  let bestRank = 0;
  for (const level of levels) {
    if (!level) continue;
    const rank = ALERT_LEVEL_RANK[level] ?? 0;
    if (rank > bestRank) {
      best = level;
      bestRank = rank;
    }
  }
  return best;
}

export function evaluateCellCoverageBreaches(
  cellRoll: Record<string, { roll3dCoveragePct: number | null; level: CoverageAlertLevel | null }>,
): CoverageCellBreach[] {
  const breaches: CoverageCellBreach[] = [];
  for (const [cell, summary] of Object.entries(cellRoll)) {
    if (!summary.level) continue;
    breaches.push({
      cell,
      roll3dPct: summary.roll3dCoveragePct,
      level: summary.level,
    });
  }
  breaches.sort((a, b) => {
    const ap = a.roll3dPct ?? 100;
    const bp = b.roll3dPct ?? 100;
    if (ap !== bp) return ap - bp;
    return a.cell.localeCompare(b.cell);
  });
  return breaches;
}

export function evaluateCoverageDayAlert(
  recordsUpToDate: CoverageDailyRecord[],
  asofDate: string,
  minDays = COVERAGE_ROLL_DAYS,
): CoverageDayAlert | null {
  const window = recordsUpToDate.slice(-minDays);
  if (window.length < minDays) return null;

  const roll = computeRollNdCoverage(window, minDays);
  const cellRoll = computeCellRollNdCoverage(window, minDays);
  const cellBreaches = evaluateCellCoverageBreaches(cellRoll);
  const poolLevel = coverageAlertLevel(roll.coveragePct);
  const cellLevel = maxAlertLevel(...cellBreaches.map((c) => c.level));
  const overallLevel = maxAlertLevel(poolLevel, cellLevel);
  if (!overallLevel) return null;

  let rule: string;
  if (poolLevel === overallLevel && poolLevel) {
    rule = overallLevel === "critical" ? "below_roll3d_critical" : "below_roll3d_warning";
  } else if (cellLevel === overallLevel && cellLevel) {
    rule =
      overallLevel === "critical" ? "below_cell_roll3d_critical" : "below_cell_roll3d_warning";
  } else {
    rule = "below_roll3d_mixed";
  }

  return {
    asofDate,
    level: overallLevel,
    rule,
    roll3dCoveragePct: roll.coveragePct,
    poolLevel,
    cellBreaches,
  };
}

export function buildCoverageAlertHistory(
  records: CoverageDailyRecord[],
  minDays = COVERAGE_ROLL_DAYS,
): CoverageDayAlert[] {
  const alerts: CoverageDayAlert[] = [];
  for (let i = 0; i < records.length; i += 1) {
    const slice = records.slice(0, i + 1);
    const asofDate = records[i]!.deliveryDate;
    const alert = evaluateCoverageDayAlert(slice, asofDate, minDays);
    if (alert) alerts.push(alert);
  }
  return alerts.reverse();
}

export function coverageTrafficLight(level: CoverageAlertLevel | null): string {
  if (level === "critical") return "🔴";
  if (level === "warn") return "🟡";
  return "🟢";
}

export {
  COVERAGE_CRITICAL_PCT,
  COVERAGE_ROLL_DAYS,
  COVERAGE_WARNING_PCT,
  CELL_COVERAGE_CRIT_PCT,
  CELL_COVERAGE_WARN_PCT,
};
