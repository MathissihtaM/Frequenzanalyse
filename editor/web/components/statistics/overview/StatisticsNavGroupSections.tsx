"use client";

import {
  getStatisticsNavGroupsForSection,
  statisticsNavGroupMessageKey,
  statisticsSectionHubLayout,
  type StatisticsDashboardSection,
  type StatisticsNavGroup,
} from "@/lib/statistics-sidebar-nav";
import {
  isScalarStatisticsPage,
  metricFromHref,
  type StatisticsSectionOverviewMeta,
} from "@/lib/statistics-overview-meta";
import type { StatSnapshotMap } from "@/lib/statistics-snapshot";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { useTranslations } from "@/lib/i18n/locale-context";
import Icon from "@/components/ui/Icon";

import StatisticsOverviewLinkTile from "./StatisticsOverviewLinkTile";
import StatisticsOverviewTile from "./StatisticsOverviewTile";

type Props = {
  block: StatisticsSectionOverviewMeta;
  snapshots: StatSnapshotMap;
  loading?: boolean;
};

function HubTileGrid({
  sectionId,
  pages,
  snapshots,
  loading,
}: {
  sectionId: Exclude<StatisticsDashboardSection, "overview">;
  pages: StatisticsSectionOverviewMeta["section"]["pages"];
  snapshots: StatSnapshotMap;
  loading?: boolean;
}) {
  const tilePages = pages.filter((p) => isScalarStatisticsPage(p.href));
  const linkPages = pages.filter((p) => !isScalarStatisticsPage(p.href));

  if (tilePages.length === 0 && linkPages.length === 0) return null;

  return (
    <div className="stats-strip-tiles stats-strip-tiles--hub stats-nav-group-tiles">
      {tilePages.map((page) => {
        const metric = metricFromHref(page.href, page.label, sectionId);
        if (!metric) return null;
        return (
          <StatisticsOverviewTile
            key={metric.id}
            metric={metric}
            snapshot={snapshots.get(metric.id)}
            loading={loading}
            hub
          />
        );
      })}
      {linkPages.map((page) => (
        <StatisticsOverviewLinkTile key={page.href} href={page.href} label={page.label} hub />
      ))}
    </div>
  );
}

function GroupAccordion({
  group,
  index,
  sectionId,
  snapshots,
  loading,
  t,
}: {
  group: StatisticsNavGroup;
  index: number;
  sectionId: Exclude<StatisticsDashboardSection, "overview">;
  snapshots: StatSnapshotMap;
  loading?: boolean;
  t: (key: TranslationKey) => string;
}) {
  if (group.pages.length === 0) return null;

  return (
    <details key={`${group.key}-${index}`} className="stats-nav-group-block" open={index === 0}>
      <summary className="stats-nav-group-head">
        <span className="stats-nav-group-title">
          {t(statisticsNavGroupMessageKey(group.key) as TranslationKey)}
        </span>
        <Icon
          name="chevron"
          size={14}
          strokeWidth={1.75}
          className="stats-nav-group-chevron"
        />
      </summary>
      <HubTileGrid
        sectionId={sectionId}
        pages={group.pages}
        snapshots={snapshots}
        loading={loading}
      />
    </details>
  );
}

export default function StatisticsNavGroupSections({ block, snapshots, loading }: Props) {
  const t = useTranslations();
  const sectionId = block.section.id as Exclude<StatisticsDashboardSection, "overview">;
  const groups = getStatisticsNavGroupsForSection(sectionId, block.section.pages);
  const hubLayout = statisticsSectionHubLayout(sectionId);

  if (!groups.length) return null;

  if (hubLayout === "flat") {
    const allPages = groups.flatMap((g) => g.pages);
    return (
      <div className="stats-nav-groups stats-nav-groups--flat">
        <HubTileGrid
          sectionId={sectionId}
          pages={allPages}
          snapshots={snapshots}
          loading={loading}
        />
      </div>
    );
  }

  return (
    <div className="stats-nav-groups">
      {groups.map((group, index) => (
        <GroupAccordion
          key={`${group.key}-${index}`}
          group={group}
          index={index}
          sectionId={sectionId}
          snapshots={snapshots}
          loading={loading}
          t={t}
        />
      ))}
    </div>
  );
}

