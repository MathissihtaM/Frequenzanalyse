import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import StatisticsTopicSection from "./StatisticsTopicSection";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import { ZoneProvider } from "@/lib/zone/zone-context";
import { buildStatisticsOverviewMeta } from "@/lib/statistics-overview-meta";
import { flattenStatisticsSections, statisticsNavRoot } from "@/lib/statistics-sidebar-nav";

const block = buildStatisticsOverviewMeta(flattenStatisticsSections(statisticsNavRoot)).find((b) => b.section.id === "markt")!;
const render = (query: string) => renderToStaticMarkup(
  <LocaleProvider><ZoneProvider>
    <StatisticsTopicSection block={block} snapshots={new Map()} query={query} />
  </ZoneProvider></LocaleProvider>,
);

test("specialist statistics use a closed, keyboard-accessible disclosure by default", () => {
  const html = render("");
  assert.match(html, /<details[^>]*><summary>More specialist statistics/);
  assert.doesNotMatch(html, /<details[^>]*\bopen/);
  assert.match(html, /Value of avoided balancing-energy activation/);
  assert.doesNotMatch(html, /href="\/statistics\/market\/(?:electricity-price|spot-price-ct-kwh)"/);
});

test("search exposes matching specialist results immediately and accepts everyday aliases", () => {
  const expert = render("VoAA");
  assert.match(expert, /href="\/statistics\/market\/voaa"/);
  assert.doesNotMatch(expert, /<details/);
  const price = render("Strompreisindex");
  assert.match(price, /href="\/statistics\/market\/day-ahead-price"/);
  assert.doesNotMatch(price, /href="\/statistics\/market\/net-position"/);
});
