"use client";
import "@/lib/i18n/ns/map";

import { useId } from "react";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { BORDER_FLOWS_MAP_METRICS, BORDER_FLOWS_MAP_METRIC_CATEGORIES, BFM_CATEGORY_LABEL_KEYS } from "@/lib/border-flows-map-metrics";
import styles from "@/figures/BorderFlowsControls.module.css";

export default function BorderFlowsMetricSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useTranslations();
  const id = useId();
  return <div className={styles.metricField}>
    <label htmlFor={id}>{t("map.bfmMetricCard")}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      <option value="none">{t("map.bfmMetricNone")}</option>
      {BORDER_FLOWS_MAP_METRIC_CATEGORIES.map(category => <optgroup key={category} label={t(BFM_CATEGORY_LABEL_KEYS[category] as TranslationKey)}>
        {BORDER_FLOWS_MAP_METRICS.flatMap(metric => metric.kind !== "none" && metric.category === category
          ? [<option key={metric.id} value={metric.id}>{t(metric.labelKey as TranslationKey)} · {metric.unit}</option>] : [])}
      </optgroup>)}
    </select>
  </div>;
}
