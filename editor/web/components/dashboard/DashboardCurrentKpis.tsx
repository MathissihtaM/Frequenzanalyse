"use client";
import "@/lib/i18n/ns/dashboard";

import Link from "next/link";

import StatPageInfoTooltip from "@/components/statistics/StatPageInfoTooltip";
import { dashboardStatisticsHref } from "@/lib/dashboard-widgets";
import { formatDecimal, formatLocalDateTimeMediumShort, formatNumber, formatStatValue } from "@/lib/i18n/format";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { DASHBOARD_HERO_METRICS } from "@/lib/statistics-overview-meta";
import { useStatisticsSnapshots } from "@/lib/use-statistics-snapshots";
import { useZone } from "@/lib/zone/zone-context";

import styles from "./DashboardOverview.module.css";

export default function DashboardCurrentKpis() {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const { snapshots, loading } = useStatisticsSnapshots(DASHBOARD_HERO_METRICS, null);
  const labels = [t("dashboard.kpiPrice"), t("dashboard.kpiSolar"), t("dashboard.kpiLoad")];

  return (
    <section className={styles.section} aria-label={t("dashboard.currentValues")} aria-busy={loading}>
      <h2 className={styles.sectionLabel}>{t("dashboard.currentValues")}</h2>
      <div className={styles.kpiGrid}>
        {DASHBOARD_HERO_METRICS.map((metric, index) => {
          const snapshot = snapshots.get(metric.id);
          const value = snapshot?.value;
          const showGw = metric.unit === "MW" && value != null && Math.abs(value) >= 1000;
          const unit = showGw ? "GW" : metric.unit;
          const display = value != null
            ? showGw ? formatDecimal(value / 1000, 1, locale)
              : metric.unit === "€/MWh" ? formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, locale)
                : formatStatValue(value, metric.unit, locale)
            : loading ? "…" : "—";
          return (
            <article key={metric.id} className={styles.kpi}>
              <div className={styles.kpiHead}>
                <Link href={dashboardStatisticsHref(metric.href, zone)} prefetch={false} className="hover:underline">{labels[index]}</Link>
                <StatPageInfoTooltip href={metric.href} size="compact" />
              </div>
              <p className={styles.kpiValue}>{display}{value != null ? <span className={styles.kpiUnit}>{unit}</span> : null}</p>
              <p className={styles.kpiTime}>
                {snapshot?.valueAtMs != null ? <time dateTime={new Date(snapshot.valueAtMs).toISOString()}>{formatLocalDateTimeMediumShort(snapshot.valueAtMs, locale)}</time> : loading ? t("common.loading") : t("dashboard.borderFlowsNoData")}
                {value != null ? " · ENTSO-E" : null}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
