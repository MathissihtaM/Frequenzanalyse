import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import type { MonthlySummary, MonthlySummaryEntry } from "@/lib/scorecard/monthly-types";
import type { ScorecardListEntry } from "@/lib/scorecard/types";

export type ScorecardMonthGroup = {
  month: string;
  entries: ScorecardListEntry[];
};

export function monthKeyFromDate(date: string): string {
  return date.slice(0, 7);
}

export function formatScorecardMonthLabel(month: string, locale: SupportedLocale = getClientLocale()): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return date.toLocaleDateString(toBcp47(locale), { month: "long", year: "numeric" });
}

/** Newest month first; days within each month stay newest-first (list input order). */
export function groupScorecardEntriesByMonth(
  entries: ScorecardListEntry[],
): ScorecardMonthGroup[] {
  const byMonth = new Map<string, ScorecardListEntry[]>();
  for (const entry of entries) {
    const month = monthKeyFromDate(entry.date);
    const bucket = byMonth.get(month);
    if (bucket) bucket.push(entry);
    else byMonth.set(month, [entry]);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, monthEntries]) => ({ month, entries: monthEntries }));
}

export function buildMonthlySummaryMap(
  summary: MonthlySummary | null,
): Map<string, MonthlySummaryEntry> {
  const map = new Map<string, MonthlySummaryEntry>();
  if (!summary) return map;
  for (const row of summary.months) {
    map.set(row.month, row);
  }
  return map;
}

export function countGroupedEntries(groups: ScorecardMonthGroup[]): number {
  return groups.reduce((sum, g) => sum + g.entries.length, 0);
}
