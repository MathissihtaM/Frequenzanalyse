"use client";

import { useLocale } from "@/lib/i18n/locale-context";
import { SUPPORTED_LOCALES, toBcp47 } from "@/lib/i18n/locales";
import { serializeJsonLd } from "@/lib/seo/structured-data";
import { localizedSiteCopy } from "@/lib/seo/site-copy";
import {
  absoluteUrl,
  SITE_ALTERNATE_NAME,
  SITE_NAME,
  SITE_SAME_AS,
  SITE_URL,
} from "@/lib/seo/site";

/** Globale Schema.org-Einträge für die Root-Layout. */
export function RootJsonLd() {
  const { locale } = useLocale();
  const site = localizedSiteCopy(locale);
  const languages = SUPPORTED_LOCALES.map(toBcp47);
  const graph = [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: site.description,
      inLanguage: languages,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: SITE_ALTERNATE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/branding/powermonitor-mark-light.png"),
      },
      sameAs: [...SITE_SAME_AS],
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#application`,
      name: SITE_NAME,
      url: SITE_URL,
      description: site.description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
      },
      inLanguage: languages,
      isAccessibleForFree: true,
    },
  ];

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd({ "@context": "https://schema.org", "@graph": graph }) }}
    />
  );
}
