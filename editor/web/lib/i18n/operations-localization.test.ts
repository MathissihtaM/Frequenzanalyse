import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { getContentShell } from "@/lib/content-shell/get-content-shell";
import { formatCoveragePct } from "@/lib/coverage/format";
import { formatSkillPct } from "@/lib/scorecard/format";
import { formatScorecardMonthLabel } from "@/lib/scorecard/group-by-month";
import { setClientLocale } from "@/lib/i18n/get-client-locale";
import { SUPPORTED_LOCALES, toBcp47 } from "@/lib/i18n/locales";
import {
  localizeBriefingSummary,
  localizeGermanDate,
  localizeMorningMarkdown,
  localizeOperationalSourceLabel,
} from "@/lib/i18n/localize-operational-data";
import { operationText } from "@/lib/i18n/operations";
import { gridAdmissionLabel, gridEntityLabel } from "@/lib/grid-data";

const fixture = fs.readFileSync(path.join(process.cwd(), "fixtures/morning/USER_MORNING_2026-08-02.md"), "utf8");

test("operational metrics format their numbers and month labels in every supported language", () => {
  try {
    for (const locale of SUPPORTED_LOCALES) {
      setClientLocale(locale);
      const twoDecimals = new Intl.NumberFormat(toBcp47(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(12.34);
      const oneDecimal = new Intl.NumberFormat(toBcp47(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(92.2);
      assert.equal(formatSkillPct(12.34), `+${twoDecimals} %`);
      assert.equal(formatCoveragePct(92.2), `${oneDecimal} %`);
      assert.equal(formatSkillPct(null), "—");
      assert.equal(formatCoveragePct(Number.NaN), "—");
      assert.equal(formatScorecardMonthLabel("2026-08"), new Intl.DateTimeFormat(toBcp47(locale), { month: "long", year: "numeric" }).format(new Date(2026, 7, 1)));
      assert.equal(localizeGermanDate("28. Juli 2026"), new Intl.DateTimeFormat(toBcp47(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 6, 28))));
    }
  } finally {
    setClientLocale("de");
  }
});

test("operational catalog labels have real translations for all ten languages", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const text of [operationText("actualsComplete", undefined, locale), gridAdmissionLabel("review", locale), gridEntityLabel("transformer", locale)]) {
      assert.ok(!text.startsWith("operations."), `${locale}: ${text}`);
      assert.ok(!text.includes("{"), `${locale}: unresolved interpolation in ${text}`);
    }
  }
  assert.notEqual(gridAdmissionLabel("review", "fr"), gridAdmissionLabel("review", "en"));
});

test("morning artifacts localize prose and measurements while preserving technical source references", () => {
  for (const locale of SUPPORTED_LOCALES.filter((value) => value !== "de")) {
    const localized = localizeMorningMarkdown(fixture, locale);
    assert.ok(!localized.includes("operations."), locale);
    assert.doesNotMatch(localized, /Monatsbilanz|Status Ist-Werte|Scorecard gestern|Forecast heute|noch nicht verfügbar/);
    assert.ok(localized.includes("`scorecards/2026-08-01.json`"), locale);
    assert.ok(localized.includes("`live_e2e/coverage_daily.jsonl`"), locale);
    assert.ok(localized.includes("**572"), locale);
    const code = "`Quellen: 1.234,5 MW`";
    assert.equal(localizeMorningMarkdown(code, locale), code);
  }
  assert.equal(localizeMorningMarkdown(fixture, "de"), fixture);
});

test("generated briefing sentences and source hints follow the chosen language", () => {
  const line = "🔴 Gestern -5,3 % schlechter als ÜNB (zonal, asof) — heute 572,9 GWh erwartet, +1,3 % vs DA";
  const result = localizeBriefingSummary(line, "en");
  assert.doesNotMatch(result, /Gestern|schlechter|erwartet|operations\./);
  assert.ok(result.includes("572.9 GWh"));
  const source = localizeOperationalSourceLabel("Fixtures · /tmp/source-data", "fr");
  assert.ok(source.endsWith("/tmp/source-data"));
  assert.ok(!source.startsWith("operations."));
});

test("dashboard shell describes the selected country and keeps German-only sources scoped", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const dashboard = getContentShell(locale, "BE").dashboard;
    const displayed = [dashboard.h1, dashboard.lead, dashboard.sections.market.body, dashboard.links.statistics, dashboard.sections.sources.body, dashboard.noscript].join(" ");
    assert.ok(displayed.includes("BE"), locale);
    assert.doesNotMatch(displayed, /DE-LU|\{zone(?:Code)?\}|MaStR|SMARD|Netztransparenz/);
    assert.ok(getContentShell(locale, "DE_LU").dashboard.sections.sources.body.includes("SMARD"));
  }
});

test("English operations copy keeps the German source spacing used around inline values", () => {
  const read = (locale: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "locales", locale, "operations.json"), "utf8")) as Record<string, string>;
  const [de, en] = [read("de"), read("en")];
  const spacing = (text: string) => [text.match(/^\s*/)?.[0], text.match(/\s*$/)?.[0]];
  for (const key of Object.keys(de)) assert.deepEqual(spacing(en[key]), spacing(de[key]), key);
});
