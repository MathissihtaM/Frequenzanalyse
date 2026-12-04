"use client";
import "@/lib/i18n/ns/dashboard";

import Link from "next/link";

import { getContentShell } from "@/lib/content-shell/get-content-shell";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { useZone } from "@/lib/zone/zone-context";
import { useLocale } from "@/lib/i18n/locale-context";
import styles from "./DashboardOverview.module.css";

const SHELL_ATTR = "data-dashboard-content-shell";

export function dashboardContentShellSelector(): string {
  return `[${SHELL_ATTR}]`;
}

type Props = {
  locale?: SupportedLocale;
};

function SkeletonBlock({
  label,
  heightPx,
  className = "",
}: {
  label: string;
  heightPx: number;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 ${className}`}
      aria-busy="true"
      aria-label={label}
      style={{ minHeight: heightPx }}
    >
      <p className="text-sm text-neutral-500 dark:text-neutral-400">{label}</p>
      <div
        className="mt-3 animate-pulse rounded-md bg-neutral-100 motion-reduce:animate-none dark:bg-neutral-800"
        style={{ height: Math.max(48, heightPx - 48) }}
      />
    </div>
  );
}

/** PR-CWV-2 (P0-1a): initial HTML shell for /dashboard, updated after language selection. */
export default function DashboardContentShell({ locale: requestedLocale }: Props) {
  const { locale: activeLocale, t } = useLocale();
  const { zone, ready: zoneReady } = useZone();
  const m = getContentShell(requestedLocale ?? activeLocale, zone);
  const d = m.dashboard;

  const relatedLinks = [
    { href: "/statistics", label: zoneReady ? d.links.statistics : t("common.statistics") },
    { href: "/map", label: d.links.map },
    { href: "/analytics", label: d.links.analytics },
    { href: "/maps/templates", label: zoneReady ? d.links.thematicMaps : t("dashboard.thematicMaps") },
  ] as const;

  return (
    <div
      {...{ [SHELL_ATTR]: "" }}
      className={styles.page}
      aria-live="polite"
    >
      <header className={styles.header}>
        <h1 className={styles.title}>{t("dashboard.title")}</h1>
      </header>

      <section className="mb-4" aria-busy="true" aria-label={d.skeleton.kpis}>
        <h2 className={styles.sectionLabel}>{t("dashboard.currentValues")}</h2>
        <div className={styles.kpiGrid}>
          <SkeletonBlock label={t("dashboard.kpiPrice")} heightPx={108} />
          <SkeletonBlock label={t("dashboard.kpiSolar")} heightPx={108} />
          <SkeletonBlock label={t("dashboard.kpiLoad")} heightPx={108} />
        </div>
      </section>

      <section className={styles.chartGrid}>
        <SkeletonBlock label={d.skeleton.chart} heightPx={260} />
        <SkeletonBlock label={d.skeleton.chart} heightPx={260} />
        <SkeletonBlock label={d.skeleton.chart} heightPx={260} />
        <SkeletonBlock label={d.skeleton.chart} heightPx={260} />
      </section>

      <nav className="mt-4 flex flex-wrap gap-3 text-xs text-[var(--fg-muted)]" aria-label={d.sections.related.title}>
        {relatedLinks.map((link) => <Link key={link.href} href={link.href} className="hover:underline">{link.label}</Link>)}
      </nav>

      <noscript>
        <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
          {zoneReady ? d.noscript : t("dashboard.titleFull")}{" "}
          <Link href="/statistics">{t("common.statistics")}</Link>
          {" · "}
          <Link href="/map">{t("common.gridMap")}</Link>
          {" · "}
          <Link href="/analytics">{t("common.analytics")}</Link>
        </p>
      </noscript>
    </div>
  );
}
