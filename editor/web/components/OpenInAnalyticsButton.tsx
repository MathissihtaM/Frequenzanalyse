"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import {
  buildAnalyticsUrlForStatPage,
  canOpenStatChartInAnalytics,
  canOpenStatPageInAnalytics,
  explorerSeriesFromStatChartSeries,
  writeStatImportToSession,
} from "@/lib/statistics-open-in-analytics";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useZone } from "@/lib/zone/zone-context";

export const ANALYTICS_ICON_BUTTON_CLASS =
  "inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-transparent p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200";

type Props = {
  statHref: string;
  /** Wenn gesetzt: exakt dieselben Reihen/Labels/Farben wie auf der Statistikseite. */
  chartSeries?: readonly MultiSeriesConfig[];
  className?: string;
  /** `compact`: nur Icon · `toolbar`: Icon-Button wie Analytics · `header`: Icon + Text · `default`: Text-Link */
  variant?: "default" | "compact" | "header" | "toolbar";
  /** @deprecated Nutze `variant="compact"`. */
  compact?: boolean;
};

export default function OpenInAnalyticsButton({
  statHref,
  chartSeries,
  className,
  variant,
  compact = false,
}: Props) {
  const resolvedVariant = variant ?? (compact ? "compact" : "default");
  const router = useRouter();
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const canOpen = chartSeries
    ? canOpenStatChartInAnalytics(chartSeries, zone)
    : canOpenStatPageInAnalytics(statHref, zone);

  if (!canOpen) return null;

  const href = buildAnalyticsUrlForStatPage(statHref, zone);

  const onNavigate = () => {
    if (chartSeries) {
      const series = explorerSeriesFromStatChartSeries(chartSeries, zone, locale);
      if (series.length > 0) writeStatImportToSession(statHref, series);
    }
    router.push(href);
  };

  const openLabel = t("misc.openInAnalytics");

  if (resolvedVariant === "compact") {
    return (
      <Link
        href={href}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onNavigate();
        }}
        title={openLabel}
        aria-label={openLabel}
        className={className ?? ANALYTICS_ICON_BUTTON_CLASS}
      >
        <AnalyticsLineIcon />
      </Link>
    );
  }

  if (resolvedVariant === "toolbar") {
    return (
      <Link
        href={href}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onNavigate();
        }}
        title={openLabel}
        aria-label={openLabel}
        className={
          className ??
          "grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-md)] border-0 bg-transparent text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]"
        }
      >
        <AnalyticsLineIcon className="h-[18px] w-[18px]" />
      </Link>
    );
  }

  if (resolvedVariant === "header") {
    return (
      <Link
        href={href}
        onClick={(e) => {
          e.preventDefault();
          onNavigate();
        }}
        className={className ?? "stats-header-analytics-link"}
      >
        <AnalyticsLineIcon className="h-[18px] w-[18px] shrink-0" />
        <span>{openLabel}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onNavigate();
      }}
      className={
        className ??
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 shadow-sm transition-colors hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
      }
    >
      {openLabel}
      <span aria-hidden>→</span>
    </Link>
  );
}

export function AnalyticsIconLink({
  href,
  title,
  className,
  onClick,
}: {
  href: string;
  title?: string;
  className?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const t = useTranslations();
  const label = title ?? t("misc.openInAnalytics");
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className={className ?? ANALYTICS_ICON_BUTTON_CLASS}
    >
      <AnalyticsLineIcon />
    </Link>
  );
}

function AnalyticsLineIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M3 14l4.5-5 3 3.5L17 6" />
      <path d="M3 17h14" />
    </svg>
  );
}
