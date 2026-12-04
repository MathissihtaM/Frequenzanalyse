"use client";
import "@/lib/i18n/ns/statistics";

import {
  formatStatDelta,
  statDeltaClass,
  statDeltaSign,
  type StatDeltaLabelKey,
} from "@/lib/statistics-format";
import type { StatSnapshot } from "@/lib/statistics-snapshot";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  snapshot?: StatSnapshot;
  unit: string;
  loading?: boolean;
};

export default function StatOverviewDeltaLine({ snapshot, unit, loading }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();

  if (loading && snapshot?.value == null) {
    return <div className="stats-tile-delta stats-tile-delta--flat">{t("common.loading")}</div>;
  }

  if (!snapshot || snapshot.value == null) {
    return (
      <div className="stats-tile-delta stats-tile-delta--flat">{t("statistics.noDataAtTime")}</div>
    );
  }

  const delta = snapshot.delta;
  const deltaClass = statDeltaClass(delta);
  const labelKey: StatDeltaLabelKey =
    deltaClass === "flat" && unit === "Hz"
      ? "statistics.deltaStable"
      : "statistics.deltaVsYesterday";

  return (
    <div className={`stats-tile-delta stats-tile-delta--${deltaClass}`}>
      {deltaClass === "flat" && unit === "Hz"
        ? t(labelKey)
        : `${statDeltaSign(delta)} ${formatStatDelta(delta, unit, locale)} ${t(labelKey)}`}
    </div>
  );
}
