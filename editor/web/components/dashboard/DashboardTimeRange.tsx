"use client";
import "@/lib/i18n/ns/dashboard";

import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { useTimeRangeFilter } from "@/lib/time-range-filter";

import styles from "./DashboardOverview.module.css";

export default function DashboardTimeRange({ range }: { range: ReturnType<typeof useTimeRangeFilter> }) {
  const t = useTranslations();
  return (
    <div className={styles.rangeBar}>
      <div className={styles.rangeText}>
        <h2 className={styles.sectionLabel}>{t("dashboard.chartHistory")}</h2>
        {range.presetId === "custom" ? <span className={styles.rangeDates}>{range.rangeLabel}</span> : null}
      </div>
      <TimeRangeToolbar
        embedded
        compact
        presetId={range.presetId}
        applyPreset={range.applyPreset}
        customStartStr={range.customStartStr}
        setCustomStartStr={range.setCustomStartStr}
        customEndStr={range.customEndStr}
        setCustomEndStr={range.setCustomEndStr}
        rangeLabel={range.rangeLabel}
      />
    </div>
  );
}
