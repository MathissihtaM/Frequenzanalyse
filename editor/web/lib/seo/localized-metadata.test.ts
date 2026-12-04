import assert from "node:assert/strict";
import { test } from "node:test";
import routeShareImages from "./share-images.generated.json";
import { readFileSync } from "node:fs";
import { THEMATIC_MAP_PRESETS_EXTENDED } from "@/lib/thematic-maps/presets";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import { navLabelByHref, translateNavLabel } from "@/lib/i18n/nav-labels.generated";
import { localizedSectionHint, localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { buildPageMetadata, buildRootMetadata } from "@/lib/seo/metadata";
import { localizedBrowserMetadata, localizedPageSeo } from "@/lib/seo/localized-metadata";
import { PAGE_SEO } from "@/lib/seo/page-registry.generated";
import { buildPageStructuredData } from "@/lib/seo/structured-data";
import { SYNC_ZONE_CODES, zoneLabel } from "@/lib/zone-labels";
import { getContentShell } from "@/lib/content-shell/get-content-shell";
import { SITE_OG_IMAGE_PATH } from "@/lib/seo/site";

test("world map titles and sharing copy stay global in every UI language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const metadata = localizedBrowserMetadata("/map", locale);
    assert.doesNotMatch(metadata.title, /Germany|Deutschland|Allemagne|Alemania|Germania|Niemiec|Duitsland|Alemanha|Γερμαν/i, locale);
    assert.doesNotMatch(getContentShell(locale).map.h1, /Germany|Deutschland|Allemagne|Alemania|Germania|Niemiec|Duitsland|Alemanha|Γερμαν/i, locale);
    assert.equal(metadata.imageAlt, metadata.title, locale);
  }
  assert.equal(localizedBrowserMetadata("/map", "en").title, "World Electricity Map | PowerMonitor");
  const server = buildPageMetadata("/map", PAGE_SEO["/map"]);
  assert.deepEqual(server.title, { absolute: "World Electricity Map | PowerMonitor" });
  assert.equal(server.openGraph?.title, "World Electricity Map | PowerMonitor");
  assert.equal(server.twitter?.title, server.openGraph?.title);
  assert.equal(server.other?.["geo.region"], undefined);
  assert.equal(server.other?.["geo.placename"], undefined);
});

test("generic sharing stays international before JavaScript and after language selection", () => {
  const germany = /Germany|German(?:y|ia)|Deutschland|Allemagne|Alemania|Niemiec|Duitsland|Alemanha|Γερμαν/i;
  const root = buildRootMetadata();
  assert.equal(root.openGraph?.locale, "en_GB");
  assert.equal(root.other?.["geo.region"], undefined);
  assert.equal(root.other?.["geo.placename"], undefined);
  assert.equal(SITE_OG_IMAGE_PATH, "/branding/share-v2/default.png");
  for (const route of ["/", "/dashboard", "/ref", "/analytics", "/statistics"]) {
    const server = buildPageMetadata(route, PAGE_SEO[route]);
    assert.doesNotMatch(`${server.openGraph?.title} ${server.description}`, germany, route);
    assert.equal(server.openGraph?.locale, "en_GB", route);
    assert.equal(server.twitter?.title, server.openGraph?.title, route);
    for (const locale of SUPPORTED_LOCALES) {
      const browser = localizedBrowserMetadata(route, locale);
      assert.doesNotMatch(`${browser.title} ${browser.description}`, germany, `${route}: ${locale}`);
    }
  }
  assert.equal(buildPageMetadata("/dashboard", PAGE_SEO["/dashboard"]).openGraph?.title,
    "PowerMonitor — Electricity markets & world grid map");
});

test("country-specific pages retain their actual scope in English sharing metadata", () => {
  const redispatch = buildPageMetadata("/maps/redispatch", PAGE_SEO["/maps/redispatch"]);
  assert.match(String(redispatch.openGraph?.title), /Germany redispatch map/);
  assert.match(String(redispatch.description), /Germany/);
  const solar = buildPageMetadata("/statistics/generation/solar", PAGE_SEO["/statistics/generation/solar"]);
  assert.match(String(solar.openGraph?.title), /Solar/);
  assert.doesNotMatch(String(solar.openGraph?.title), /Solarstrom/);
});

test("browser title and sharing descriptions follow both route and language", () => {
  const home = localizedBrowserMetadata("/dashboard", "en");
  assert.match(home.title, /Electricity markets & world grid map/);
  assert.equal(home.title.split("PowerMonitor").length - 1, 1);
  assert.match(home.description, /electricity prices.*across Europe.*worldwide/);
  assert.equal(home.openGraphLocale, "en_GB");
  const map = localizedBrowserMetadata("/maps/templates/wind-hub-height", "en");
  assert.match(map.title, /hub height/);
  assert.notEqual(map.title, home.title);
  assert.match(map.description, /Wind turbines/);
  assert.equal(localizedBrowserMetadata("/map/", "en").title, localizedBrowserMetadata("/map", "en").title);
});

