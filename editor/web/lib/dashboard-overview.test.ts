import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildOverviewNow,
  buildOverviewTimeline,
  buildOverviewTomorrow,
  slotPrices,
  bucketMeans,
  lastPointAtOrBefore,
  niceAxisMax,
  OVERVIEW_LOAD_FORECAST_PATH,
  OVERVIEW_LOAD_PATH,
  OVERVIEW_NET_POSITION_PATH,
  OVERVIEW_STORAGE_PATH,
  overviewPhysicalPaths,
  OVERVIEW_PRICE_PATH,
  OVERVIEW_SOLAR_FORECAST_PATH,
  OVERVIEW_WIND_ONSHORE_FORECAST_PATH,
  overviewGenerationPath,
  renewableShareInWindow,
  type OverviewPoint,
} from "./dashboard-overview";

const H = 3_600_000;
const T0 = Date.UTC(2026, 10, 15, 0, 0, 0);
const bounds = { todayStart: T0, tomorrowStart: T0 + 24 * H, tomorrowEnd: T0 + 48 * H };

function quarterHourly(startMs: number, hours: number, value: (hour: number) => number): OverviewPoint[] {
  const out: OverviewPoint[] = [];
  for (let q = 0; q < hours * 4; q += 1) out.push({ t: startMs + q * (H / 4), v: value(q / 4) });
  return out;
}

test("lastPointAtOrBefore picks the latest point not after the reference", () => {
  const points = [{ t: 1, v: 10 }, { t: 5, v: 50 }, { t: 9, v: 90 }];
  assert.equal(lastPointAtOrBefore(points, 0), null);
  assert.equal(lastPointAtOrBefore(points, 5)?.v, 50);
  assert.equal(lastPointAtOrBefore(points, 8)?.v, 50);
  assert.equal(lastPointAtOrBefore(points, 100)?.v, 90);
});

test("bucketMeans averages inside buckets and leaves gaps null", () => {
  const means = bucketMeans([{ t: 0, v: 2 }, { t: 30, v: 4 }, { t: 250, v: 8 }], 0, 100, 3);
  assert.deepEqual(means, [3, null, 8]);
});

test("niceAxisMax rounds up to readable tick steps", () => {
  assert.equal(niceAxisMax(84.9), 90);
  assert.equal(niceAxisMax(644), 750);
  assert.equal(niceAxisMax(268), 300);
  assert.equal(niceAxisMax(0), 3);
});

test("buildOverviewNow aligns the mix on the oldest fresh series", () => {
  const now = T0 + 21.5 * H;
  const series = new Map<string, OverviewPoint[]>([
    [OVERVIEW_PRICE_PATH, quarterHourly(T0, 48, (hour) => (hour < 24 ? 100 + hour : 200))],
    // Wind reports until 19:15, coal until 20:15: the mix must use 19:15 for both.
    [overviewGenerationPath("B19"), quarterHourly(T0, 19.5, () => 30_000)],
    [overviewGenerationPath("B02"), quarterHourly(T0, 20.5, (hour) => (hour <= 19.25 ? 10_000 : 99_999))],
    [OVERVIEW_LOAD_PATH, quarterHourly(T0, 19.5, () => 50_000)],
    [OVERVIEW_NET_POSITION_PATH, quarterHourly(T0, 24, () => 8_000)],
    [OVERVIEW_STORAGE_PATH, quarterHourly(T0, 24, () => 0)],
    ...overviewPhysicalPaths("DE_LU").map(path => [path, quarterHourly(T0, 24, () => 0)] as [string, OverviewPoint[]]),
  ]);
  const result = buildOverviewNow(series, now, bounds);
  assert.equal(result.price?.price, 121.5);
  assert.equal(result.mixAt, T0 + 19.25 * H);
  assert.deepEqual(result.mix.map((entry) => [entry.id, entry.mw]), [["coal", 10_000], ["windOnshore", 30_000]]);
  assert.equal(result.generationMw, 40_000);
  assert.equal(result.renewableShare, 0.75);
  assert.equal(result.residualLoadMw, 20_000);
  assert.equal(result.balance.netImportMw, 0, "use physical flows instead of commercial day-ahead positions");
  assert.equal(result.balance.at, result.mixAt);
  // 15-minute day-ahead products: the minimum is a single quarter hour, not an hourly mean.
  assert.equal(result.today?.min.price, 100);
  assert.equal(result.today?.min.t, T0);
  assert.equal(result.tomorrow?.mean, 200);
});

