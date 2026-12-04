import assert from "node:assert/strict";
import test from "node:test";
import { resolveInitialZone } from "./initial-zone";
import { zoneSelectionHref } from "./selection-url";

test("manual country changes replace stale deep links and survive reloading", async () => {
  const href = zoneSelectionHref("https://powermonitor.net/analytics?preset=market-prices&zone=DE_LU&view=week#chart", "BE")!;
  const url = new URL(href, "https://powermonitor.net");
  assert.equal(url.pathname, "/analytics");
  assert.equal(url.searchParams.get("zone"), "BE");
  assert.equal(url.searchParams.get("preset"), "market-prices");
  assert.equal(url.searchParams.get("view"), "week");
  assert.equal(url.hash, "#chart");
  assert.equal((await resolveInitialZone(url.searchParams.get("zone"), "BE")).zone, "BE");
});

test("automatic selection removes country overrides and preserves unrelated parameters and fragments", async () => {
  const href = zoneSelectionHref("https://powermonitor.net/analytics?stat=%2Fstatistics%2Fgeneration%2Fsolar&zone=DE_LU#details", null)!;
  const url = new URL(href, "https://powermonitor.net");
  assert.equal(url.searchParams.has("zone"), false);
  assert.equal(url.searchParams.get("stat"), "/statistics/generation/solar");
  assert.equal(url.hash, "#details");
  assert.deepEqual(await resolveInitialZone(url.searchParams.get("zone"), null, async () => "BE"), { zone: "BE", source: "automatic" });
  assert.equal(zoneSelectionHref("https://powermonitor.net/dashboard?zone=DE_LU#chart", null), "/dashboard#chart");
});

test("country changes leave neutral URLs and unchanged deep links untouched", () => {
  assert.equal(zoneSelectionHref("https://powermonitor.net/dashboard?view=week#chart", "BE"), null);
  assert.equal(zoneSelectionHref("https://powermonitor.net/dashboard#chart", null), null);
  assert.equal(zoneSelectionHref("https://powermonitor.net/dashboard?zone=BE#chart", "BE"), null);
});
