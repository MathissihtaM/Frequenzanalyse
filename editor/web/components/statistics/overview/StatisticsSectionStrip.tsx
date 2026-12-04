"use client";
import "@/lib/i18n/ns/statistics";

import Link from "next/link";
import type { ReactNode } from "react";

import StatisticsNavGroupSections from "@/components/statistics/overview/StatisticsNavGroupSections";
import StatisticsOverviewLinkTile from "@/components/statistics/overview/StatisticsOverviewLinkTile";
import StatisticsOverviewTile from "@/components/statistics/overview/StatisticsOverviewTile";
import { useTranslations } from "@/lib/i18n/locale-context";
import { PREVIEW_TILE_LIMIT, type StatisticsSectionOverviewMeta } from "@/lib/statistics-overview-meta";
import type { StatSnapshotMap } from "@/lib/statistics-snapshot";

type Props = {
  block: StatisticsSectionOverviewMeta;
  snapshots: StatSnapshotMap;
  icon: ReactNode;
  /** Nur diese Sektion anzeigen (Section-Hub). */
  sectionOnly?: boolean;
  loading?: boolean;
};

export default function StatisticsSectionStrip({
  block,
  snapshots,
  icon,
  sectionOnly,
  loading,
}: Props) {
  const t = useTranslations();
  const previewTiles = sectionOnly ? block.tileMetrics : block.previewTileMetrics;
  const previewLinkPages = sectionOnly
    ? []
    : block.linkOnlyPages.slice(0, Math.max(0, PREVIEW_TILE_LIMIT - previewTiles.length));
  const previewHrefs = new Set([
    ...previewTiles.map((m) => m.href),
    ...previewLinkPages.map((p) => p.href),
  ]);
  const moreCount = sectionOnly
    ? 0
    : block.section.pages.filter((p) => !previewHrefs.has(p.href)).length;
  const hasTiles =
    sectionOnly
      ? block.tileMetrics.length > 0 || block.linkOnlyPages.length > 0
      : previewTiles.length > 0 || previewLinkPages.length > 0;

  if (sectionOnly) {
    return (
      <div className="stats-hub-content" id={`section-${block.section.id}`}>
        {!hasTiles ? (
          <p className="stats-hub-empty text-sm text-[var(--text-muted)]">
            {t("statistics.zoneSectionEmpty")}
          </p>
        ) : (
          <StatisticsNavGroupSections
            block={block}
            snapshots={snapshots}
            loading={loading}
          />
        )}
      </div>
    );
  }

  return (
    <section className="stats-strip" id={`section-${block.section.id}`}>
      <div className="stats-strip-head">
        <div className="stats-strip-id">
          <div className="stats-strip-icon">{icon}</div>
          <div className="stats-strip-id-text">
            <h2 className="stats-strip-name">
              {t(`statistics.sections.${block.section.id}.label` as Parameters<typeof t>[0])}
            </h2>
          </div>
        </div>
        <div className="stats-strip-actions">
          <Link href={block.section.hubHref} className="stats-strip-open">
            {t("statistics.viewSection")}
            <ArrowIcon />
          </Link>
        </div>
      </div>
      {!hasTiles ? (
        <p className="stats-strip-empty px-4 pb-4 text-sm text-[var(--text-muted)]">
          {t("statistics.zoneSectionEmpty")}
        </p>
      ) : null}
      <>
        <div className="stats-strip-tiles">
            {previewTiles.map((metric) => (
              <StatisticsOverviewTile
                key={metric.id}
                metric={metric}
                snapshot={snapshots.get(metric.id)}
                loading={loading}
              />
            ))}
            {previewLinkPages.map((page) => (
              <StatisticsOverviewLinkTile
                key={page.href}
                href={page.href}
                label={page.label}
              />
            ))}
          </div>
          {moreCount > 0 ? (
            <div className="stats-strip-more-row">
              <Link href={block.section.hubHref} className="stats-strip-more">
                {t("statistics.moreStatistics", { count: moreCount })}
                <ArrowIcon />
              </Link>
            </div>
          ) : null}
      </>
    </section>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