test("slotPrices keeps 15-minute prices and spreads hourly-only zones over four slots", () => {
  const quarter = new Map<string, OverviewPoint[]>([[OVERVIEW_PRICE_PATH, quarterHourly(T0, 1, (hour) => hour * 4)]]);
  assert.deepEqual(slotPrices(quarter, T0, T0 + H), [0, 1, 2, 3]);
  const hourly = new Map<string, OverviewPoint[]>([[OVERVIEW_PRICE_PATH, [{ t: T0, v: 10 }, { t: T0 + H, v: 20 }]]]);
  assert.deepEqual(slotPrices(hourly, T0, T0 + 2 * H), [10, 10, 10, 10, 20, 20, 20, 20]);
});

test("buildOverviewTimeline drops buckets where most groups have not reported", () => {
  const series = new Map<string, OverviewPoint[]>([
    [overviewGenerationPath("B19"), quarterHourly(T0, 2, () => 20_000)],
    [overviewGenerationPath("B16"), quarterHourly(T0, 2, () => 0)],
    [overviewGenerationPath("B04"), quarterHourly(T0, 3, () => 5_000)],
    [overviewGenerationPath("B02"), quarterHourly(T0, 3, () => 5_000)],
    [OVERVIEW_LOAD_PATH, quarterHourly(T0, 3, () => 40_000)],
    [OVERVIEW_PRICE_PATH, quarterHourly(T0, 3, () => 100)],
  ]);
  const timeline = buildOverviewTimeline(series, { startMs: T0, endMs: T0 + 4 * H, bucketMs: H });
  assert.deepEqual(timeline.groups, ["coal", "gas", "windOnshore", "solar"]);
  assert.equal(timeline.buckets[0]?.totalMw, 30_000);
  assert.equal(timeline.buckets[2]?.totalMw, null, "only 2 of 4 groups reported");
  assert.equal(timeline.buckets[2]?.loadMw, null, "load shares the same completeness mask");
  assert.equal(timeline.buckets[3]?.loadMw, null);
  assert.equal(renewableShareInWindow(timeline, T0, T0 + 4 * H), 2 / 3);
});

test("buildOverviewTomorrow finds the cheapest window and the forecast share", () => {
  const start = bounds.tomorrowStart;
  const series = new Map<string, OverviewPoint[]>([
    [OVERVIEW_PRICE_PATH, quarterHourly(start, 24, (hour) => (hour >= 2 && hour < 5 ? 50 : hour >= 18 && hour < 19 ? 300 : 150))],
    [OVERVIEW_SOLAR_FORECAST_PATH, quarterHourly(start, 24, () => 5_000)],
    [OVERVIEW_WIND_ONSHORE_FORECAST_PATH, quarterHourly(start, 24, () => 25_000)],
    [OVERVIEW_LOAD_FORECAST_PATH, quarterHourly(start, 24, (hour) => (hour >= 11 && hour < 12 ? 70_000 : 60_000))],
  ]);
  const result = buildOverviewTomorrow(series, bounds);
  assert.equal(result.cheapestWindow?.startMs, start + 2 * H);
  assert.equal(result.cheapestWindow?.mean, 50);
  assert.equal(result.stats?.max.t, start + 18 * H);
  assert.equal(result.loadPeak?.t, start + 11 * H);
  assert.ok(result.windSolarShare != null && Math.abs(result.windSolarShare - (30_000 * 24) / (60_000 * 23 + 70_000)) < 1e-9);
});

test("buildOverviewTomorrow reports no price figures before the auction result", () => {
  const result = buildOverviewTomorrow(new Map(), bounds);
  assert.equal(result.stats, null);
  assert.equal(result.cheapestWindow, null);
  assert.equal(result.windSolarShare, null);
});

