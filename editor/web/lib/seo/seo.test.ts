import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { PAGE_SEO } from "@/lib/seo/page-registry.generated";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo/site";
import { buildPageStructuredData, serializeJsonLd } from "@/lib/seo/structured-data";
import { extractPageMetadata } from "../../scripts/seo-source.mjs";

test("development pages retain noindex in the registry and stay out of the sitemap", () => {
  const urls = new Set(sitemap().map((entry) => entry.url));
  for (const route of ["/briefings", "/coverage", "/forecast", "/forecast/intraday", "/morgen", "/scorecard", "/scorecard/monate"]) {
    const source = readFileSync(new URL(`../../app${route}/page.tsx`, import.meta.url), "utf8");
    const entry = extractPageMetadata(source, route);
    assert.equal(entry.index, false, route);
    assert.equal(PAGE_SEO[route].index, false, route);
    assert.equal(PAGE_SEO[route].title, entry.title, route);
    assert.equal(urls.has(`${SITE_URL}${route}`), false, route);
  }
});

test("sitemap contains unique final indexable URLs and no artificial lastmod", () => {
  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);
  assert.equal(new Set(urls).size, urls.length);
  for (const route of ["/", "/maps", "/forecasts", "/statistics/international/map/editor", "/account", "/maps/view"]) {
    assert.equal(urls.includes(`${SITE_URL}${route}`), false, route);
  }
  for (const route of ["/dashboard", "/map", "/statistics", "/pmforecast", "/statistics/generation/solar"]) {
    assert.ok(urls.includes(`${SITE_URL}${route}`), route);
  }
  for (const entry of entries) {
    const route = new URL(entry.url).pathname;
    assert.notEqual(PAGE_SEO[route]?.index, false, route);
    assert.equal(entry.lastModified, undefined, route);
  }
});

test("noindex HTML pages and chart data remain crawlable", () => {
  const rules = robots().rules;
  assert.ok(Array.isArray(rules));
  for (const rule of rules) {
    assert.deepEqual(rule.disallow, ["/api/statistics/record-visit"]);
  }
});

test("duplicate forecast routes agree on canonical and sharing metadata", () => {
  for (const route of ["/pmforecast", "/forecasts"]) {
    const meta = buildPageMetadata(route, PAGE_SEO[route]);
    assert.equal(meta.alternates?.canonical, `${SITE_URL}/pmforecast`);
    assert.equal(meta.openGraph?.url, `${SITE_URL}/pmforecast`);
    assert.equal(meta.description, buildPageMetadata("/pmforecast", PAGE_SEO["/pmforecast"]).description);
    assert.match(String(meta.description), /German control areas/);
  }
  assert.equal(buildPageMetadata("/", PAGE_SEO["/"]).alternates?.canonical, `${SITE_URL}/dashboard`);
  assert.equal(PAGE_SEO["/"].description, SITE_DESCRIPTION);
});

test("brand-led title does not apply the brand template twice", () => {
  const metadata = buildPageMetadata("/dashboard", PAGE_SEO["/dashboard"]);
  assert.deepEqual(metadata.title, { absolute: PAGE_SEO["/dashboard"].title });
  assert.equal(String(metadata.openGraph?.title).split(SITE_NAME).length - 1, 1);
});

test("deeply nested statistics keep the brand without relying on a parent title template", () => {
  const metadata = buildPageMetadata("/statistics/generation/solar", PAGE_SEO["/statistics/generation/solar"]);
  assert.deepEqual(metadata.title, { absolute: metadata.openGraph?.title });
  assert.equal(String(metadata.openGraph?.title).split(SITE_NAME).length - 1, 1);
});

function breadcrumbs(path: string, title = "Solarstrom-Erzeugung") {
  const graph = buildPageStructuredData({ path, title, description: "Test", section: "Erzeugung" });
  return graph["@graph"].find((node) => node["@type"] === "BreadcrumbList")!.itemListElement!;
}

test("statistic breadcrumbs link to the real section and name the detail page", () => {
  const items = breadcrumbs("/statistics/generation/solar");
  assert.deepEqual(items.map((item) => [item.name, item.item]), [
    ["Start", `${SITE_URL}/dashboard`],
    ["Statistiken", `${SITE_URL}/statistics`],
    ["Erzeugung", `${SITE_URL}/statistics/generation`],
    ["Solarstrom-Erzeugung", `${SITE_URL}/statistics/generation/solar`],
  ]);
});

test("overview breadcrumbs have no duplicated current page or redirect parent", () => {
  for (const path of ["/statistics", "/statistics/generation", "/maps/templates", "/maps/templates/wind-power"]) {
    const items = breadcrumbs(path);
    assert.equal(new Set(items.map((item) => item.item)).size, items.length, path);
    assert.deepEqual(items.map((item) => item.position), items.map((_, index) => index + 1));
    assert.equal(items.at(-1)?.item, `${SITE_URL}${path}`);
    assert.ok(items.every((item) => item.item !== `${SITE_URL}/maps`));
  }
});

test("dashboard has no redundant single-item breadcrumb", () => {
  const graph = buildPageStructuredData({ path: "/dashboard", title: "Dashboard", description: "Energiedaten" });
  assert.deepEqual(graph["@graph"].map((entry) => entry["@type"]), ["WebPage"]);
  assert.ok(!("breadcrumb" in graph["@graph"][0]));
});

test("page markup does not invent datasets or a shared source-data license", () => {
  const graph = buildPageStructuredData({ path: "/account", title: "Account", description: "Profil" });
  assert.deepEqual(graph["@graph"].map((entry) => entry["@type"]), ["WebPage", "BreadcrumbList"]);
});

test("JSON-LD cannot close its script element and round-trips text", () => {
  const data = { description: '</script><script>alert("x")</script>', name: "Wind < Solar & Strom" };
  const serialized = serializeJsonLd(data);
  assert.ok(!serialized.includes("<"));
  assert.deepEqual(JSON.parse(serialized), data);
});
