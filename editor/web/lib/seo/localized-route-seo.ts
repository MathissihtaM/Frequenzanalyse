import "@/lib/i18n/ns/seo";
import { DEFAULT_LOCALE, toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { computeWithMessages, getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import { localizedSiteCopy } from "@/lib/seo/site-copy";
import { formatPageTitle } from "@/lib/seo/site";
import { buildPageStructuredData, serializeJsonLd, type PageStructuredData } from "@/lib/seo/structured-data";
import { DEFAULT_ZONE } from "@/lib/zone-labels";

type SeoCopy = { title: string; description: string };

const normalizeRoute = (path: string) => path.replace(/\/$/, "") || "/";

/**
 * Browser twin of localizedPageSeo (title/description): routes with their own SEO
 * copy need only the seo namespace; statistics pages, country dashboards and the
 * German registry fallback load the complete helper on demand.
 */
export async function localizedRouteSeo(
  path: string,
  locale: SupportedLocale,
  zone: string = DEFAULT_ZONE,
  fallback?: PageStructuredData,
): Promise<SeoCopy> {
  const route = normalizeRoute(path);
  const hasTitle = await computeWithMessages(locale, () => Boolean(lookupMessage(getMessagesForLocale(locale), `seo.${route}.title`)));
  const light = hasTitle
    ? !(route === "/dashboard" && zone !== DEFAULT_ZONE)
    : !route.startsWith("/statistics/") && locale !== DEFAULT_LOCALE;
  if (!light) {
    const { localizedPageSeo } = await import("@/lib/seo/localized-metadata");
    // Loads exactly the namespaces the complete helper reads for this route.
    const entry = await computeWithMessages(locale, () => localizedPageSeo(path, locale, zone, fallback));
    return { title: entry.title, description: entry.description };
  }
  return computeWithMessages(locale, () => {
    const messages = getMessagesForLocale(locale);
    const site = localizedSiteCopy(locale);
    const title = lookupMessage(messages, `seo.${route}.title`);
    if (title) return { title, description: lookupMessage(messages, `seo.${route}.description`) ?? site.description };
    return { title: site.title, description: site.description };
  });
}

/** Same result as localizedBrowserMetadata, without loading every route's copy. */
export async function localizedRouteMetadata(path: string, locale: SupportedLocale, zone?: string) {
  const entry = await localizedRouteSeo(path, locale, zone);
  return computeWithMessages(locale, () => ({
    title: formatPageTitle(entry.title),
    description: entry.description,
    openGraphLocale: toBcp47(locale).replace(/-/g, "_"),
    imageAlt: normalizeRoute(path) === "/map" ? formatPageTitle(entry.title) : localizedSiteCopy(locale).title,
  }));
}

/** Same result as pageJsonLd (lib/seo/page-json-ld.ts). */
export async function localizedRouteJsonLd(page: PageStructuredData, locale: SupportedLocale, zone?: string): Promise<string> {
  const localized = await localizedRouteSeo(page.path, locale, zone, page);
  return computeWithMessages(locale, () => serializeJsonLd(buildPageStructuredData({ ...page, ...localized, locale })));
}