test("statistics browser title and description follow the selected bidding zone", () => {
  const solar = localizedBrowserMetadata("/statistics/generation/solar", "en", "FR");
  assert.match(solar.title, /Solar/);
  assert.match(solar.title, /\(FR\)/);
  assert.ok(!solar.description.includes("{zone"));
  assert.ok(!solar.description.includes("Deutschland"));
  const dashboard = localizedBrowserMetadata("/dashboard", "fr", "BE");
  assert.ok(dashboard.description.includes(zoneLabel("BE", "fr")));
});

test("all UI languages have complete route metadata and bidding-zone names", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessagesForLocale(locale);
    assert.ok(lookupMessage(messages, "seo.tagline"), locale);
    for (const path of Object.keys(PAGE_SEO)) {
      const page = localizedPageSeo(path, locale);
      assert.ok(page.title && page.title !== path, `${locale}: ${path}`);
      assert.ok(page.description, `${locale}: ${path}`);
      assert.ok(!/\{(?:zone|zoneCode)\}/.test(page.description), `${locale}: ${path}`);
      if (!path.startsWith("/statistics/") || lookupMessage(messages, `seo.${path}.title`)) {
        assert.ok(lookupMessage(messages, `seo.${path}.title`), `${locale}: ${path}`);
      }
    }
    for (const zone of SYNC_ZONE_CODES) {
      assert.ok(lookupMessage(messages, `zones.${zone}`), `${locale}: ${zone}`);
      assert.notEqual(zoneLabel(zone, locale), zone, `${locale}: ${zone}`);
    }
  }
});

test("navigation reads each language dictionary for pages, groups and hints", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessagesForLocale(locale);
    assert.equal(navLabelByHref("/statistics/generation/solar", locale, "Solar"), lookupMessage(messages, "statisticsPages.generationSolar.title"));
    assert.equal(translateNavLabel("Karten", locale), lookupMessage(messages, "common.maps"));
    assert.equal(translateNavLabel("Speicher & Wasser", locale), lookupMessage(messages, "navSidebar.genStorage"));
    assert.equal(localizedSectionLabel("markt", "Markt", locale), lookupMessage(messages, "statistics.sections.markt.label"));
    assert.equal(localizedSectionHint("markt", locale), lookupMessage(messages, "statistics.sections.markt.hint"));
  }
});

test("localized structured data uses the page language and localized breadcrumb parents", () => {
  const page = localizedPageSeo("/statistics/generation/solar", "en");
  const graph = buildPageStructuredData({ path: "/statistics/generation/solar", ...page, locale: "en" });
  assert.equal(graph["@graph"].find((entry) => entry["@type"] === "WebPage")?.inLanguage, "en-GB");
  const breadcrumb = graph["@graph"].find((entry) => entry["@type"] === "BreadcrumbList");
  assert.deepEqual(breadcrumb?.itemListElement?.slice(0, 3).map((entry) => entry.name), ["Home", "Statistics", "Generation"]);
});

test("a language preference on a shared URL does not advertise invented hreflang routes", () => {
  assert.equal(buildRootMetadata().alternates?.languages, undefined);
  assert.equal(buildPageMetadata("/map", PAGE_SEO["/map"]).alternates?.languages, undefined);
  assert.ok(buildPageMetadata("/map", PAGE_SEO["/map"]).alternates?.canonical);
});

test("sharing cards exist at social-card dimensions for both Open Graph and Twitter", () => {
  const cases = [
    { path: "/dashboard", image: SITE_OG_IMAGE_PATH },
    ...Object.entries(routeShareImages).map(([path, image]) => ({ path, image })),
    { path: "/map", image: "/branding/share-v2/world-map.png" },
    { path: "/statistics/consumption/actual-load", image: "/branding/share-v2/actual-load.png" },
    ...THEMATIC_MAP_PRESETS_EXTENDED.map(preset => ({
      path: `/maps/templates/${preset.slug}`, image: `/branding/share-v2/${preset.slug}.png`,
      shareImage: `/branding/share-v2/${preset.slug}.png`,
    })),
  ];
  for (const card of cases) {
    const metadata = buildPageMetadata(card.path, {
      title: "PowerMonitor", description: "", ...("shareImage" in card ? { shareImage: String(card.shareImage) } : {}),
    });
    const png = readFileSync(new URL("../../public" + card.image, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const images = metadata.openGraph?.images;
    const first = Array.isArray(images) ? images[0] : undefined;
    assert.ok(first && typeof first === "object" && "url" in first && first.url === card.image, card.path);
    assert.deepEqual(metadata.twitter?.images, images, card.path);
  }
});
