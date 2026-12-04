import { catalogEntryById, catalogIdForZone } from "@/lib/catalog-zone";
import { ENTSOE_CATALOG, type ExplorerPreset } from "@/lib/entsoe-catalog";
import { explorerColorAtIndex } from "@/lib/explorer-theme";
import { EXPLORER_MAX_SERIES, type ExplorerSeriesConfig } from "@/lib/explorer-types";
import { buildVariableDisplayName } from "@/lib/i18n/catalog-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";

/** Comparison shortcuts must retain separate variables and their separate units. */
export function comparisonSeriesForPreset(
  preset: ExplorerPreset,
  zone: string,
  takenNames: ReadonlySet<string>,
  locale: SupportedLocale,
): ExplorerSeriesConfig[] {
  if (!preset.seriesGroups || takenNames.size + preset.seriesGroups.length > EXPLORER_MAX_SERIES) return [];
  const names = new Set(takenNames);
  const result: ExplorerSeriesConfig[] = [];
  for (const group of preset.seriesGroups) {
    const sources = group.catalogIds.map((id) => ({ catalogId: catalogIdForZone(id, zone), zone, pipeline: [] }));
    const entries = sources.map((source) => catalogEntryById(ENTSOE_CATALOG, source.catalogId, zone));
    if (entries.some((entry) => !entry)) return [];
    let variableName = group.variableName;
    let suffix = 2;
    while (names.has(variableName)) variableName = `${group.variableName}_${suffix++}`;
    names.add(variableName);
    result.push({
      sources,
      sourceFormula: "",
      variableName,
      displayName: entries.map((entry) => buildVariableDisplayName(entry!, locale)).join(" + "),
      color: explorerColorAtIndex(takenNames.size + result.length),
    });
  }
  return result;
}
