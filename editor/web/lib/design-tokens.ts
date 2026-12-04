/**
 * Zentrale Design-Tokens (Schrift, Zahlen, Locale).
 *
 * CSS-Pendants (Farben, Typografie-Skala, Schrift-Fallbacks): `colors_and_type.css` (Repo-Root).
 * Systemschrift-Stack: `web/lib/fonts.ts` (kein next/font) → `web/app/layout.tsx`.
 * Zahlen/Datum in TS: `web/lib/i18n/format.ts` (nutzt diese Presets).
 */

import type { SupportedLocale } from "@/lib/i18n/locales";

/** Fließtext — iOS/macOS-Systemschrift (SF Pro via -apple-system). */
export const FONT_SANS = {
  stack: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, sans-serif',
} as const;

/** Monospace — SF Mono (IDs, Code); Zahlen-Anzeige nutzt `NUMERIC_FONT` (= Sans). */
export const FONT_MONO = {
  stack: '"SF Mono", SFMono-Regular, ui-monospace, Menlo, Monaco, monospace',
} as const;

/** Zahlen wie iOS-Tastatur: gleiche Systemschrift, tabular lining figures. */
export const NUMERIC_FONT = {
  cssVariable: "--numeric-font",
  usesSansStack: true,
} as const;

/** Intl / Zahlen — iOS NumberFormatter-Äquivalent über Locale (de-DE: 1.234,56). */
export const NUMBER_FORMAT = {
  defaultMaximumFractionDigits: 2,
  chartMaximumFractionDigits: 2,
  axisMaximumFractionDigits: 2,
  statSignificantDigits: 3,
  coordinateFractionDigits: 5,
  useGrouping: true,
  /** Ab dieser kW-Leistung → MW-Anzeige (1 Nachkommastelle). */
  powerKwToMwThreshold: 1_000,
  /** Ab dieser kW-Leistung → MW mit 1 Nachkommastelle (große Anlagen). */
  powerKwToMwCompactThreshold: 10_000,
  /** Ab dieser kW-Leistung → GW. */
  powerKwToGwThreshold: 1_000_000,
} as const;

export type NumberFormatPreset = keyof typeof NUMBER_FORMAT;

/** Datum/Zeit — Presets für `formatLocal*` in format.ts (iOS-kompatibles Intl). */
export const DATETIME_FORMAT = {
  dateShort: { dateStyle: "short" } as const,
  dateMedium: { dateStyle: "medium" } as const,
  timeShort: { hour: "2-digit", minute: "2-digit" } as const,
  timeWithSeconds: { hour: "2-digit", minute: "2-digit", second: "2-digit" } as const,
  dateTimeShort: { dateStyle: "short", timeStyle: "short" } as const,
  dateTimeMediumShort: { dateStyle: "medium", timeStyle: "short" } as const,
  chartAxis: { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } as const,
  weekdayDate: { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" } as const,
} as const;

export type DateTimeFormatPreset = keyof typeof DATETIME_FORMAT;

/** Public HTML and initial UI language before a visitor preference is resolved. */
export const DEFAULT_UI_LOCALE: SupportedLocale = "en";
