import routeShareImages from "./share-images.generated.json";
import type { Metadata } from "next";
import englishSeo from "@/lib/i18n/locales/en/seo.json";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";

import {
  absoluteUrl,
  formatPageTitle,
  SITE_AUTHOR,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_LOCALE,
  SITE_NAME,
  SITE_OG_IMAGE_PATH,
  SITE_TAGLINE,
  SITE_URL,
  TWITTER_HANDLE,
} from "@/lib/seo/site";

export type PageSeoEntry = {
  title: string;
  description: string;
  /** Suchmaschinen-Indexierung (Standard: true). */
  index?: boolean;
  /** Finale Route bei inhaltlich identischen Seiten oder Weiterleitungen. */
  canonicalPath?: string;
  /** Open-Graph-Typ (Standard: website). */
  ogType?: "website" | "article";
  keywords?: string[];
  shareImage?: string;
  /** Abschnitt für Breadcrumbs / JSON-LD (z. B. „Markt“). */
  section?: string;
};

const DEFAULT_OG_IMAGE = {
  url: SITE_OG_IMAGE_PATH,
  width: 1200,
  height: 630,
  alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
};

export { absoluteUrl };

export { formatPageTitle };

/** Root-Metadaten mit title.template für Unterseiten. */
export function buildRootMetadata(): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${SITE_NAME} — ${SITE_TAGLINE}`,
      template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    keywords: [...SITE_KEYWORDS],
    authors: [SITE_AUTHOR],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    applicationName: SITE_NAME,
    category: "energy",
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    alternates: {
      canonical: SITE_URL,
    },
    openGraph: {
      type: "website",
      locale: SITE_LOCALE,
      url: SITE_URL,
      siteName: SITE_NAME,
      title: `${SITE_NAME} — ${SITE_TAGLINE}`,
      description: SITE_DESCRIPTION,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${SITE_NAME} — ${SITE_TAGLINE}`,
      description: SITE_DESCRIPTION,
      images: [SITE_OG_IMAGE_PATH],
      ...(TWITTER_HANDLE ? { site: TWITTER_HANDLE, creator: TWITTER_HANDLE } : {}),
    },
    icons: {
      icon: [{ url: "/branding/powermonitor-mark-light.png", type: "image/png" }],
      apple: "/branding/powermonitor-mark-light.png",
    },
  };
}

/** Link-preview crawlers read static HTML before browser language/zone selection. */
function defaultPageCopy(path: string, entry: PageSeoEntry): Pick<PageSeoEntry, "title" | "description"> {
  const route = path.replace(/\/$/, "") || "/";
  const copy: Record<string, string> = englishSeo;
  const title = copy[`${route}.title`];
  if (title) return { title, description: copy[`${route}.description`] ?? entry.description };
  if (route.startsWith("/statistics/")) {
    const page = localizedStatPage(route, "en");
    if (page.title !== route) return { title: page.title, description: page.description ?? entry.description };
  }
  return entry;
}

/** Metadaten für eine konkrete Route (Pfad mit führendem Slash). */
export function buildPageMetadata(path: string, entry: PageSeoEntry): Metadata {
  const index = entry.index !== false;
  const canonical = absoluteUrl(entry.canonicalPath ?? path);
  const { title: pageTitle, description } = defaultPageCopy(path, entry);
  const keywords = entry.keywords ?? [...SITE_KEYWORDS];
  const ogType = entry.ogType ?? "website";
  const route = path.replace(/\/$/, "");
  const image = entry.shareImage ?? (
    route === "/map" ? "/branding/share-v2/world-map.png" :
    route === "/statistics/consumption/actual-load" ? "/branding/share-v2/actual-load.png" :
    (routeShareImages as Record<string, string>)[route] ?? SITE_OG_IMAGE_PATH
  );
  const ogImage = image === SITE_OG_IMAGE_PATH ? DEFAULT_OG_IMAGE
    : { ...DEFAULT_OG_IMAGE, url: image, alt: formatPageTitle(pageTitle) };

  return {
    // Explizit formatieren: verschachtelte SEO-Layouts können das Root-Template
    // verdrängen. HTML-Titel und Sharing-Titel müssen trotzdem übereinstimmen.
    title: { absolute: formatPageTitle(pageTitle) },
    description,
    keywords,
    alternates: {
      canonical,
    },
    robots: index
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        }
      : { index: false, follow: false },
    openGraph: {
      type: ogType,
      locale: SITE_LOCALE,
      url: canonical,
      siteName: SITE_NAME,
      title: formatPageTitle(pageTitle),
      description,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: formatPageTitle(pageTitle),
      description,
      images: [ogImage],
      ...(TWITTER_HANDLE ? { site: TWITTER_HANDLE } : {}),
    },
  };
}

/** Kurzform: Metadaten aus dem Registry-Eintrag. */
export function pageMetadata(path: string, entry: PageSeoEntry): Metadata {
  return buildPageMetadata(path, entry);
}
