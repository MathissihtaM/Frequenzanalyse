import assert from "node:assert/strict";
import test from "node:test";
import { getStatWidgetDefByHref } from "@/lib/dashboard-widgets";
import {
  buildAnalyticsUrlForStatPage,
  canOpenStatChartInAnalytics,
  canOpenStatPageInAnalytics,
  explorerSeriesFromStatChartSeries,
  explorerSeriesFromStatHref,
  statPageTitleForAnalytics,
} from "@/lib/statistics-open-in-analytics";

test("opening a Belgian chart in Analytics preserves its data country", () => {
  const href = "/statistics/generation/solar";
  const solar = getStatWidgetDefByHref(href)!;
  const series = explorerSeriesFromStatChartSeries(solar.series, "BE", "en");
  assert.equal(series.length, 1);
  assert.equal(series[0].sources[0].zone, "BE");
  assert.ok(series[0].sources[0].catalogId.startsWith("BE."));
  const fromPage = explorerSeriesFromStatHref(href, "BE", "en");
  assert.equal(fromPage[0].sources[0].zone, "BE");
  assert.match(statPageTitleForAnalytics(href, "Statistics", "en", "BE"), /\(BE\)/);
  const url = new URL(buildAnalyticsUrlForStatPage(href, "BE"), "https://powermonitor.net");
  assert.equal(url.searchParams.get("zone"), "BE");
  assert.equal(url.searchParams.get("stat"), href);
});

test("German-only statistics are not offered as Belgian Analytics imports", () => {
  const href = "/statistics/generation/battery-storage";
  const battery = getStatWidgetDefByHref(href)!;
  assert.equal(canOpenStatChartInAnalytics(battery.series, "BE"), false);
  assert.equal(canOpenStatPageInAnalytics(href, "BE"), false);
  assert.deepEqual(explorerSeriesFromStatChartSeries(battery.series, "BE"), []);
  assert.deepEqual(explorerSeriesFromStatHref(href, "BE"), []);
});
