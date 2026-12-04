"use client";
import "@/lib/i18n/ns/statistics";

import Link from "next/link";
import { useId } from "react";

import FavoriteButton from "@/components/FavoriteButton";
import StatPageInfoTooltip from "@/components/statistics/StatPageInfoTooltip";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { localizedStatTile } from "@/lib/i18n/statistics-i18n";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  href: string;
  label: string;
  compact?: boolean;
  hub?: boolean;
};

export default function StatisticsOverviewLinkTile({ href, label, compact, hub }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const titleId = useId();
  const { title, subtitle } = localizedStatTile(href, locale, zone);
  const displayTitle = title || label;

  return (
    <div className={`stats-tile stats-tile--link-only relative${compact ? " stats-tile--compact" : ""}${hub ? " stats-tile--hub" : ""}`}>
      <Link
        href={href}
        prefetch={false}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        aria-labelledby={titleId}
      />
      <div className="stats-tile-head">
        <span id={titleId} className="stats-tile-label">{displayTitle}</span>
        <div className="relative flex shrink-0 items-center gap-0.5">
          <StatPageInfoTooltip href={href} size="compact" />
          <div className="stats-tile-fav">
            <FavoriteButton href={href} label={displayTitle} compact />
          </div>
        </div>
      </div>
      {subtitle && !compact && !hub ? <div className="stats-tile-subtitle">{subtitle}</div> : null}
      <div className="stats-tile-link-cta">
        <span>{t("statistics.open")}</span>
        <ArrowIcon />
      </div>
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
