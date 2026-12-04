import "@/lib/i18n/ns/explorer";
import type { CatalogEntry, ExplorerPreset } from "@/lib/data-catalog-types";
import { DEFAULT_EXPLORATIONS, type DefaultExploration } from "@/lib/explorer-defaults";
import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import { catalogEntryById } from "@/lib/catalog-zone";
import type { ExplorerSeriesConfig } from "@/lib/explorer-types";
import { buildVariableDisplayName } from "@/lib/i18n/catalog-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";

function presetKey(id: string, field: "label" | "description"): TranslationKey {
  return `explorer.preset_${id.replace(/\./g, "_")}_${field}` as TranslationKey;
}

function templateKey(id: string, field: "name" | "description"): TranslationKey {
  return `explorer.template_${id.replace(/-/g, "_")}_${field}` as TranslationKey;
}

export function localizedExplorerPreset(
  preset: ExplorerPreset,
  locale: SupportedLocale,
): ExplorerPreset {
  if (locale === "de") return preset;
  const label = translate(presetKey(preset.id, "label"), locale);
  const description = translate(presetKey(preset.id, "description"), locale);
  return {
    ...preset,
    label: label.startsWith("explorer.") ? preset.label : label,
    description: description.startsWith("explorer.") ? preset.description : description,
  };
}

function localizeSeriesDisplayName(
  series: ExplorerSeriesConfig,
  locale: SupportedLocale,
): string {
  if (locale === "de") return series.displayName;
  if (!series.sourceFormula && series.sources.length === 1) {
    const source = series.sources[0]!;
    const entry = catalogEntryById(ENTSOE_CATALOG, source.catalogId, source.zone);
    if (entry) return buildVariableDisplayName(entry, locale);
  }
  const key = `explorer.templateSeries_${series.variableName}` as TranslationKey;
  const translated = translate(key, locale);
  if (!translated.startsWith("explorer.")) return translated;
  return series.displayName;
}

export function localizeExplorationSeries(
  series: ExplorerSeriesConfig[],
  locale: SupportedLocale,
): ExplorerSeriesConfig[] {
  if (locale === "de") return series;
  return series.map((s) => ({
    ...s,
    displayName: localizeSeriesDisplayName(s, locale),
  }));
}

export function localizedDefaultExploration(
  exploration: DefaultExploration,
  locale: SupportedLocale,
): DefaultExploration {
  const original = DEFAULT_EXPLORATIONS.find((item) => item.id === exploration.id);
  const sourcesChanged = original && (
    original.config.series.length !== exploration.config.series.length ||
    original.config.series.some((item, index) =>
      item.sources.length !== exploration.config.series[index]?.sources.length,
    )
  );
  const name = translate(templateKey(exploration.id, "name"), locale);
  const description = translate(templateKey(exploration.id, "description"), locale);
  const series = localizeExplorationSeries(exploration.config.series, locale);
  return {
    ...exploration,
    name: name.startsWith("explorer.") ? exploration.name : name,
    description: sourcesChanged
      ? series.map((item) => item.displayName).join(" · ")
      : description.startsWith("explorer.") ? exploration.description : description,
    config: {
      ...exploration.config,
      series,
    },
  };
}
