import "@/lib/i18n/ns/seo";
import { DEFAULT_LOCALE, type SupportedLocale, toBcp47 } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";
import { formatPageTitle, type PageSeoEntry } from "@/lib/seo/metadata";
import { PAGE_SEO } from "@/lib/seo/page-registry.generated";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { getContentShell } from "@/lib/content-shell/get-content-shell";

import { localizedSiteCopy } from "@/lib/seo/site-copy";

export { localizedSiteCopy };

/** Resolve the same route in the selected UI language; URLs stay language-neutral. */
export function localizedPageSeo(
  path: string,
  locale: SupportedLocale,
  zone = DEFAULT_ZONE as string,
  fallback?: PageSeoEntry,
): PageSeoEntry {
  const route = path.replace(/\/$/, "") || "/";
  const site = localizedSiteCopy(locale);
  const base = PAGE_SEO[route] ?? fallback ?? { title: site.title, description: site.description };
  const messages = getMessagesForLocale(locale);
  const title = lookupMessage(messages, `seo.${route}.title`);
  const description = lookupMessage(messages, `seo.${route}.description`);
  if (title) return {
    ...base,
    title,
    description: route === "/dashboard" && zone !== DEFAULT_ZONE
      ? getContentShell(locale, zone).dashboard.lead
      : description ?? site.description,
  };
  if (route.startsWith("/statistics/")) {
    const page = localizedStatPage(route, locale, zone);
    return {
      ...base,
      title: page.title === route ? (locale === DEFAULT_LOCALE ? base.title : site.title) : page.title,
      description: page.description ?? (locale === DEFAULT_LOCALE ? base.description : site.description),
    };
  }
  return locale === DEFAULT_LOCALE ? base : { ...base, title: site.title, description: site.description };
}

export function localizedBrowserMetadata(path: string, locale: SupportedLocale, zone?: string) {
  const entry = localizedPageSeo(path, locale, zone);
  return {
    title: formatPageTitle(entry.title),
    description: entry.description,
    openGraphLocale: toBcp47(locale).replace(/-/g, "_"),
    imageAlt: !["", "/dashboard", "/ref"].includes(path.replace(/\/$/, ""))
      ? formatPageTitle(entry.title)
      : localizedSiteCopy(locale).title,
  };
}
