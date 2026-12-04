import "@/lib/i18n/ns/statistics";
import "@/lib/i18n/ns/statisticsPages";
/**
 * Centralized statistics page titles, subtitles and descriptions from i18n messages.
 */
import type { SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage as lookupFlatMessage } from "@/lib/i18n/translate";
import { navLabelByHref } from "@/lib/i18n/nav-labels.generated";
import { localizedPageTitle } from "@/lib/i18n/translate-nav";
import { catalogDescriptionTemplate } from "@/lib/i18n/catalog-labels";
import { stripDeLuOnlySourceMentions } from "@/lib/catalog-zone";
import {
  entsoeZoneLabel,
  flowExportLabel,
  flowImportLabel,
} from "@/lib/entsoe-neighbor-labels";
import { getPsrLabel } from "@/lib/generation-source-colors";
import { DEFAULT_ZONE, formatZoneCode, zoneLabel } from "@/lib/zone-labels";

export function hrefToStatisticsPageSlug(href: string): string {
  const rest = href.replace(/^\/statistics\/?/, "").replace(/\/$/, "");
  if (!rest) return "overview";
  const segs = rest.split("/").map((seg) =>
    seg
      .replace(/^\[|\]$/g, "")
      .replace(/-([a-z0-9])/gi, (_, c) => c.toUpperCase())
      .replace(/[^a-zA-Z0-9]/g, ""),
  );
  return segs
    .map((s, i) =>
      i === 0
        ? s.charAt(0).toLowerCase() + s.slice(1)
        : s.charAt(0).toUpperCase() + s.slice(1),
    )
    .join("");
}

function interpolate(text: string, params: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key) => params[key] ?? `{${key}}`);
}

export function localizedStatPage(
  href: string,
  locale: SupportedLocale,
  zone?: string,
): LocalizedStatPage {
  const messages = getMessagesForLocale(locale);
  const pages = messages.statisticsPages as Record<string, string>;
  const slug = hrefToStatisticsPageSlug(href);
  const fallbackTitle = navLabelByHref(href, locale, href);
  const rawTitle = pages[`${slug}.title`] ?? fallbackTitle;
  const title = localizedPageTitle(href, rawTitle, locale, zone);
  const activeZone = zone ?? DEFAULT_ZONE;
  const params = { zone: zoneLabel(activeZone, locale), zoneCode: formatZoneCode(activeZone, locale) };
  const rawSubtitle = pages[`${slug}.subtitle`];
  const subtitle = rawSubtitle ? interpolate(rawSubtitle, params) : undefined;
  let description = pages[`${slug}.description`];
  if (description) description = interpolate(description, params);

  if (description && zone) {
    const zoneName = zoneLabel(zone, locale);
    const zoneCode = formatZoneCode(zone, locale);
    description = interpolate(description, {
      zone: zoneName,
      zoneCode,
    });
    if (zone !== DEFAULT_ZONE) {
      description = description
        .replace(/\b(DE[-‑/]LU|Deutschland\/Luxemburg|Germany\/Luxembourg)\b/gi, zoneName)
        .replace(/\s{2,}/g, " ")
        .trim();
      description = stripDeLuOnlySourceMentions(description);
      if (slug === "feedIn" || slug === "grid") {
        description = catalogDescriptionTemplate(locale, zone, "ENTSO-E");
      }
    }
  } else if (description && zone === DEFAULT_ZONE) {
    const zoneName = zoneLabel(DEFAULT_ZONE, locale);
    description = interpolate(description, { zone: zoneName, zoneCode: formatZoneCode(DEFAULT_ZONE, locale) });
  }

  return { title, subtitle, description };
}

export type LocalizedStatPage = {
  title: string;
  subtitle?: string;
  description?: string;
};

/** Kurzer Untertitel für Übersicht-Kacheln (wie Hero-KPIs). */
function isChartAxisSubtitle(text: string): boolean {
  return /MW|€\/|Links:|Rechts:|gleiche Achse|Einheiten wie/i.test(text);
}

export function localizedStatTile(
  href: string,
  locale: SupportedLocale,
  zone?: string,
): { title: string; subtitle?: string } {
  const page = localizedStatPage(href, locale, zone);
  let subtitle = page.subtitle;
  if (subtitle && isChartAxisSubtitle(subtitle)) subtitle = undefined;
  return { title: page.title, subtitle };
}

function lookupMessage(locale: SupportedLocale, key: string): string | undefined {
  return lookupFlatMessage(getMessagesForLocale(locale), key);
}

/** Serienlabel für Multi-Serien-Vorschau-Kacheln (z. B. „Day-Ahead-Prognose“). */
export function localizedStatSeriesLabel(labelKey: string, locale: SupportedLocale, zone = DEFAULT_ZONE as string): string {
  if (labelKey.startsWith("neighbor:")) {
    return entsoeZoneLabel(labelKey.slice(9), locale);
  }
  if (labelKey.startsWith("flow:export:")) {
    return flowExportLabel(labelKey.slice(12), locale);
  }
  if (labelKey.startsWith("flow:import:")) {
    return flowImportLabel(labelKey.slice(12), locale);
  }
  if (labelKey.startsWith("psr:")) {
    return getPsrLabel(labelKey.slice(4), locale);
  }
  if (labelKey.startsWith("statisticsPages.")) {
    const sub = labelKey.slice("statisticsPages.".length);
    const messages = getMessagesForLocale(locale);
    const pages = messages.statisticsPages as Record<string, string>;
    return interpolate(pages[sub] ?? labelKey, { zone: zoneLabel(zone, locale), zoneCode: formatZoneCode(zone, locale) });
  }
  return lookupMessage(locale, labelKey) ?? labelKey;
}

export { localizedSectionFromMessages } from "@/lib/i18n/statistics-sections";

export function localizedHeroMetric(
  heroKey: "dayAhead" | "solar" | "load" | "frequency",
  locale: SupportedLocale,
): { title: string; subtitle: string } {
  const messages = getMessagesForLocale(locale);
  const stats = messages.statistics as Record<string, string>;
  return {
    title: stats[`hero.${heroKey}.title`] ?? heroKey,
    subtitle: stats[`hero.${heroKey}.subtitle`] ?? "",
  };
}

export function localizedLiveKpiLabel(
  key: "eeAnteil" | "istLast",
  locale: SupportedLocale,
): string {
  const messages = getMessagesForLocale(locale);
  const stats = messages.statistics as Record<string, string>;
  return stats[`liveKpi.${key}`] ?? key;
}

export function applyZoneToDescription(
  description: string,
  locale: SupportedLocale,
  zone: string,
  source?: string,
): string {
  const zoneName = zoneLabel(zone, locale);
  let text = interpolate(description, {
    zone: zoneName,
    zoneCode: formatZoneCode(zone, locale),
  });
  if (zone !== DEFAULT_ZONE) {
    text = text
      .replace(/\b(DE[-‑/]LU|Deutschland\/Luxemburg|Germany\/Luxembourg)\b/gi, zoneName)
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  if (source) {
    return catalogDescriptionTemplate(locale, zone, source, text);
  }
  return text;
}
