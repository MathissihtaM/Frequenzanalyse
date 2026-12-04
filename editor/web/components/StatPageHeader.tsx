"use client";
import "@/lib/i18n/ns/explorer";
import "@/lib/i18n/ns/statisticsPages";

import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import FavoriteButton from "@/components/FavoriteButton";
import StatisticsFilterRow from "@/components/statistics/StatisticsFilterRow";
import { StatBreadcrumb, StatPageAbout } from "@/components/statistics/StatPageContext";
import StatPageExportActions from "@/components/statistics/StatPageExportActions";
import StatPageInfoTooltip from "@/components/statistics/StatPageInfoTooltip";
import StatPageVisitRecorder from "@/components/statistics/StatPageVisitRecorder";
import SurfaceHeader from "@/components/ui/SurfaceHeader";
import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import { getStatPageInfo } from "@/lib/data-source-info";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { localizedPageTitle } from "@/lib/i18n/translate-nav";
import { hrefToStatisticsPageSlug, localizedStatPage } from "@/lib/i18n/statistics-i18n";
import type { StatChartExportHandle } from "@/lib/stat-chart-export";
import { StatPageFilterSlotContext } from "@/lib/stat-page-filter-slot";
import { useZone } from "@/lib/zone/zone-context";
import styles from "./StatPageHeader.module.css";

type Props = {
  /** Optional — z. B. dynamische Grenzfluss-Titel; sonst i18n aus `href`. */
  title?: string;
  /** Optional override für Beschreibung im Info-Popover. */
  description?: ReactNode;
  /** Pfad der Seite (für Favoriten-Verlinkung). */
  href: string;
  /** Anzeigename des Favoriten – default: Anzeige-Titel. */
  favoriteLabel?: string;
  /** Chart-Reihen der Seite — für exakten Import nach Analytics. */
  analyticsSeries?: readonly MultiSeriesConfig[];
  showAnalyticsAction?: boolean;
  /** CSV/PNG-Export aus dem Chart (wenn MultiSeriesLineChart geladen). */
  exportHandle?: StatChartExportHandle | null;
  /** Chart-Inhalt — gemeinsame Karte mit Kopfzeile (`.stats-stat-page-shell`). */
  children?: ReactNode;
  /** Zone · unit line under the title. */
  subtitle?: ReactNode;
  /** Left column of the bottom row (e.g. daily values); "about" sits to its right. */
  bottomMain?: ReactNode;
};

/**
 * Statistik-Detailkopf wie Analytics: Titelzeile + Control-Card (Zone) + Chart.
 */
export default function StatPageHeader({
  title,
  description,
  href,
  favoriteLabel,
  analyticsSeries,
  showAnalyticsAction = true,
  exportHandle,
  children,
  subtitle,
  bottomMain,
}: Props) {
  const { locale } = useLocale();
  const { zone } = useZone();
  const t = useTranslations();
  const metadataHref = href.split("?")[0]!;
  const pageMeta = useMemo(() => localizedStatPage(metadataHref, locale, zone), [metadataHref, locale, zone]);
  const pages = getMessagesForLocale(locale).statisticsPages as Record<string, string>;
  const canonicalTitle = pages[`${hrefToStatisticsPageSlug(metadataHref)}.title`];
  const isCanonicalTitle = title == null || title === canonicalTitle || title === localizedStatPage(metadataHref, locale).title;
  // Standard titles follow the chosen zone; custom border/plant titles already describe their subject.
  const displayTitle = isCanonicalTitle
    ? localizedPageTitle(metadataHref, title ?? pageMeta.title, locale, zone)
    : title;
  const favLabel = favoriteLabel ?? displayTitle;
  const descriptionOverride =
    typeof description === "string"
      ? description
      : pageMeta.description ?? getStatPageInfo(metadataHref, locale, zone)?.description;

  const titleRow = (
    <div className="stats-stat-page-head">
      <StatBreadcrumb href={metadataHref} title={displayTitle} />
      <SurfaceHeader
        className={styles.surfaceHeader}
        description={subtitle ? <span className="pm-detail-sub">{subtitle}</span> : undefined}
        title={displayTitle}
        titleAddon={
          <span className="flex items-center gap-1.5">
            <FavoriteButton href={href} label={favLabel} />
            <StatPageInfoTooltip href={href} descriptionOverride={descriptionOverride} />
          </span>
        }
        actions={
          <StatPageExportActions
            statHref={href}
            chartSeries={analyticsSeries}
            showAnalyticsAction={showAnalyticsAction}
            exportHandle={exportHandle}
          />
        }
      />
    </div>
  );

  const [filterSlot, setFilterSlot] = useState<ReactNode>(null);
  const filterSlotCtx = useMemo(() => ({ setFilterSlot }), []);

  const filterControlCard = (
    <div className={`explorer-control-card stats-stat-control-card ${styles.controls}`}>
      <StatisticsFilterRow
        timeLabel={filterSlot ? t("explorer.timeRange") : undefined}
        timeContent={filterSlot}
      />
    </div>
  );

  return (
    <>
      <StatPageVisitRecorder href={href} label={favLabel} />
      {children ? (
        <StatPageFilterSlotContext.Provider value={filterSlotCtx}>
          <div className="stats-stat-page-shell">
            <div className="stats-ov-sticky stats-ov-sticky--in-shell">
              {titleRow}
              {filterControlCard}
            </div>
            <div className="stats-stat-page-body">
              {children}
              <div className={bottomMain ? "pm-detail-bottom" : undefined}>
                {bottomMain}
                <StatPageAbout href={metadataHref} />
              </div>
            </div>
          </div>
        </StatPageFilterSlotContext.Provider>
      ) : (
        <div className="stats-ov-sticky">
          {titleRow}
          {filterControlCard}
        </div>
      )}
    </>
  );
}
