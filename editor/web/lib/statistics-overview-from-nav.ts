import { statisticsNavRoot, type StatisticsNavItem } from "@/lib/statistics-sidebar-nav";

export type OverviewSection = {
  title: string;
  basics: { href: string; label: string }[];
  advanced: { href: string; label: string }[];
};

function collectLinks(node: StatisticsNavItem): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  const walk = (n: StatisticsNavItem) => {
    if (n.href) out.push({ href: n.href, label: n.label });
    for (const c of n.children ?? []) walk(c);
  };
  walk(node);
  return out;
}

/** Flacht die Sidebar-Struktur für die Statistik-Übersichtsseite (Basics / Advanced). */
export function statisticsOverviewSections(
  navRoot: StatisticsNavItem = statisticsNavRoot,
): OverviewSection[] {
  const sections: OverviewSection[] = [];
  for (const cat of navRoot.children ?? []) {
    if (cat.label === "Übersicht") continue;

    if (cat.href && (!cat.children || cat.children.length === 0)) {
      sections.push({
        title: cat.label,
        basics: [{ href: cat.href, label: cat.label }],
        advanced: [],
      });
      continue;
    }

    if (!cat.children?.length) continue;

    let basics: StatisticsNavItem | undefined;
    let advanced: StatisticsNavItem | undefined;
    for (const sub of cat.children) {
      if (sub.label === "Basics") basics = sub;
      if (sub.label === "Advanced") advanced = sub;
    }

    if (!basics && !advanced) continue;

    sections.push({
      title: cat.label,
      basics: basics ? collectLinks(basics) : [],
      advanced: advanced ? collectLinks(advanced) : [],
    });
  }
  return sections;
}
