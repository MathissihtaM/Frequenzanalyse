"use client";

import Link from "next/link";

import StatPageInfoTooltip from "@/components/statistics/StatPageInfoTooltip";
import StatOverviewDeltaLine from "@/components/statistics/overview/StatOverviewDeltaLine";
import { useLocale } from "@/lib/i18n/locale-context";
import { localizedHeroMetric } from "@/lib/i18n/statistics-i18n";
import { navLabelByHref } from "@/lib/i18n/nav-labels.generated";
import {
  HERO_METRIC_KEY_BY_HREF,
  type StatMetricDef,
} from "@/lib/statistics-overview-meta";
import type { StatSnapshotMap } from "@/lib/statistics-snapshot";
import { dashboardStatisticsHref } from "@/lib/dashboard-widgets";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  metrics: StatMetricDef[];
  snapshots: StatSnapshotMap;
  loading?: boolean;
};

export default function StatisticsOverviewHero({ metrics, snapshots, loading }: Props) {
  const { locale } = useLocale();
  const { zone } = useZone();

  return (
    <div className="stats-hero">
      {metrics.map((metric) => {
        const snap = snapshots.get(metric.id);
        const heroKey = HERO_METRIC_KEY_BY_HREF[metric.href];
        const heroText = heroKey ? localizedHeroMetric(heroKey, locale) : null;
        const label = heroText?.title ?? navLabelByHref(metric.href, locale, metric.label);

        return (
          <Link key={metric.id} href={dashboardStatisticsHref(metric.href, zone)} prefetch={false} className="stats-kpi">
            <div className="stats-kpi-head">
              <span className="stats-kpi-label">{label}</span>
              <StatPageInfoTooltip href={metric.href} size="compact" />
            </div>
            <div className="stats-kpi-value-row">
              <span className="stats-kpi-value">{snap?.valueFormatted ?? "…"}</span>
              <span className="stats-kpi-unit">{metric.unit}</span>
            </div>
            <StatOverviewDeltaLine snapshot={snap} unit={metric.unit} loading={loading} />
          </Link>
        );
      })}
    </div>
  );
}
