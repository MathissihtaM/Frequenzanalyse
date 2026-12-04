import type { ActualsStatus } from "@/lib/scorecard/types";
import { formatNumber } from "@/lib/i18n/format";
import { operationText } from "@/lib/i18n/operations";

export function formatSkillPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}

export function formatMw(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, { maximumFractionDigits: 1 })} MW`;
}

export function formatPctPlain(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

export function actualsStatusLabel(status: ActualsStatus): string {
  return operationText(status === "complete" ? "actualsComplete" : status === "partial" ? "actualsPartial" : "actualsPending");
}

export function actualsStatusTone(status: ActualsStatus): string {
  switch (status) {
    case "complete": return "text-emerald-700 dark:text-emerald-400";
    case "partial": return "text-amber-700 dark:text-amber-400";
    default: return "text-neutral-500 dark:text-neutral-400";
  }
}

export function techLabel(tech: string): string {
  switch (tech) {
    case "solar": return operationText("solar");
    case "wind_onshore": return operationText("windOnshore");
    case "wind_offshore": return operationText("windOffshore");
    default: return tech;
  }
}

export function trafficLightFallback(skillPct: number | null, status: ActualsStatus): string {
  if (status === "pending" || skillPct === null) return "⚪";
  return skillPct >= 0 ? "🟢" : "🔴";
}
