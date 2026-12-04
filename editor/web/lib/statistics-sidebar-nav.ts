/** Navigationseinträge unter „Statistiken“ — Baum aus `lib/i18n/statisticsNav.json`. */

import {
  STATISTICS_SECTION_HUB_HREF,
  statisticsNavRootGenerated,
} from "@/lib/statistics-nav-tree.generated";
import statisticsNavJson from "@/lib/i18n/statisticsNav.json";

export type StatisticsNavItem = {
  label: string;
  href?: string;
  children?: StatisticsNavItem[];
};

/** Oberbereich unter „Statistiken“ — für Dashboard-Kachelwahl und Gruppierung. */
export type StatisticsDashboardSection =
  | "overview"
  | "markt"
  | "erzeugung"
  | "last"
  | "international"
  | "netz";

export type StatisticsPageNavEntry = {
  href: string;
  label: string;
  section: StatisticsDashboardSection;
};

export const STATISTICS_DASHBOARD_SECTION_ORDER: StatisticsDashboardSection[] = [
  "overview",
  "markt",
  "erzeugung",
  "last",
  "international",
  "netz",
];

export const STATISTICS_DASHBOARD_SECTION_LABEL: Record<StatisticsDashboardSection, string> = {
  overview: "Übersicht",
  markt: "Markt",
  erzeugung: "Erzeugung",
  last: "Verbrauch",
  international: "International",
  netz: "Netz",
};

function dashboardSectionForTopLabel(label: string): StatisticsDashboardSection | undefined {
  switch (label) {
    case "Übersicht":
      return "overview";
    case "Markt":
      return "markt";
    case "Erzeugung":
      return "erzeugung";
    case "Verbrauch":
      return "last";
    case "International":
      return "international";
    case "Netz":
      return "netz";
    default:
      return undefined;
  }
}

function collectStatisticsPagesUnderSection(
  section: StatisticsDashboardSection,
  nodes: StatisticsNavItem[],
  out: StatisticsPageNavEntry[],
): void {
  for (const node of nodes) {
    if (node.href) {
      out.push({ href: node.href, label: node.label, section });
    }
    if (node.children?.length) {
      collectStatisticsPagesUnderSection(section, node.children, out);
    }
  }
}

export const statisticsNavRoot: StatisticsNavItem = statisticsNavRootGenerated;

/** Alle Statistik-Seiten wie in der Sidebar — für Dashboard-Auswahl (ohne dynamische Unterpfade). */
function buildStatisticsPagesForDashboard(): StatisticsPageNavEntry[] {
  const children = statisticsNavRoot.children ?? [];
  const out: StatisticsPageNavEntry[] = [];
  for (const top of children) {
    const section = dashboardSectionForTopLabel(top.label);
    if (!section) continue;
    collectStatisticsPagesUnderSection(section, [top], out);
  }
  const seen = new Set<string>();
  return out.filter((e) => {
    if (seen.has(e.href)) return false;
    seen.add(e.href);
    return true;
  });
}

const _statisticsPagesForDashboard: StatisticsPageNavEntry[] = buildStatisticsPagesForDashboard();

export function listStatisticsPagesForDashboard(): StatisticsPageNavEntry[] {
  return _statisticsPagesForDashboard;
}

const _statisticsPageByHref = new Map(_statisticsPagesForDashboard.map((e) => [e.href, e]));

export function getStatisticsPageNavEntry(href: string): StatisticsPageNavEntry | undefined {
  return _statisticsPageByHref.get(href);
}

export function sectionLabel(section: StatisticsDashboardSection): string {
  return STATISTICS_DASHBOARD_SECTION_LABEL[section];
}

/** Flache Sektion (ohne Basics/Advanced) für Sidebar v2 und Übersicht. */
export type StatisticsFlatSection = {
  id: StatisticsDashboardSection;
  label: string;
  hint: string;
  hubHref: string;
  pages: StatisticsPageNavEntry[];
};

