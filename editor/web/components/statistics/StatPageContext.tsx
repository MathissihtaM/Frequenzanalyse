"use client";
import "@/lib/i18n/ns/statistics";

import Link from "next/link";

import { getStatPageInfo } from "@/lib/data-source-info";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { localizedStatTile } from "@/lib/i18n/statistics-i18n";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import {
  flattenStatisticsSections,
  getStatisticsNavGroupsForSection,
  getStatisticsPageNavEntry,
  sectionHubHref,
  sectionLabel,
  type StatisticsDashboardSection,
} from "@/lib/statistics-sidebar-nav";
import { zoneLabel } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

type SectionId = Exclude<StatisticsDashboardSection, "overview">;

function sectionOf(href: string): SectionId | null {
  const entry = getStatisticsPageNavEntry(href);
  return entry && entry.section !== "overview" ? (entry.section as SectionId) : null;
}

/** "Daten › Markt › Day-Ahead-Preis" above a statistics page title. */
export function StatBreadcrumb({ href, title }: { href: string; title: string }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const section = sectionOf(href);
  return (
    <nav aria-label={t("statistics.breadcrumb")} className="pm-crumbs">
      <Link href="/statistics">{t("common.navData")}</Link>
      {section ? (
        <>
          <span aria-hidden>›</span>
          <Link href={sectionHubHref(section)}>{localizedSectionLabel(section, sectionLabel(section), locale)}</Link>
        </>
      ) : null}
      <span aria-hidden>›</span>
      <span>{title}</span>
    </nav>
  );
}

/** Source facts and sibling pages below a statistics chart. */
export function StatPageAbout({ href }: { href: string }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const info = getStatPageInfo(href, locale, zone);
  const section = sectionOf(href);
  let related: { href: string; title: string }[] = [];
  if (section) {
    const pages = flattenStatisticsSections().find((s) => s.id === section)?.pages ?? [];
    const group = getStatisticsNavGroupsForSection(section, pages).find((g) => g.pages.some((p) => p.href === href));
    related = (group?.pages ?? pages)
      .filter((p) => p.href !== href)
      .slice(0, 6)
      .map((p) => ({ href: p.href, title: localizedStatTile(p.href, locale, zone).title || p.label }));
  }
  if (!info && related.length === 0) return null;
  return (
    <div className="pm-about">
      {info ? (
        <section aria-labelledby="about-h">
          <h2 id="about-h">{t("statistics.aboutData")}</h2>
          <dl>
            <dt>{t("statistics.aboutSource")}</dt>
            <dd>{info.sourceUrl ? <a href={info.sourceUrl} target="_blank" rel="noreferrer">{info.source}</a> : info.source}</dd>
            <dt>{t("statistics.aboutZone")}</dt>
            <dd>{zoneLabel(zone, locale)}</dd>
          </dl>
        </section>
      ) : null}
      {related.length ? (
        <section aria-labelledby="rel-h">
          <h2 id="rel-h">{t("statistics.related")}</h2>
          <ul>
            {related.map((r) => (
              <li key={r.href}><Link href={r.href}><span>{r.title}</span><span aria-hidden>›</span></Link></li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
