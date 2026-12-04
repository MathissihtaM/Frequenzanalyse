/**
 * Locale-aware timestamps in the **browser default timezone** (device local time).
 * Backend/API timestamps stay UTC in ISO strings; use these helpers only for visible labels.
 */

import {
  formatLocalChartAxis,
  formatLocalDateTimeMediumShort,
  formatLocalDateTimeShort,
} from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";

export function formatDeLocalDateTimeShort(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  return formatLocalDateTimeShort(input, locale);
}

export function formatDeLocalDateTimeMediumShort(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  return formatLocalDateTimeMediumShort(input, locale);
}

/** Compact day/month/hour/minute for small chart axes */
export function formatDeLocalChartAxis(ms: number, locale?: SupportedLocale): string {
  return formatLocalChartAxis(ms, locale);
}
