"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

import Icon from "@/components/ui/Icon";
import { StatisticsSectionIcon } from "@/components/statistics/overview/SectionIcons";
import { filterStatisticsNavByHiddenHrefs } from "@/lib/filter-statistics-nav";
import {
  buildStatisticsOverviewMeta,
  metricFromHref,
  type StatisticsSectionOverviewMeta,
} from "@/lib/statistics-overview-meta";
import {
  subscribeRecentStatVisits,
  type RecentStatVisit,
} from "@/lib/statistics-recent-visits";
import { snapshotDisplayValue } from "@/lib/statistics-snapshot";
import {
  countStatisticsPages,
  flattenStatisticsSections,
  getStatisticsNavGroupsForSection,
  getStatisticsPageNavEntry,
  statisticsNavGroupMessageKey,
  statisticsSectionHubLayout,
  statisticsNavRoot,
  STATISTICS_DASHBOARD_SECTION_LABEL,
  statisticsSectionFromPathname,
  type StatisticsDashboardSection,
  type StatisticsNavGroup,
} from "@/lib/statistics-sidebar-nav";
import { useStatisticsSnapshots } from "@/lib/use-statistics-snapshots";
import { useStatisticsCombinedHiddenHrefs } from "@/lib/use-statistics-combined-hidden";
import { subscribeFavorites, type UserFavorite } from "@/lib/user-data";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { navLabelByHref } from "@/lib/i18n/nav-labels.generated";
import { localizedSectionHint, localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { useTranslatedStatisticsNavRoot } from "@/lib/i18n/use-translated-nav";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";

type Props = {
  collapsed: boolean;
};

function groupKey(sectionId: string, groupId: string): string {
  return `${sectionId}:${groupId}`;
}

function defaultOpenGroupKeys(
  sectionId: string,
  groups: StatisticsNavGroup[],
  pathname: string,
): string[] {
  const keys: string[] = [];
  for (const group of groups) {
    if (group.pages.some((p) => pathname === p.href)) {
      keys.push(groupKey(sectionId, group.key));
    }
  }
  if (keys.length === 0 && groups[0]) {
    keys.push(groupKey(sectionId, groups[0].key));
  }
  return keys;
}

export default function StatisticsSidebarNav({ collapsed }: Props) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { hidden, loaded } = useStatisticsCombinedHiddenHrefs();
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [recent, setRecent] = useState<RecentStatVisit[]>([]);
  const [openSectionIds, setOpenSectionIds] = useState<Set<string>>(() => new Set());
  const [openGroupKeys, setOpenGroupKeys] = useState<Set<string>>(() => new Set());

  const navRoot = useMemo(
    () => (loaded ? filterStatisticsNavByHiddenHrefs(statisticsNavRoot, hidden) : statisticsNavRoot),
    [hidden, loaded],
  );
  const translatedNavRoot = useTranslatedStatisticsNavRoot(navRoot);
  const { locale } = useLocale();
  const t = useTranslations();

  const sections = useMemo(() => flattenStatisticsSections(translatedNavRoot), [translatedNavRoot]);
  const sectionMeta = useMemo(() => buildStatisticsOverviewMeta(sections), [sections]);
  const pageCount = countStatisticsPages(navRoot);

  const favoriteMetrics = useMemo(
    () =>
      favorites
        .map((f) => {
          const nav = getStatisticsPageNavEntry(f.href);
          const section = nav?.section ?? ("markt" as StatisticsDashboardSection);
          return metricFromHref(f.href, f.label, section);
        })
        .filter((m): m is NonNullable<typeof m> => m != null),
    [favorites],
  );

  const metricsToLoad = useMemo(() => favoriteMetrics, [favoriteMetrics]);

  useEffect(() => {
    if (!user) {
      setFavorites([]);
      setRecent([]);
      return;
    }
    const unsubF = subscribeFavorites(user.uid, setFavorites);
    const unsubR = subscribeRecentStatVisits(user.uid, setRecent);
    return () => {
      unsubF();
      unsubR();
    };
  }, [user]);

  const activeSection = statisticsSectionFromPathname(pathname);
  const isStatsOverview = pathname === "/statistics";

  useEffect(() => {
    if (!activeSection || activeSection === "overview") return;

    setOpenSectionIds((prev) => {
      if (prev.has(activeSection)) return prev;
      return new Set(prev).add(activeSection);
    });

    const block = sectionMeta.find((b) => b.section.id === activeSection);
    if (!block) return;

    const sectionId = block.section.id as Exclude<StatisticsDashboardSection, "overview">;
    if (statisticsSectionHubLayout(sectionId) !== "grouped") return;

    const groups = getStatisticsNavGroupsForSection(sectionId, block.section.pages);
    const defaults = defaultOpenGroupKeys(sectionId, groups, pathname);
    setOpenGroupKeys((prev) => {
      const next = new Set(prev);
      for (const key of defaults) next.add(key);
      return next;
    });
  }, [activeSection, pathname, sectionMeta]);

  const { snapshots, dataUpdatedAt } = useStatisticsSnapshots(metricsToLoad, null);

  const toggleSection = (sectionId: string) => {
    setOpenSectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const toggleGroup = (sectionId: string, key: string) => {
    const composite = groupKey(sectionId, key);
    setOpenGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(composite)) next.delete(composite);
      else next.add(composite);
      return next;
    });
  };

  if (collapsed) return null;

  return (
    <>
      <div className="pm-nav-eyebrow">
        <span>{t("navSidebar.sections")}</span>
      </div>
      <div className="pm-nav-sections">
        {sectionMeta.map((block) => {
          const sectionId = block.section.id as Exclude<StatisticsDashboardSection, "overview">;
          const isSectionActive = activeSection === sectionId && !isStatsOverview;
          const sectionOpen = openSectionIds.has(sectionId);
          return (
            <SidebarStatisticsSection
              key={sectionId}
              block={block}
              sectionId={sectionId}
              isSectionActive={isSectionActive}
              open={sectionOpen}
              onToggle={() => toggleSection(sectionId)}
              pathname={pathname}
              locale={locale}
              openGroupKeys={openGroupKeys}
              onToggleGroup={(groupKeyId) => toggleGroup(sectionId, groupKeyId)}
            />
          );
        })}
      </div>

      {user && favorites.length > 0 ? (
        <>
          <div className="pm-nav-eyebrow pm-nav-eyebrow--spread">
            <span>{t("common.favorites")}</span>
            <span className="pm-nav-eyebrow-num">{favorites.length}</span>
          </div>
          <div className="pm-nav-list">
            {favorites.slice(0, 8).map((f) => {
              const metric = metricFromHref(f.href, f.label, "markt");
              const snap = metric ? snapshots.get(metric.id) : undefined;
              const isFavActive = pathname === f.href;
              return (
                <Link
                  key={f.id}
                  href={f.href}
                  className={`pm-nav-fav${isFavActive ? " pm-nav-fav--active" : ""}`}
                >
                  <StarIcon />
                  <span className="pm-nav-fav-label">{navLabelByHref(f.href, locale, f.label)}</span>
                  <span className="pm-nav-fav-val">
                    {snapshotDisplayValue(snap)}
                  </span>
                </Link>
              );
            })}
          </div>
        </>
      ) : null}

      {user && recent.length > 0 ? (
        <>
          <div className="pm-nav-eyebrow">
            <span>{t("navSidebar.recent")}</span>
          </div>
          <div className="pm-nav-list">
            {recent.slice(0, 5).map((r) => (
              <Link
                key={r.id}
                href={r.href}
                className={`pm-nav-rec${pathname === r.href ? " pm-nav-rec--active" : ""}`}
              >
                <ClockIcon />
                <span className="pm-nav-rec-label">
                  {navLabelByHref(r.href, locale, r.label)}
                </span>
                <span className="pm-nav-rec-tag">
                  {localizedSectionLabel(
                    r.section,
                    STATISTICS_DASHBOARD_SECTION_LABEL[r.section],
                    locale,
                  )}
                </span>
              </Link>
            ))}
          </div>
        </>
      ) : null}

      {dataUpdatedAt ? (
        <p className="pm-sidebar-data-status">
          {t("navSidebar.dataLive")}{" "}
          {formatLocalDateTimeShort(dataUpdatedAt, locale).split(", ").pop()}
        </p>
      ) : null}

      <span className="sr-only">{t("navSidebar.statPagesSrOnly", { count: pageCount })}</span>
    </>
  );
}