test("balance uses one common time, subtracts charging, and preserves a negative net import", () => {
  const now = T0 + H;
  const series = new Map<string, OverviewPoint[]>([
    [overviewGenerationPath("B04"), quarterHourly(T0, 2, () => 40_000)],
    [OVERVIEW_LOAD_PATH, quarterHourly(T0, 1, () => 33_000)],
    [OVERVIEW_STORAGE_PATH, quarterHourly(T0, 2, () => 2_000)],
    ...overviewPhysicalPaths("DE_LU").map(path => [path, quarterHourly(T0, 2,
      () => path.endsWith("export_to_FR.json") ? 5_000 : 0)] as [string, OverviewPoint[]]),
  ]);
  const result = buildOverviewNow(series, now, bounds);
  assert.equal(result.mixAt, now);
  assert.equal(result.balance.at, now - H / 4);
  assert.equal(result.balance.netImportMw, -5_000);
  assert.equal(result.balance.differenceMw, 0);
});

test("unpublished empty generation types do not block the mix, but a failed source does", () => {
  const series = new Map<string, OverviewPoint[]>([
    [overviewGenerationPath("B04"), quarterHourly(T0, 2, () => 40_000)],
    [overviewGenerationPath("B14"), []],
  ]);
  assert.equal(buildOverviewNow(series, T0 + H, bounds).generationMw, 40_000);
  series.set(overviewGenerationPath("B14"), [{ t: NaN, v: NaN }]);
  assert.equal(buildOverviewNow(series, T0 + H, bounds).generationMw, null);
});

test("one long-missing generation source is omitted without overstating its renewable share", () => {
  const series = new Map<string, OverviewPoint[]>([
    [overviewGenerationPath("B04"), quarterHourly(T0, 11, () => 40_000)],
    [overviewGenerationPath("B19"), quarterHourly(T0, 3, () => 10_000)],
  ]);
  const result = buildOverviewNow(series, T0 + 10 * H, bounds);
  assert.equal(result.mixAt, T0 + 10 * H);
  assert.deepEqual(result.mixExcluded, [overviewGenerationPath("B19")]);
  assert.equal(result.generationMw, 40_000);
  assert.equal(result.renewableShare, null);
  series.set(OVERVIEW_LOAD_PATH, quarterHourly(T0, 11, () => 50_000));
  series.set(OVERVIEW_PRICE_PATH, quarterHourly(T0, 11, () => 100));
  const timeline = buildOverviewTimeline(series, { startMs: T0, endMs: T0 + 10.25 * H, bucketMs: H / 4 });
  assert.equal(timeline.buckets.at(-1)?.totalMw, 40_000, "remaining groups still render after the five-hour exception");
  assert.equal(renewableShareInWindow(timeline, T0, T0 + 11 * H), null);
});

test("tomorrow prices and forecasts share their missing-slot mask", () => {
  const start = bounds.tomorrowStart;
  const series = new Map<string, OverviewPoint[]>([
    [OVERVIEW_PRICE_PATH, quarterHourly(start, 24, () => 100)],
    [OVERVIEW_SOLAR_FORECAST_PATH, quarterHourly(start, 24, () => 5_000)],
    [OVERVIEW_WIND_ONSHORE_FORECAST_PATH, quarterHourly(start, 24, () => 25_000).filter(p => p.t !== start + H)],
    [OVERVIEW_LOAD_FORECAST_PATH, quarterHourly(start, 24, () => 60_000)],
  ]);
  const result = buildOverviewTomorrow(series, bounds);
  assert.equal(result.prices[4], null);
  assert.equal(result.prices[5], 100);
});

test("month view buckets follow local midnights across the October clock change", async () => {
  const previousTz = process.env.TZ;
  process.env.TZ = "Europe/Berlin";
  try {
    const { buildOverviewTimeline, localDayBounds, overviewRangeWindow } = await import("./dashboard-overview");
    const bounds = localDayBounds(Date.parse("2026-11-17T12:00:00Z"));
    const view = overviewRangeWindow("month", bounds);
    const timeline = buildOverviewTimeline(new Map(), view);
    assert.equal(timeline.buckets.length, 30);
    for (const bucket of timeline.buckets) {
      const d = new Date(bucket.t);
      assert.equal(d.getHours(), 0, `bucket ${d.toISOString()} starts at local midnight`);
    }
    assert.equal(new Date(timeline.buckets.at(-1)!.t).getDate(), 17);
  } finally {
    if (previousTz === undefined) delete process.env.TZ; else process.env.TZ = previousTz;
  }
});
