import { absoluteUrl, SITE_URL } from "@/lib/seo/site";
import { DEFAULT_LOCALE, toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import { navLabelByHref } from "@/lib/i18n/nav-labels.generated";

const BREADCRUMB_MESSAGE_KEYS: Record<string, string> = {
  "/dashboard": "common.start",
  "/statistics": "common.statistics",
  "/statistics/market": "common.market",
  "/statistics/generation": "common.generation",
  "/statistics/consumption": "common.consumption",
  "/statistics/international": "common.international",
  "/statistics/international/transmission-outages": "statisticsPages.internationalTransmissionOutages.title",
  "/statistics/grid": "common.grid",
  "/maps/templates": "maps.templatesTitle",
};

export type PageStructuredData = {
  path: string;
  title: string;
  description: string;
  section?: string;
  locale?: SupportedLocale;
};

/** Escape script delimiters while preserving the decoded JSON content. */
export function serializeJsonLd(data: Record<string, unknown> | Record<string, unknown>[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildPageStructuredData({ path, title, description, locale = DEFAULT_LOCALE }: PageStructuredData) {
  const url = absoluteUrl(path);
  const messages = getMessagesForLocale(locale);
  const breadcrumbLabel = (route: string) => {
    const key = BREADCRUMB_MESSAGE_KEYS[route];
    return (key ? lookupMessage(messages, key) : undefined) ?? navLabelByHref(route, locale, title);
  };
  const breadcrumbs = new Map<string, string>([["/dashboard", breadcrumbLabel("/dashboard")]]);

  // /maps itself redirects, so use the final gallery as the maps parent.
  if (path.startsWith("/maps/")) breadcrumbs.set("/maps/templates", breadcrumbLabel("/maps/templates"));
  const segments = path.split("/").filter(Boolean);
  for (let i = 1; i < segments.length; i++) {
    const parent = `/${segments.slice(0, i).join("/")}`;
    if (BREADCRUMB_MESSAGE_KEYS[parent]) breadcrumbs.set(parent, breadcrumbLabel(parent));
  }
  breadcrumbs.set(path, BREADCRUMB_MESSAGE_KEYS[path] ? breadcrumbLabel(path) : title);
  const showBreadcrumb = breadcrumbs.size > 1;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage" as const,
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        inLanguage: toBcp47(locale),
        ...(showBreadcrumb ? { breadcrumb: { "@id": `${url}#breadcrumb` } } : {}),
      },
      ...(showBreadcrumb
        ? [{
            "@type": "BreadcrumbList" as const,
            "@id": `${url}#breadcrumb`,
            itemListElement: Array.from(breadcrumbs, ([route, name], index) => ({
              "@type": "ListItem",
              position: index + 1,
              name,
              item: absoluteUrl(route),
            })),
          }]
        : []),
    ],
  };
}