const SECTION_HINT: Record<Exclude<StatisticsDashboardSection, "overview">, string> = {
  markt: "Preise, Reserven, Imbalance",
  erzeugung: "Solar, Wind, Konventionell, EE-Anteil",
  last: "Last, Residuallast, Prognosen",
  international: "Grenzflüsse, Handel, NTC",
  netz: "NRV, Regelenergie, Redispatch",
};

const SECTION_HUB_HREF: Record<Exclude<StatisticsDashboardSection, "overview">, string> =
  STATISTICS_SECTION_HUB_HREF as Record<Exclude<StatisticsDashboardSection, "overview">, string>;

export function sectionHubHref(section: Exclude<StatisticsDashboardSection, "overview">): string {
  return SECTION_HUB_HREF[section];
}

export type StatisticsSectionHubLayout = "flat" | "grouped";

export function statisticsSectionHubLayout(
  sectionId: Exclude<StatisticsDashboardSection, "overview">,
): StatisticsSectionHubLayout {
  const cfg = statisticsNavJson.sections[sectionId] as { hubLayout?: string } | undefined;
  return cfg?.hubLayout === "flat" ? "flat" : "grouped";
}

function isOverviewHub(href: string): boolean {
  return href === "/statistics";
}

function isOverviewNavItem(item: StatisticsNavItem): boolean {
  return item.href === "/statistics";
}

/** Alle Blatt-Seiten (ohne Übersicht), dedupliziert nach href — Labels aus `navRoot` (lokalisiert). */
export function flattenStatisticsPages(
  navRoot: StatisticsNavItem = statisticsNavRoot,
): StatisticsPageNavEntry[] {
  const topChildren = navRoot.children ?? [];
  const sectionIds = STATISTICS_DASHBOARD_SECTION_ORDER.filter((id) => id !== "overview");
  const sectionNodes = topChildren.filter((c) => !isOverviewNavItem(c));

  const out: StatisticsPageNavEntry[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < sectionIds.length; i++) {
    const sectionId = sectionIds[i];
    const node = sectionNodes[i];
    if (!node) continue;
    collectStatisticsPagesUnderSection(sectionId, [node], out);
  }

  return out.filter((p) => {
    if (seen.has(p.href)) return false;
    seen.add(p.href);
    return !isOverviewHub(p.href);
  });
}

export function flattenStatisticsSections(
  navRoot: StatisticsNavItem = statisticsNavRoot,
): StatisticsFlatSection[] {
  const topChildren = navRoot.children ?? [];
  const sectionIds = STATISTICS_DASHBOARD_SECTION_ORDER.filter((id) => id !== "overview");
  const sectionNodes = topChildren.filter((c) => !isOverviewNavItem(c));
  const pages = flattenStatisticsPages(navRoot);
  const sections: StatisticsFlatSection[] = [];

  for (let i = 0; i < sectionIds.length; i++) {
    const sectionId = sectionIds[i];
    const sectionPages = pages.filter((p) => p.section === sectionId);
    if (sectionPages.length === 0) continue;
    const nodeLabel =
      sectionNodes[i]?.label ?? STATISTICS_DASHBOARD_SECTION_LABEL[sectionId];
    sections.push({
      id: sectionId,
      label: nodeLabel,
      hint: SECTION_HINT[sectionId],
      hubHref: sectionHubHref(sectionId),
      pages: sectionPages,
    });
  }
  return sections;
}

export function countStatisticsPages(navRoot: StatisticsNavItem = statisticsNavRoot): number {
  return flattenStatisticsPages(navRoot).length;
}

/** Aktive Sektion aus pathname (Section-Hub oder Unterseite). */
export function statisticsSectionFromPathname(pathname: string): StatisticsDashboardSection | null {
  if (pathname === "/statistics") return "overview";
  const pages = listStatisticsPagesForDashboard();
  const exact = pages.find((p) => p.href === pathname);
  if (exact) return exact.section;
  for (const sectionId of STATISTICS_DASHBOARD_SECTION_ORDER) {
    if (sectionId === "overview") continue;
    const hub = sectionHubHref(sectionId);
    if (pathname === hub || pathname.startsWith(`${hub}/`)) return sectionId;
  }
  return null;
}

