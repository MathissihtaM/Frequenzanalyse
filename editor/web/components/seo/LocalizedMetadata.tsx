"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { useLocale } from "@/lib/i18n/locale-context";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

function updateMeta(attribute: "name" | "property", key: string, value: string): void {
  const existing = document.head.querySelectorAll<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (existing.length) {
    existing.forEach((element) => { element.content = value; });
    return;
  }
  const element = document.createElement("meta");
  element.setAttribute(attribute, key);
  element.content = value;
  document.head.appendChild(element);
}

/** Static export keeps server metadata; the browser follows the persisted UI language. */
export default function LocalizedMetadata() {
  const pathname = usePathname();
  const { locale } = useLocale();
  const { zone } = useZone();
  const applied = useRef(false);

  useEffect(() => {
    // The exported HTML already carries English metadata for the default zone.
    if (!applied.current && locale === DEFAULT_UI_LOCALE && zone === DEFAULT_ZONE) return;
    applied.current = true;
    let current = true;
    // SEO copy for every route and language stays out of the shared bundle.
    void import("@/lib/seo/localized-route-seo").then(async ({ localizedRouteMetadata }) => {
      const metadata = await localizedRouteMetadata(pathname, locale, zone);
      if (current) applyMetadata(metadata, locale);
    }).catch(() => {
      // Keep the exported metadata if the chunk is unavailable.
    });
    return () => { current = false; };
  }, [pathname, locale, zone]);

  return null;
}

function applyMetadata(
  metadata: { title: string; description: string; openGraphLocale: string; imageAlt: string },
  locale: string,
): void {
  document.title = metadata.title;
  const manifest = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]') ?? document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = `/manifests/${locale}.webmanifest`;
  if (!manifest.isConnected) document.head.appendChild(manifest);
  updateMeta("name", "description", metadata.description);
  updateMeta("property", "og:title", metadata.title);
  updateMeta("property", "og:description", metadata.description);
  updateMeta("property", "og:locale", metadata.openGraphLocale);
  updateMeta("property", "og:image:alt", metadata.imageAlt);
  updateMeta("name", "twitter:title", metadata.title);
  updateMeta("name", "twitter:description", metadata.description);
  updateMeta("name", "twitter:image:alt", metadata.imageAlt);
}
