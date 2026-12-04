import { formatNumber } from "@/lib/i18n/format";
import { operationText } from "@/lib/i18n/operations";
import { techLabel } from "@/lib/scorecard/format";
import type { CoverageAlertLevel } from "@/lib/coverage/types";

export function formatCoveragePct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

export function coverageAlertLabel(level: CoverageAlertLevel | null): string {
  if (level === "critical") return operationText("critical");
  if (level === "warn") return operationText("warning");
  return operationText("okay");
}

export function coverageAlertTone(level: CoverageAlertLevel | null): string {
  if (level === "critical") return "text-red-700 dark:text-red-400";
  if (level === "warn") return "text-amber-700 dark:text-amber-400";
  return "text-emerald-700 dark:text-emerald-400";
}

export function cellKeyLabel(cellKey: string): string {
  const [tech, tso] = cellKey.split("/", 2);
  return tso ? `${techLabel(tech ?? "")} · ${tso}` : cellKey;
}

export function coverageRuleLabel(rule: string): string {
  switch (rule) {
    case "below_roll3d_critical":
      return operationText("coverageRulePooledCritical");
    case "below_roll3d_warning":
      return operationText("coverageRulePooledWarning");
    case "below_cell_roll3d_critical":
      return operationText("coverageRuleCellCritical");
    case "below_cell_roll3d_warning":
      return operationText("coverageRuleCellWarning");
    case "below_roll3d_mixed":
      return operationText("coverageRuleMixed");
    default:
      return rule;
  }
}
