"use client";

import { useLocale } from "@/lib/i18n/locale-context";
import { localizedPageSeo } from "@/lib/seo/localized-metadata";
import { useZoneOptional } from "@/lib/zone/zone-context";
import { buildPageStructuredData, serializeJsonLd, type PageStructuredData } from "@/lib/seo/structured-data";

type JsonLdProps = {
  data: Record<string, unknown> | Record<string, unknown>[];
};

/** Safely serialized structured data; the selected language follows the UI. */
export default function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

/** Seiten und Navigation beschreiben; Dataset nur mit belegten Datensatz-Metadaten auszeichnen. */
export function PageJsonLd(props: PageStructuredData) {
  const { locale } = useLocale();
  const zone = useZoneOptional()?.zone;
  const localized = localizedPageSeo(props.path, locale, zone, props);
  return <JsonLd data={buildPageStructuredData({ ...props, ...localized, locale })} />;
}
