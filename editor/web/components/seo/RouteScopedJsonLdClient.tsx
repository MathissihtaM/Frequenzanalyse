"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { useLocale } from "@/lib/i18n/locale-context";
import type { PageStructuredData } from "@/lib/seo/structured-data";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { useZoneOptional } from "@/lib/zone/zone-context";

type Props = {
  page: PageStructuredData;
  /** English/default-zone JSON-LD from the build; hydrates unchanged. */
  initialJson: string;
};

export default function RouteScopedJsonLdClient({ page, initialJson }: Props) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const zone = useZoneOptional()?.zone ?? DEFAULT_ZONE;
  const [json, setJson] = useState(initialJson);
  const localized = useRef(false);
  const { path, title, description, section } = page;

  useEffect(() => {
    if (!localized.current && locale === DEFAULT_UI_LOCALE && zone === DEFAULT_ZONE) return;
    localized.current = true;
    let current = true;
    void import("@/lib/seo/localized-route-seo").then(async ({ localizedRouteJsonLd }) => {
      const localizedJson = await localizedRouteJsonLd({ path, title, description, section }, locale, zone);
      if (current) setJson(localizedJson);
    }).catch(() => {
      // Keep the exported English structured data if the chunk is unavailable.
    });
    return () => { current = false; };
  }, [path, title, description, section, locale, zone]);

  if (pathname !== path) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
