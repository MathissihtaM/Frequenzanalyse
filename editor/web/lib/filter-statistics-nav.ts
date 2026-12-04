import type { StatisticsNavItem } from "@/lib/statistics-sidebar-nav";

/** Entfernt Einträge, deren `href` in `hidden` vorkommt; leere Zweige werden zusammen mit ihren Eltern gestutzt. */
export function filterStatisticsNavByHiddenHrefs(
  root: StatisticsNavItem,
  hidden: ReadonlySet<string>,
): StatisticsNavItem {
  function walk(item: StatisticsNavItem): StatisticsNavItem | null {
    if (item.children?.length) {
      const next = item.children.map(walk).filter((c): c is StatisticsNavItem => c != null);
      if (next.length === 0) return null;
      return { ...item, children: next };
    }
    if (item.href && hidden.has(item.href)) return null;
    return item;
  }

  const kids =
    root.children?.map(walk).filter((c): c is StatisticsNavItem => c != null) ?? [];
  return { ...root, children: kids };
}
