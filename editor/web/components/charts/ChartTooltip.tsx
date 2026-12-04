"use client";

import type { TooltipContentProps } from "recharts";

import { formatNumber } from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { useTranslations } from "@/lib/i18n/locale-context";

export const TRANSPARENT_TOOLTIP_CONTENT_STYLE = {
  background: "transparent",
  border: "none",
  padding: 0,
  borderRadius: 0,
  boxShadow: "none",
} as const;

/** Chart card ohne eigenen Rahmen — innerhalb `stats-stat-page-shell`. */
export const CHART_CARD_EMBEDDED_CLASS = "min-w-0";

/** Shared chart card shell (token-based). */
export const CHART_CARD_CLASS =
  "rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]";

/** Shared error / no-data banner for chart surfaces. */
export const CHART_ERROR_BANNER_CLASS =
  "rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100";

export const CHART_TOOLTIP_SURFACE_CLASS =
  "rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs shadow-[var(--shadow-sm)]";

export const CHART_AXIS_STROKE = "var(--fg-subtle)";
export const CHART_GRID_CLASS = "stroke-[var(--border-default)]";

/** Zentrale Schrift — iOS: Zahlen in Systemschrift (wie Tastatur), Mono nur für IDs/Code. */
export const CHART_FONT_SANS = "var(--font-sans)";
export const CHART_FONT_MONO = "var(--font-mono)";
export const CHART_FONT_NUMERIC = "var(--numeric-font)";

export function chartTick(fontSize = 11, fill = CHART_AXIS_STROKE) {
  return { fontSize, fill, fontFamily: CHART_FONT_NUMERIC };
}

export function chartAxisLabelStyle(fontSize = 10, fill = CHART_AXIS_STROKE) {
  return { fontSize, fill, fontFamily: CHART_FONT_SANS };
}

export const CHART_TICK = chartTick();
export const CHART_AXIS_LABEL = chartAxisLabelStyle();

export const CHART_FORECAST_STROKE = "var(--stat-advanced-accent)";
export const CHART_ACTUAL_STROKE = "var(--stat-basics-accent)";
export const CHART_DELTA_STROKE = "var(--gen-b04-gas)";
export const CHART_FLOW_IMPORT_STROKE = "#b45309";
export const CHART_FLOW_NET_STROKE = "var(--stat-advanced-accent)";

type TooltipPayloadEntry = NonNullable<TooltipContentProps["payload"]>[number];

export type ChartTooltipFormatted = {
  /** Formatted value to display (already includes unit if desired). */
  value: string;
  /** Optional override for the displayed series name; falls back to `entry.name`. */
  name?: string;
};

export type ChartTooltipFormatter = (
  raw: TooltipPayloadEntry["value"],
  name: string | undefined,
  entry: TooltipPayloadEntry,
) => ChartTooltipFormatted;

/** Locale-aware default: max 2 decimals, "–" for non-finite. */
export function defaultChartValueFormatter(
  raw: TooltipPayloadEntry["value"],
): ChartTooltipFormatted {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return {
      value: formatNumber(raw, { maximumFractionDigits: 2 }),
    };
  }
  if (typeof raw === "string" && raw !== "" && !Number.isNaN(Number(raw))) {
    return {
      value: formatNumber(Number(raw), { maximumFractionDigits: 2 }),
    };
  }
  return { value: "–" };
}

/** Helper: format a value with optional max fraction digits and unit suffix (e.g. " MW"). */
export function makeMwFormatter(opts: {
  maximumFractionDigits?: number;
  suffix?: string;
  locale?: SupportedLocale;
}): ChartTooltipFormatter {
  const max = opts.maximumFractionDigits ?? 2;
  const suffix = opts.suffix ?? "";
  const locale = opts.locale;
  return (raw) => {
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return {
        value: formatNumber(raw, { maximumFractionDigits: max }, locale) + suffix,
      };
    }
    if (typeof raw === "string" && raw !== "" && !Number.isNaN(Number(raw))) {
      return {
        value:
          formatNumber(Number(raw), { maximumFractionDigits: max }, locale) + suffix,
      };
    }
    return { value: "–" };
  };
}

type Props = TooltipContentProps & {
  /** Format the X-axis (time) label shown at the top. */
  fmtTime?: (ms: number) => string;
  /** Optional value/name formatter; defaults to `defaultChartValueFormatter`. */
  formatValue?: ChartTooltipFormatter;
  /** Optional small footer (e.g. unit hint like "MW"). */
  unitFooter?: string;
};

/**
 * Shared tooltip for Recharts diagrams.
 */
export default function ChartTooltip({
  active,
  payload,
  label,
  fmtTime,
  formatValue = defaultChartValueFormatter,
  unitFooter,
}: Props) {
  const t = useTranslations();

  if (!active || !payload?.length) return null;

  const headerText = (() => {
    if (!fmtTime) {
      if (typeof label === "string" || typeof label === "number") {
        return String(label);
      }
      return "";
    }
    const ms =
      typeof label === "number"
        ? label
        : typeof label === "string"
          ? Number(label)
          : NaN;
    return Number.isFinite(ms) ? fmtTime(ms) : "";
  })();

  return (
    <div className={CHART_TOOLTIP_SURFACE_CLASS}>
      {headerText ? (
        <p className="mb-1.5 border-b border-[var(--border-default)] pb-1.5 font-medium text-[var(--fg-strong)]">
          {headerText}
        </p>
      ) : null}
      <ul className="space-y-1">
        {payload.map((entry, i) => {
          const rawName = entry.name != null ? String(entry.name) : "";
          const fmt = formatValue(entry.value, rawName || undefined, entry);
          const displayName = fmt.name ?? rawName;
          const color =
            typeof entry.color === "string" ? entry.color : "var(--fg-muted)";
          return (
            <li key={i} className="flex items-center gap-2 tabular-nums">
              <span
                aria-hidden
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ background: color }}
              />
              <span className="truncate text-[var(--fg-muted)]">
                {displayName || (t("common.value") ?? "Wert")}
              </span>
              <span className="ml-auto font-medium text-[var(--fg-strong)]">
                {fmt.value}
              </span>
            </li>
          );
        })}
      </ul>
      {unitFooter ? (
        <p className="mt-1.5 border-t border-[var(--border-default)] pt-1 text-[10px] text-[var(--fg-subtle)]">
          {unitFooter}
        </p>
      ) : null}
    </div>
  );
}