function SidebarStatisticsSection({
  block,
  sectionId,
  isSectionActive,
  open,
  onToggle,
  pathname,
  locale,
  openGroupKeys,
  onToggleGroup,
}: {
  block: StatisticsSectionOverviewMeta;
  sectionId: Exclude<StatisticsDashboardSection, "overview">;
  isSectionActive: boolean;
  open: boolean;
  onToggle: () => void;
  pathname: string;
  locale: SupportedLocale;
  openGroupKeys: Set<string>;
  onToggleGroup: (groupKeyId: string) => void;
}) {
  const t = useTranslations();
  const hub =
    sectionId === "last" ? "/statistics#section-last" : block.section.hubHref;
  const hubLayout = statisticsSectionHubLayout(sectionId);
  const groups = getStatisticsNavGroupsForSection(sectionId, block.section.pages);

  return (
    <div className="pm-nav-section-block">
      <div className="pm-nav-sec-entry">
        <Link
          href={hub}
          className={`pm-nav-sec${isSectionActive ? " pm-nav-sec--active" : ""}`}
          title={`${localizedSectionLabel(sectionId, block.section.label, locale)} – ${localizedSectionHint(sectionId, locale)}`}
        >
          <span className="pm-nav-icon">
            <StatisticsSectionIcon section={sectionId} />
          </span>
          <span className="pm-nav-sec-text">
            <span className="pm-nav-sec-label">
              {localizedSectionLabel(sectionId, block.section.label, locale)}
            </span>
            <span className="pm-nav-sec-count">
              {t(block.section.pages.length === 1 ? "navSidebar.pagesCountOne" : "navSidebar.pagesCount", { count: block.section.pages.length })}
            </span>
          </span>
        </Link>
        <button
          type="button"
          className="pm-nav-statistics-toggle pm-nav-sec-toggle"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={
            open
              ? t("navSidebar.collapseSection", {
                  section: localizedSectionLabel(sectionId, block.section.label, locale),
                })
              : t("navSidebar.expandSection", {
                  section: localizedSectionLabel(sectionId, block.section.label, locale),
                })
          }
        >
          <Icon
            name="chevron"
            size={16}
            strokeWidth={1.75}
            className={`pm-nav-chevron${open ? " pm-nav-chevron--open" : ""}`}
          />
        </button>
      </div>

      <div
        className="grid transition-[grid-template-rows] duration-200 ease-in-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <div className="pm-nav-tree">
            {hubLayout === "flat" ? (
              <div className="pm-nav-list pm-nav-list--pages">
                {block.section.pages.map((page) => (
                  <SidebarStatPageLink
                    key={page.href}
                    page={page}
                    pathname={pathname}
                    locale={locale}
                  />
                ))}
              </div>
            ) : (
              <div className="pm-nav-groups pm-nav-groups--nested">
                {groups.map((group) => (
                  <SidebarNavGroup
                    key={group.key}
                    group={group}
                    pathname={pathname}
                    locale={locale}
                    open={openGroupKeys.has(groupKey(sectionId, group.key))}
                    onToggle={() => onToggleGroup(group.key)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarNavGroup({
  group,
  pathname,
  locale,
  open,
  onToggle,
}: {
  group: StatisticsNavGroup;
  pathname: string;
  locale: SupportedLocale;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations();

  if (!group.pages.length) return null;

  return (
    <div className="pm-nav-group-block">
      <button
        type="button"
        className="pm-nav-group-summary"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="pm-nav-group-summary-label">
          {t(statisticsNavGroupMessageKey(group.key) as TranslationKey)}
        </span>
        <Icon
          name="chevron"
          size={14}
          strokeWidth={1.75}
          className={`pm-nav-group-chevron${open ? " pm-nav-group-chevron--open" : ""}`}
        />
      </button>
      <div
        className="grid transition-[grid-template-rows] duration-200 ease-in-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <div className="pm-nav-list pm-nav-list--pages">
            {group.pages.map((page) => (
              <SidebarStatPageLink
                key={page.href}
                page={page}
                pathname={pathname}
                locale={locale}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarStatPageLink({
  page,
  pathname,
  locale,
}: {
  page: { href: string; label: string };
  pathname: string;
  locale: SupportedLocale;
}) {
  const label = navLabelByHref(page.href, locale, page.label);
  const isPageActive = pathname === page.href;

  return (
    <Link
      href={page.href}
      className={`pm-nav-page${isPageActive ? " pm-nav-page--active" : ""}`}
      title={label}
    >
      <span className="pm-nav-page-label">{label}</span>
    </Link>
  );
}

function StarIcon() {
  return (
    <svg className="pm-nav-fav-star" viewBox="0 0 24 24" aria-hidden>
      <path
        d="M12 2.5l2.95 5.98 6.6.96-4.78 4.66 1.13 6.58L12 17.6l-5.9 3.1 1.13-6.58L2.45 9.44l6.6-.96L12 2.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="pm-nav-rec-clock" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden>
      <circle cx="8" cy="8" r="6" strokeWidth="1.5" />
      <path d="M8 4.5v3.8l2.4 1.6" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
