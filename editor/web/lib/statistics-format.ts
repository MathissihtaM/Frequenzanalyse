import "@/lib/i18n/ns/statistics";
/** Delta display with locale-aware number formatting. */

import {
  formatLocalTimeFromIso,
  formatStatDelta as formatStatDeltaI18n,
  formatStatValue as formatStatValueI18n,
} from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { RangePresetId } from "@/lib/time-range-filter";

export type StatDeltaLabelKey =
  | "statistics.deltaVsYesterday"
  | "statistics.deltaVs7d"
  | "statistics.deltaVs30d"
  | "statistics.deltaVs90d"
  | "statistics.deltaVsPeriod"
  | "statistics.deltaStable";

export function statDeltaLabelKeyForPreset(presetId: RangePresetId): StatDeltaLabelKey {
  switch (presetId) {
    case "24h":
      return "statistics.deltaVsYesterday";
    case "7d":
      return "statistics.deltaVs7d";
    case "30d":
      return "statistics.deltaVs30d";
    case "90d":
      return "statistics.deltaVs90d";
    default:
      return "statistics.deltaVsPeriod";
  }
}

export function formatStatDelta(v: number, unit = "", locale?: SupportedLocale): string {
  return formatStatDeltaI18n(v, unit, locale);
}

export function statDeltaClass(v: number): "up" | "down" | "flat" {
  return v > 0.005 ? "up" : v < -0.005 ? "down" : "flat";
}

export function statDeltaSign(v: number): string {
  return v > 0.005 ? "▲" : v < -0.005 ? "▼" : "·";
}

export function formatStatValue(v: number, unit = "", locale?: SupportedLocale): string {
  return formatStatValueI18n(v, unit, locale);
}

export function formatDataStatusTime(iso: string | undefined, locale?: SupportedLocale): string {
  return formatLocalTimeFromIso(iso, locale);
}
