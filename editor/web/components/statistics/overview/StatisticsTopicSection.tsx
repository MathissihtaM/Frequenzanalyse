"use client";
import "@/lib/i18n/ns/statistics";

import Link from "next/link";

import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { localizedStatTile } from "@/lib/i18n/statistics-i18n";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { formatStatValue } from "@/lib/statistics-format";
import { isScalarStatisticsPage, metricFromHref, type StatisticsSectionOverviewMeta } from "@/lib/statistics-overview-meta";
import type { StatSnapshotMap } from "@/lib/statistics-snapshot";
import {
  getStatisticsNavGroupsForSection,
  sectionHubHref,
  sectionLabel,
  statisticsNavGroupMessageKey,
  type StatisticsDashboardSection,
} from "@/lib/statistics-sidebar-nav";
import { useZone } from "@/lib/zone/zone-context";
import { scoreStatisticsPage } from "@/lib/statistics-command-search";

const EXPLANATION_KEYS: Record<string, TranslationKey> = {
  "/statistics/market/net-position": "statistics.tradeBalanceHint",
  "/statistics/market/voaa": "statistics.voaaHint",
  "/statistics/market/gcc-ampel": "statistics.gccHint",
  "/statistics/grid/mol-deviations": "statistics.molHint",
  "/statistics/grid/afrr-mfrr-optimization": "statistics.reserveOptimizationHint",
};

type SectionId = Exclude<StatisticsDashboardSection, "overview">;

export function valueTimeLabel(ms: number | undefined, locale: SupportedLocale, now = Date.now()): string {
  if (ms == null) return "";
  const d = new Date(ms);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString(toBcp47(locale), { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(toBcp47(locale), { day: "2-digit", month: "2-digit" }) + ".";
}

/** One topic of the data overview: grouped page list, each page with its latest value when it has one. */
export default function StatisticsTopicSection({
  block,
  snapshots,
  query,
  showAllLink = true,
}: {
  block: StatisticsSectionOverviewMeta;
  snapshots: StatSnapshotMap;
  query: string;
  showAllLink?: boolean;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const id = block.section.id as SectionId;
  const q = query.trim().toLowerCase();
  const groups = getStatisticsNavGroupsForSection(id, block.section.pages)
    .map((g) => ({
      ...g,
      pages: g.pages
        .map((p) => ({ ...p, title: localizedStatTile(p.href, locale, zone).title || p.label }))
        .filter((p) => !q || scoreStatisticsPage(p, q, locale) > 0),
    }))
    .filter((g) => g.pages.length > 0);
  if (groups.length === 0) return null;
  const pageCount = groups.reduce((n, g) => n + g.pages.length, 0);
  const title = localizedSectionLabel(id, sectionLabel(id), locale);
  const showGroupTitles = groups.length > 1;

  const renderGroup = (g: typeof groups[number], showTitle = true) => (
    <div key={g.key} className="pm-topic-group">
      {showTitle && showGroupTitles ? <h3>{t(statisticsNavGroupMessageKey(g.key) as TranslationKey)}</h3> : null}
      <ul>
        {g.pages.map((p) => {
          const metric = isScalarStatisticsPage(p.href) ? metricFromHref(p.href, p.label, id) : null;
          const snap = metric ? snapshots.get(metric.id) : undefined;
          const hasValue = g.key !== "advanced" && metric && snap?.value != null;
          const explanation = EXPLANATION_KEYS[p.href];
          return <li key={p.href}>
            <Link href={p.href} prefetch={false}>
              <span className="pm-topic-label">{p.title}{explanation ? <small>{t(explanation)}</small> : null}</span>
              {hasValue ? <span className="pm-topic-value">
                <strong>{formatStatValue(snap!.value!, "", locale).trim()}</strong>
                <span> {metric!.unit}{snap!.valueAtMs ? ` · ${valueTimeLabel(snap!.valueAtMs, locale)}` : ""}</span>
              </span> : <span className="pm-topic-arrow" aria-hidden>›</span>}
            </Link>
          </li>;
        })}
      </ul>
    </div>
  );

  return (
    <section id={`section-${id}`} aria-labelledby={`topic-${id}-h`} className="pm-topic">
      <header className="pm-topic-head">
        <h2 id={`topic-${id}-h`}>
          {title} <span>· {t("statistics.topicPages", { count: String(pageCount) })}</span>
        </h2>
        {showAllLink ? <Link href={sectionHubHref(id)}>{t("statistics.viewAll")} ›</Link> : null}
      </header>
      <div className="pm-topic-groups">
        {groups.filter((g) => g.key !== "advanced").map((g) => renderGroup(g))}
      </div>
      {groups.filter((g) => g.key === "advanced").map((g) => q ? (
        <div key={`search-${g.key}`} className="pm-topic-specialists-results">{renderGroup(g)}</div>
      ) : (
        <details key={g.key} className="pm-topic-specialists">
          <summary>{t("statistics.specialistStatistics")} <span>({g.pages.length})</span></summary>
          {renderGroup(g, false)}
        </details>
      ))}
    </section>
  );
}
