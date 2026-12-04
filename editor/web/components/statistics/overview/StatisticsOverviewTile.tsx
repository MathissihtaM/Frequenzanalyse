"use client";

import Link from "next/link";
import { useId } from "react";

import FavoriteButton from "@/components/FavoriteButton";
import StatPageInfoTooltip from "@/components/statistics/StatPageInfoTooltip";
import StatOverviewDeltaLine from "@/components/statistics/overview/StatOverviewDeltaLine";
import { useLocale } from "@/lib/i18n/locale-context";
import { localizedStatSeriesLabel, localizedStatTile } from "@/lib/i18n/statistics-i18n";
import type { StatMetricDef } from "@/lib/statistics-overview-meta";
import type { StatSnapshot } from "@/lib/statistics-snapshot";
import { formatStatValue } from "@/lib/statistics-format";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  metric: StatMetricDef;
  snapshot?: StatSnapshot;
  onOpen?: () => void;
  loading?: boolean;
  /** Größere Kacheln auf Sektions-Hubs (/statistics/market …). */
  hub?: boolean;
  /** Kleinere Kachel-Darstellung. */
  compact?: boolean;
};

export default function StatisticsOverviewTile({
  metric,
  snapshot,
  onOpen,
  loading,
  compact,
  hub,
}: Props) {
  const { locale } = useLocale();
  const { zone } = useZone();
  const titleId = useId();
  const valueId = useId();
  const { title } = localizedStatTile(metric.href, locale, zone);
  const valueKind = metric.valueLabelKey
    ? localizedStatSeriesLabel(metric.valueLabelKey, locale, zone)
    : undefined;
  const showValue = loading && !snapshot
    ? "…"
    : snapshot?.value != null ? formatStatValue(snapshot.value, metric.unit, locale) : "—";
  const hasValue = snapshot?.value != null;

  return (
    <div className={`stats-tile relative${compact ? " stats-tile--compact" : ""}${hub ? " stats-tile--hub" : ""}`}>
      <Link
        href={metric.href}
        prefetch={false}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        aria-labelledby={titleId}
        aria-describedby={valueId}
        onClick={() => onOpen?.()}
      />
      <div className="stats-tile-head">
        <span id={titleId} className="stats-tile-label">{title}</span>
        <div className="relative flex shrink-0 items-center gap-0.5">
          <StatPageInfoTooltip href={metric.href} size="compact" />
          <div className="stats-tile-fav">
            <FavoriteButton href={metric.href} label={title} compact />
          </div>
        </div>
      </div>
      <div id={valueId} className="stats-tile-value-row">
        <span className="stats-tile-value">{showValue}</span>
        {hasValue ? <span className="stats-tile-unit">{metric.unit}</span> : null}
      </div>
      {valueKind && hasValue ? <div className="stats-tile-value-kind">{valueKind}</div> : null}
      <StatOverviewDeltaLine snapshot={snapshot} unit={metric.unit} loading={loading} />
    </div>
  );
}
