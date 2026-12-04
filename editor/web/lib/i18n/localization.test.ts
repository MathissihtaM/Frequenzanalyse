import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { DEFAULT_LOCALE, isSupportedLocale, SUPPORTED_LOCALES, toBcp47 } from "./locales";
import { getMessagesForLocale } from "./messages.generated";
import { interpolateMessage, lookupMessage, translate } from "./translate";
import { localizedStatSeriesLabel } from "./statistics-i18n";
import { CATALOG_ENTRY_INFO, getCatalogEntryInfo, sourceDescriptionKey } from "../data-source-info";
import { zoneLabel } from "../zone-labels";
import { localizedStatPage } from "./statistics-i18n";

const technicalTokens = /\b(?:PowerMonitor|ENTSO-E|MaStR|SMARD|Netztransparenz|OpenStreetMap|Fraunhofer ISE|Firebase|50Hertz|Amprion|TenneT|TransnetBW|PyPSA)\b|\b[\w.-]+\.(?:json|geojson|csv|pmtiles|webmanifest)\b|\b(?:gen|load|mkt|grid|intl)\.[\w.]+\b/g;

test("all ten locales contain real translations and preserve interpolation variables", () => {
  assert.equal(SUPPORTED_LOCALES.length, 10);
  const baseline = getMessagesForLocale(DEFAULT_LOCALE);
  const english = getMessagesForLocale("en");
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessagesForLocale(locale);
    for (const [namespace, source] of Object.entries(baseline)) {
      assert.ok(messages[namespace], `${locale}: ${namespace}`);
      assert.deepEqual(Object.keys(messages[namespace]).sort(), Object.keys(source).sort());
      for (const [key, value] of Object.entries(source)) {
        const actual = messages[namespace][key];
        assert.equal(typeof actual, "string");
        assert.deepEqual([...actual.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), `${locale}: ${namespace}.${key}`);
        assert.ok(!/ZXQ|QXZ|\[900\d{3}\]|⟦\d+⟧/.test(actual), `${locale}: leaked translation sentinel ${namespace}.${key}`);
        for (const token of locale === "de" ? [] : english[namespace][key].match(technicalTokens) ?? []) {
          assert.ok(actual.includes(token), `${locale}: changed technical identifier ${token} in ${namespace}.${key}`);
        }
      }
    }
    if (locale !== "de" && locale !== "en") {
      assert.notEqual(translate("common.loading", locale), translate("common.loading", "en"));
      assert.notEqual(translate("common.loading", locale), translate("common.loading", "de"));
    }
  }
});

test("statistics subtitles and overview copy use the selected country in every language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const country = zoneLabel("BE", locale);
    const overview = localizedStatPage("/statistics", locale, "BE");
    assert.ok(overview.description?.includes(country), locale);
    const forecast = localizedStatPage("/statistics/generation/solar-forecast-vs-actual", locale, "BE");
    assert.equal(forecast.subtitle, `MW · ${country}`);
  }
});

test("locale validation rejects inherited object properties and malformed tags", () => {
  for (const input of ["toString", "__proto__", "constructor", "fr-FR", "", undefined, null]) assert.equal(isSupportedLocale(input), false);
  for (const locale of SUPPORTED_LOCALES) assert.equal(isSupportedLocale(locale), true);
});

test("flat dotted statistic keys resolve and dynamic zone labels interpolate", () => {
  for (const locale of SUPPORTED_LOCALES) {
    assert.equal(localizedStatSeriesLabel("statistics.hero.solar.title", locale), lookupMessage(getMessagesForLocale(locale), "statistics.hero.solar.title"));
    const label = localizedStatSeriesLabel("statisticsPages.marketNetPosition.series.nettoPositionDeLuDa", locale, "BE");
    assert.ok(label.includes(zoneLabel("BE", locale)), locale);
    assert.ok(!label.includes("{zone}"), locale);
  }
  assert.equal(interpolateMessage("{count} / {total}", { count: 4, total: 8 }), "4 / 8");
});

test("Analytics source descriptions are translated without losing technical details", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = getMessagesForLocale(locale);
    for (const [blob, original] of Object.entries(CATALOG_ENTRY_INFO)) {
      assert.ok(messages.sourceDescriptions[sourceDescriptionKey(original.description)], `${locale}: ${blob}`);
      const localized = getCatalogEntryInfo(blob, locale, "DE_LU")!;
      assert.ok(localized.description);
      assert.ok(!/\{(?:zone|zoneCode)\}/.test(localized.description), `${locale}: ${blob}`);
    }
  }
});

test("each installable app manifest declares the selected UI language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), `../../public/manifests/${locale}.webmanifest`), "utf8"));
    assert.equal(manifest.lang, toBcp47(locale));
    assert.equal(manifest.description, translate("seo.description", locale));
    assert.equal(manifest.start_url, "/dashboard");
  }
});
