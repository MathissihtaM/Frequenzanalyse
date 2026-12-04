import { formatNumber } from "@/lib/i18n/format";
import { operationText } from "@/lib/i18n/operations";
import { formatMw, formatSkillPct } from "@/lib/scorecard/format";

export function formatGwh(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GWh`;
}

export function formatHourUtc(hour: number | null | undefined): string {
  if (hour === null || hour === undefined || !Number.isFinite(hour)) return "—";
  return `h${String(Math.trunc(hour)).padStart(2, "0")} UTC`;
}

export function formatCellExtreme(cellKey: string | null, skillPct: number | null): string {
  if (!cellKey) return "—";
  if (skillPct === null) return cellKey;
  return `${cellKey} (${formatSkillPct(skillPct)})`;
}

export function briefingStatusLabel(status: string): string {
  switch (status) {
    case "complete":
      return operationText("actualsComplete");
    case "partial":
      return operationText("actualsPartial");
    case "ok":
      return operationText("forecastOk");
    case "ausstehend":
      return operationText("pending");
    default:
      return status;
  }
}

export function briefingStatusTone(status: string): string {
  switch (status) {
    case "complete":
    case "ok":
      return "text-emerald-700 dark:text-emerald-400";
    case "partial":
      return "text-amber-700 dark:text-amber-400";
    case "ausstehend":
      return "text-neutral-500 dark:text-neutral-400";
    default:
      return "text-neutral-600 dark:text-neutral-400";
  }
}

export { formatMw, formatSkillPct };
