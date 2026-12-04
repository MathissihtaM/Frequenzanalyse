import "@/lib/i18n/ns/contentShell";
import type contentShellDe from "@/lib/i18n/locales/de/contentShell.json";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { getNestedMessages } from "@/lib/i18n/messages.generated";
import { DEFAULT_ZONE, zoneLabel, formatZoneCode } from "@/lib/zone-labels";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/lib/i18n/locales";

export type ContentShellMessages = typeof contentShellDe;

/** English ships with the importing route; other languages load with the UI language. */
function contentShellFor(locale: SupportedLocale): ContentShellMessages {
  const copy = getNestedMessages(locale, "contentShell") ?? getNestedMessages(DEFAULT_UI_LOCALE, "contentShell");
  return copy as unknown as ContentShellMessages;
}

/** Structured loading/help copy follows the selected UI language. */
export function getContentShell(
  locale: SupportedLocale = DEFAULT_LOCALE,
  zone: string = DEFAULT_ZONE,
): ContentShellMessages {
  const source = contentShellFor(locale);
  const values = { zone: zoneLabel(zone, locale), zoneCode: formatZoneCode(zone, locale) };
  const interpolate = (text: string) => text.replace(/\{(zone|zoneCode)\}/g, (_, key: keyof typeof values) => values[key]);
  const d = source.dashboard;
  return {
    ...source,
    dashboard: {
      ...d,
      h1: interpolate(d.h1),
      lead: interpolate(d.lead),
      noscript: interpolate(d.noscript),
      links: { ...d.links, statistics: interpolate(d.links.statistics) },
      sections: {
        ...d.sections,
        market: { ...d.sections.market, body: interpolate(d.sections.market.body) },
        explorer: { ...d.sections.explorer, body: interpolate(d.sections.explorer.body) },
        sources: { ...d.sections.sources, body: interpolate(zone === DEFAULT_ZONE ? d.sections.sources.body : d.sections.sources.bodyInternational) },
      },
    },
  };
}
