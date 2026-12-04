import { navLabelByHref, translateNavLabel } from "@/lib/i18n/nav-labels.generated";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { sectionLabel, type StatisticsPageNavEntry } from "@/lib/statistics-sidebar-nav";
import { normalizeStatisticsSearch, STATISTICS_SEARCH_ALIASES } from "@/lib/statistics-discovery";

/** Search the route's displayed title, retaining original labels and route slugs as aliases. */
export function scoreStatisticsPage(page: StatisticsPageNavEntry, query: string, locale: SupportedLocale): number {
  const q = normalizeStatisticsSearch(query);
  if (!q) return 0;
  const labels = [navLabelByHref(page.href, locale, page.label), page.label]
    .map(normalizeStatisticsSearch);
  if (labels.some((label) => label === q)) return 100;
  if (labels.some((label) => label.startsWith(q))) return 80;
  if (labels.some((label) => label.includes(q))) return 60;
  const aliases = (STATISTICS_SEARCH_ALIASES[page.href] ?? []).map(normalizeStatisticsSearch);
  if (aliases.some((alias) => alias.includes(q))) return 50;
  // Multi-word searches may combine the displayed name with a familiar alias.
  const words = q.split(/\s+/);
  if (words.length > 1 && words.every((word) => [...labels, ...aliases].some((text) => text.includes(word)))) return 45;
  const section = sectionLabel(page.section);
  if (translateNavLabel(section, locale).toLowerCase().includes(q) || section.toLowerCase().includes(q)) return 40;
  if (page.href.toLowerCase().includes(q)) return 20;
  return 0;
}
