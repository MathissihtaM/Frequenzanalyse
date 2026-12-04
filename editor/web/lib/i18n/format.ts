import { DATETIME_FORMAT, NUMBER_FORMAT } from "@/lib/design-tokens";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";

function resolveLocale(locale?: SupportedLocale): SupportedLocale {
  return locale ?? getClientLocale();
}

function bcp(locale?: SupportedLocale): string {
  return toBcp47(resolveLocale(locale));
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale?: SupportedLocale,
): string {
  return new Intl.NumberFormat(bcp(locale), {
    useGrouping: NUMBER_FORMAT.useGrouping,
    ...options,
  }).format(value);
}

/** Ganzzahl (Karten-Zähler, Achsen ohne Nachkommastellen). */
export function formatInt(value: number, locale?: SupportedLocale): string {
  return formatNumber(value, { maximumFractionDigits: 0 }, locale);
}

/** Signifikante Stellen (x–y-Achsen, kompakte Skala). */
export function formatSignificantDigits(
  value: number,
  significantDigits = NUMBER_FORMAT.statSignificantDigits,
  locale?: SupportedLocale,
): string {
  return formatNumber(value, { maximumSignificantDigits: significantDigits }, locale);
}

/** Standard-Dezimalzahl (Diagramme, Tooltips). */
export function formatDecimal(
  value: number,
  maximumFractionDigits: number = NUMBER_FORMAT.defaultMaximumFractionDigits as number,
  locale?: SupportedLocale,
): string {
  return formatNumber(value, { maximumFractionDigits }, locale);
}

export type PowerUnit = "kW" | "MW" | "GW";

/** kW → { Wert, Einheit } für Karten/Popups (Schwellen aus design-tokens). */
export function formatPowerKwParts(
  kw: number | null | undefined,
  locale?: SupportedLocale,
): { value: string; unit: PowerUnit } {
  if (kw == null || !Number.isFinite(kw)) return { value: "—", unit: "kW" };
  const loc = resolveLocale(locale);
  if (kw >= NUMBER_FORMAT.powerKwToGwThreshold) {
    return {
      value: formatNumber(kw / 1_000_000, { maximumFractionDigits: 1 }, loc),
      unit: "GW",
    };
  }
  if (kw >= NUMBER_FORMAT.powerKwToMwCompactThreshold) {
    return {
      value: formatNumber(kw / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, loc),
      unit: "MW",
    };
  }
  if (kw >= NUMBER_FORMAT.powerKwToMwThreshold) {
    return {
      value: formatNumber(kw / 1000, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, loc),
      unit: "MW",
    };
  }
  return {
    value: formatNumber(kw, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, loc),
    unit: "kW",
  };
}

export function formatPowerKw(kw: number | null | undefined, locale?: SupportedLocale): string {
  const p = formatPowerKwParts(kw, locale);
  return p.value === "—" ? p.value : `${p.value} ${p.unit}`;
}

export function formatMw(mw: number, locale?: SupportedLocale): string {
  return `${formatDecimal(mw, 2, locale)} MW`;
}

export function formatLocalDateTimeShort(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  const d =
    typeof input === "string"
      ? new Date(input)
      : typeof input === "number"
        ? new Date(input)
        : input;
  return d.toLocaleString(bcp(locale), DATETIME_FORMAT.dateTimeShort);
}

export function formatLocalDateTimeMediumShort(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  const d =
    typeof input === "string"
      ? new Date(input)
      : typeof input === "number"
        ? new Date(input)
        : input;
  return d.toLocaleString(bcp(locale), DATETIME_FORMAT.dateTimeMediumShort);
}

export function formatLocalDate(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  const d =
    typeof input === "string"
      ? new Date(input)
      : typeof input === "number"
        ? new Date(input)
        : input;
  return d.toLocaleDateString(bcp(locale), DATETIME_FORMAT.dateShort);
}

export function formatLocalTime(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  const d =
    typeof input === "string"
      ? new Date(input)
      : typeof input === "number"
        ? new Date(input)
        : input;
  return d.toLocaleTimeString(bcp(locale), DATETIME_FORMAT.timeShort);
}

export function formatLocalTimeWithSeconds(
  input: Date | number | string,
  locale?: SupportedLocale,
): string {
  const d =
    typeof input === "string"
      ? new Date(input)
      : typeof input === "number"
        ? new Date(input)
        : input;
  return d.toLocaleTimeString(bcp(locale), DATETIME_FORMAT.timeWithSeconds);
}

/** Energie in MWh/GWh (Redispatch-Popups). */
export function formatEnergyMwh(mwh: number, locale?: SupportedLocale): string {
  if (mwh >= 1000) return `${formatDecimal(mwh / 1000, 1, locale)} GWh`;
  if (mwh >= 10) return `${formatInt(Math.round(mwh), locale)} MWh`;
  return `${formatDecimal(mwh, 1, locale)} MWh`;
}

/** Leistung in MW/GW, gerundet (Redispatch-Popups). */
export function formatPowerMwRounded(mw: number, locale?: SupportedLocale): string {
  if (mw >= 1000) return `${formatDecimal(mw / 1000, 1, locale)} GW`;
  return `${formatInt(Math.round(mw), locale)} MW`;
}

export function formatLocalChartAxis(ms: number, locale?: SupportedLocale): string {
  try {
    return new Date(ms).toLocaleString(bcp(locale), DATETIME_FORMAT.chartAxis);
  } catch {
    return String(ms);
  }
}

export function formatLocalTimeFromIso(iso: string | undefined, locale?: SupportedLocale): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return formatLocalTime(d, locale);
}

export function formatInTimeZone(
  ms: number,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  locale?: SupportedLocale,
): string {
  return new Intl.DateTimeFormat(bcp(locale), { ...options, timeZone }).format(new Date(ms));
}

export function formatStatDelta(v: number, unit = "", locale?: SupportedLocale): string {
  const abs = Math.abs(v);
  if (unit === "Hz") {
    return formatNumber(abs, { minimumFractionDigits: 3, maximumFractionDigits: 3 }, locale);
  }
  if (abs >= 10) return formatInt(Math.round(abs), locale);
  if (abs >= 1) {
    return formatNumber(abs, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale);
  }
  return formatNumber(abs, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, locale);
}

export function formatStatValue(v: number, unit = "", locale?: SupportedLocale): string {
  if (unit === "Hz") {
    return formatNumber(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 }, locale);
  }
  if (unit === "ct/kWh") {
    return formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, locale);
  }
  const abs = Math.abs(v);
  if (abs >= 10_000) {
    return formatNumber(v, { maximumFractionDigits: 0 }, locale);
  }
  if (abs >= 100) {
    return formatNumber(v, { minimumFractionDigits: 0, maximumFractionDigits: 1 }, locale);
  }
  if (abs >= 10) {
    return formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale);
  }
  return formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, locale);
}

export function localeCompare(a: string, b: string, locale?: SupportedLocale): number {
  return a.localeCompare(b, bcp(locale));
}
