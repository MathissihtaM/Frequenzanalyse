import assert from "node:assert/strict";
import test from "node:test";

import { navLabelByHref } from "@/lib/i18n/nav-labels.generated";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { scoreStatisticsPage } from "@/lib/statistics-command-search";
import { getStatisticsPageNavEntry } from "@/lib/statistics-sidebar-nav";

test("command palette finds English displayed page titles rather than only original German labels", () => {
  const page = getStatisticsPageNavEntry("/statistics/consumption/actual-load");
  assert.ok(page);
  assert.equal(navLabelByHref(page.href, "en", page.label), "Electricity consumption (load)");
  assert.equal(scoreStatisticsPage(page, "Electricity consumption (load)", "en"), 100);
  assert.equal(scoreStatisticsPage(page, "  ELECTRICITY CONSUMPTION (LOAD)  ", "en"), 100);
  assert.ok(scoreStatisticsPage(page, page.label, "en") > 0, "original German title remains searchable");
  assert.equal(scoreStatisticsPage(page, "unrelated-query", "en"), 0);
});

test("displayed route titles remain searchable across supported languages and sections", () => {
  for (const href of ["/statistics/consumption/actual-load", "/statistics/generation/natural-gas", "/statistics/market/day-ahead-price"]) {
    const page = getStatisticsPageNavEntry(href);
    assert.ok(page);
    for (const locale of ["de", "en", "fr", "nl"] as SupportedLocale[]) {
      const displayTitle = navLabelByHref(page.href, locale, page.label);
      assert.equal(scoreStatisticsPage(page, displayTitle, locale), 100, `${href}: ${locale}`);
    }
  }
});
