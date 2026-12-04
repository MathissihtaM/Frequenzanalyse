"use client";

import Link from "next/link";

import { StatisticsSectionIcon } from "@/components/statistics/overview/SectionIcons";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { sectionLabel } from "@/lib/statistics-sidebar-nav";
import type { StatisticsSectionOverviewMeta } from "@/lib/statistics-overview-meta";
import type { StatisticsDashboardSection } from "@/lib/statistics-sidebar-nav";

type Props = {
  blocks: StatisticsSectionOverviewMeta[];
};

export default function StatisticsOverviewJumpPills({ blocks }: Props) {
  const { locale } = useLocale();
  const t = useTranslations();

  return (
    <>
      {blocks.map((block) => {
        const sectionId = block.section.id as Exclude<StatisticsDashboardSection, "overview">;
        const label = localizedSectionLabel(sectionId, sectionLabel(sectionId), locale);
        return (
          <Link
            key={block.section.id}
            href={`#section-${block.section.id}`}
            className="stats-ov-pill"
          >
            <StatisticsSectionIcon section={sectionId} size={13} className="stats-ov-pill-icon" />
            <span>{label}</span>
          </Link>
        );
      })}
    </>
  );
}
