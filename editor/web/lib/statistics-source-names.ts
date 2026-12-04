import "@/lib/i18n/ns/statisticsPages";
import "@/lib/i18n/ns/catalog";
import generated from "@/lib/statistics-source-names.generated.json";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { entsoeZoneLabel, flowExportLabel, flowImportLabel } from "@/lib/entsoe-neighbor-labels";

const names = generated as Record<string, { titleKey: string; seriesKey?: string }>;
const countryNames = new Map<SupportedLocale, Intl.DisplayNames>();

/** Current statistics wording; disambiguate the individual series on combined pages. */
export function statisticsSourceName(blobPath: string, locale: SupportedLocale): string | null {
  const path = blobPath.replace(/^zones\/[^/]+\//, "");
  const physical = /^international\/physical_flows\/(export_to|import_from)_([A-Z0-9_]+)\.json$/.exec(path);
  if (physical) return physical[1] === "export_to" ? flowExportLabel(physical[2]!, locale) : flowImportLabel(physical[2]!, locale);
  const scheduled = /^international\/scheduled_exchanges\/(export_to|import_from)_([A-Z0-9_]+)\.json$/.exec(path);
  if (scheduled) return `${translate((scheduled[1] === "export_to" ? "statisticsPages.internationalScheduledExports.title" : "statisticsPages.internationalScheduledImports.title") as TranslationKey, locale)} · ${entsoeZoneLabel(scheduled[2]!, locale)}`;
  const cbet = /^international\/cbet\/([a-z]{2}|total)\.json$/.exec(path);
  if (cbet) {
    if (!countryNames.has(locale)) countryNames.set(locale, new Intl.DisplayNames([locale], { type: "region" }));
    const title = translate("statisticsPages.internationalCbet.title", locale);
    const neighbor = cbet[1] === "total" ? translate("statisticsPages.internationalCbet.series.gesamt", locale)
      : countryNames.get(locale)!.of(cbet[1]!.toUpperCase()) ?? cbet[1]!.toUpperCase();
    return `${title} · ${neighbor}`;
  }
  const capacity = /^international\/(?:transfer_capacities\/ntc_(week_ahead|month_ahead|year_ahead)|offered_capacity\/(intraday))_([A-Z0-9_]+)\.json$/.exec(path);
  if (capacity) {
    const titleKey = capacity[2] ? "statisticsPages.internationalOfferedCapacityIntraday.title"
      : capacity[1] === "week_ahead" ? "statisticsPages.internationalNtcWeekAhead.title"
        : capacity[1] === "month_ahead" ? "statisticsPages.internationalNtcMonthAhead.title" : "statisticsPages.internationalNtcYearAhead.title";
    return `${translate(titleKey as TranslationKey, locale)} · ${entsoeZoneLabel(capacity[3]!, locale)}`;
  }
  const mapping = names[path];
  if (!mapping) return null;
  const title = translate(mapping.titleKey as TranslationKey, locale);
  if (title === mapping.titleKey) return null;
  if (!mapping.seriesKey) return title;
  const series = translate(mapping.seriesKey as TranslationKey, locale);
  if (series === mapping.seriesKey || series === title) return title;
  return `${title} · ${series}`;
}