export type StatisticsNavGroupKey =
  | "basics"
  | "advanced"
  | "marketPrices"
  | "marketEegIndices"
  | "reservesBalancing"
  | "moreGenerationTypes"
  | "capacitiesNtc"
  | "genOverview"
  | "genRenewables"
  | "genConventional"
  | "genStorage"
  | "genForecasts"
  | "genCapacityOutages";

export type StatisticsNavGroup = {
  key: StatisticsNavGroupKey | string;
  pages: StatisticsPageNavEntry[];
};

type NavHrefEntry = string | { key: string; hrefs: NavHrefEntry[] };

type NavGroupConfig = {
  key: string;
  hrefs: NavHrefEntry[];
};

function collectHrefsFromNavEntries(entries: NavHrefEntry[]): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    if (typeof entry === "string") out.push(entry);
    else if (entry.key && entry.hrefs) out.push(...collectHrefsFromNavEntries(entry.hrefs));
  }
  return out;
}

/** Nav-Gruppen (Basics/Advanced/…) für Section-Hub-Accordion — nur sichtbare Seiten. */
export function getStatisticsNavGroupsForSection(
  sectionId: Exclude<StatisticsDashboardSection, "overview">,
  visiblePages: StatisticsPageNavEntry[],
): StatisticsNavGroup[] {
  const byHref = new Map(visiblePages.map((p) => [p.href, p]));
  const sectionCfg = statisticsNavJson.sections[sectionId];
  if (!sectionCfg?.groups?.length) {
    return visiblePages.length ? [{ key: "basics", pages: visiblePages }] : [];
  }

  const groups: StatisticsNavGroup[] = [];
  const assigned = new Set<string>();

  for (const group of sectionCfg.groups as NavGroupConfig[]) {
    const mainHrefs: string[] = [];
    const nested: { key: string; hrefs: string[] }[] = [];

    for (const entry of group.hrefs) {
      if (typeof entry === "string") mainHrefs.push(entry);
      else if (entry.key && entry.hrefs) {
        nested.push({ key: entry.key, hrefs: collectHrefsFromNavEntries(entry.hrefs) });
      }
    }

    const mainPages = mainHrefs
      .map((href) => byHref.get(href))
      .filter((p): p is StatisticsPageNavEntry => !!p);
    if (mainPages.length) {
      groups.push({ key: group.key, pages: mainPages });
      for (const p of mainPages) assigned.add(p.href);
    }

    for (const sub of nested) {
      const subPages = sub.hrefs
        .map((href) => byHref.get(href))
        .filter((p): p is StatisticsPageNavEntry => !!p);
      if (subPages.length) {
        groups.push({ key: sub.key, pages: subPages });
        for (const p of subPages) assigned.add(p.href);
      }
    }
  }

  const orphanPages = visiblePages.filter((p) => !assigned.has(p.href));
  if (orphanPages.length) {
    if (groups.length) {
      const last = groups[groups.length - 1]!;
      last.pages = [...last.pages, ...orphanPages];
    } else {
      groups.push({ key: "basics", pages: orphanPages });
    }
  }

  return groups;
}

/** i18n-Key in `navSidebar` für eine Nav-Gruppe. */
export function statisticsNavGroupMessageKey(key: string): string {
  switch (key) {
    case "basics":
      return "navSidebar.basicsBadge";
    case "advanced":
      return "navSidebar.advancedBadge";
    case "marketPrices":
      return "navSidebar.marketPrices";
    case "marketEegIndices":
      return "navSidebar.marketEegIndices";
    case "reservesBalancing":
      return "navSidebar.reservesBalancing";
    case "moreGenerationTypes":
      return "navSidebar.moreGenerationTypes";
    case "capacitiesNtc":
      return "navSidebar.capacitiesNtc";
    case "genOverview":
      return "navSidebar.genOverview";
    case "genRenewables":
      return "navSidebar.genRenewables";
    case "genConventional":
      return "navSidebar.genConventional";
    case "genStorage":
      return "navSidebar.genStorage";
    case "genForecasts":
      return "navSidebar.genForecasts";
    case "genCapacityOutages":
      return "navSidebar.genCapacityOutages";
    default:
      return "navSidebar.basicsBadge";
  }
}
