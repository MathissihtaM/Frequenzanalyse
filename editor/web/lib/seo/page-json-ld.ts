import type { SupportedLocale } from "@/lib/i18n/locales";
import { localizedPageSeo } from "@/lib/seo/localized-metadata";
import { buildPageStructuredData, serializeJsonLd, type PageStructuredData } from "@/lib/seo/structured-data";

/** Serialized WebPage/breadcrumb JSON-LD for a route in the given language and zone. */
export function pageJsonLd(page: PageStructuredData, locale: SupportedLocale, zone?: string): string {
  const localized = localizedPageSeo(page.path, locale, zone, page);
  return serializeJsonLd(buildPageStructuredData({ ...page, ...localized, locale }));
}
