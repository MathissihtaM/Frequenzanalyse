import assert from "node:assert/strict";
import { test } from "node:test";

import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { localizedBrowserMetadata } from "@/lib/seo/localized-metadata";
import { localizedRouteJsonLd, localizedRouteMetadata } from "@/lib/seo/localized-route-seo";
import { pageJsonLd } from "@/lib/seo/page-json-ld";
import { PAGE_SEO } from "@/lib/seo/page-registry.generated";
import { DEFAULT_ZONE } from "@/lib/zone-labels";

test("browser SEO twin matches the complete helper for every route, language and zone", async () => {
  const routes = Object.keys(PAGE_SEO);
  assert.ok(routes.length > 100);
  for (const route of routes) {
    const entry = PAGE_SEO[route]!;
    const page = { path: route, title: entry.title, description: entry.description, section: entry.section };
    for (const locale of SUPPORTED_LOCALES) {
      for (const zone of [DEFAULT_ZONE, "AT", "BE"]) {
        assert.deepEqual(await localizedRouteMetadata(route, locale, zone), localizedBrowserMetadata(route, locale, zone), `${route} ${locale} ${zone}`);
        assert.equal(await localizedRouteJsonLd(page, locale, zone), pageJsonLd(page, locale, zone), `${route} ${locale} ${zone} JSON-LD`);
      }
    }
  }
});
