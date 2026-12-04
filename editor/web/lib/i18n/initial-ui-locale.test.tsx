import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import CountrySelector from "../../components/CountrySelector";
import { DEFAULT_UI_LOCALE } from "../design-tokens";
import { ZoneProvider } from "../zone/zone-context";
import { formatNumber } from "./format";
import { getClientLocale, setClientLocale } from "./get-client-locale";
import { LocaleProvider, useLocale } from "./locale-context";
import { DEFAULT_LOCALE, toHtmlLang } from "./locales";

function LoadingCopy() {
  const { locale, t } = useLocale();
  return <p lang={locale}>{t("common.loading")} {t("dashboard.kpiPrice")}</p>;
}

test("public HTML and provider prerender use English while the translation source remains German", () => {
  assert.equal(toHtmlLang(DEFAULT_UI_LOCALE), "en");
  assert.equal(DEFAULT_LOCALE, "de");
  for (const element of [<LoadingCopy key="fallback" />, <LocaleProvider key="provider"><LoadingCopy /></LocaleProvider>]) {
    const html = renderToStaticMarkup(element);
    assert.match(html, /lang="en"/);
    assert.match(html, /Loading/);
    assert.match(html, /Electricity price/);
    assert.doesNotMatch(html, /Laden|Strompreis/);
  }
});

test("initial number formatting uses English and still follows later language selections", () => {
  assert.equal(getClientLocale(), "en");
  assert.equal(formatNumber(1234.5), "1,234.5");
  try {
    setClientLocale("de");
    assert.equal(formatNumber(1234.5), "1.234,5");
  } finally {
    setClientLocale(DEFAULT_UI_LOCALE);
  }
});

test("country controls wait for a resolved zone without overwriting explicit controlled choices", () => {
  const automatic = renderToStaticMarkup(<ZoneProvider><CountrySelector allowAutomatic /></ZoneProvider>);
  assert.match(automatic, /aria-selected="true"[^>]*><span[^>]*>Automatic \(location\)<\/span>/);
  const pending = renderToStaticMarkup(<ZoneProvider><CountrySelector /></ZoneProvider>);
  assert.match(pending, /Loading/);
  assert.doesNotMatch(pending, /aria-selected="true"/);
  const explicit = renderToStaticMarkup(<ZoneProvider><CountrySelector value="BE" /></ZoneProvider>);
  assert.match(explicit, /aria-selected="true"[^>]*><span[^>]*>BE<\/span><span[^>]*>Belgium<\/span>/);
});
