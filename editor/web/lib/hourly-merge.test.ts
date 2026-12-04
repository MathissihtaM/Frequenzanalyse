import assert from "node:assert/strict";
import test from "node:test";

import {
  averageByHour,
  averageByQuarterHour,
  buildForecastActualDeltaRows,
  buildForecastActualDeltaRowsFromBuckets,
  intersectHourlyMapKeys,
  mergeHourlyMapsToRowsIntersection,
  suspectForecastDeltaReason,
} from "./hourly-merge.ts";

test("quarter-hour aggregation preserves all 96 daily slots and price peaks", () => {
  const start = Date.parse("2026-11-13T00:00:00Z");
  const points = Array.from({ length: 96 }, (_, i) => ({ t: start + i * 900_000, v: i === 1 ? -120 : i }));
  const quarters = averageByQuarterHour(points);
  assert.equal(quarters.size, 96);
  assert.equal(quarters.get(start + 900_000), -120);
  const hours = averageByHour(points);
  assert.equal(hours.size, 24);
  assert.equal(hours.get(start), (0 - 120 + 2 + 3) / 4);
});

test("quarter-hour aggregation averages finer samples without filling missing intervals", () => {
  const start = Date.parse("2026-11-13T00:00:00Z");
  const quarters = averageByQuarterHour([
    { t: start, v: 0 },
    { t: start + 60_000, v: 10 },
    { t: start + 900_000, v: -20 },
    { t: start + 3_600_000, v: 30 },
    { t: start + 1_800_000, v: NaN },
    { t: NaN, v: 40 },
  ]);
  assert.deepEqual([...quarters], [[start, 5], [start + 900_000, -20], [start + 3_600_000, 30]]);
});

test("intersectHourlyMapKeys keeps only shared hours", () => {
  const a = new Map([
    [1000, 10],
    [2000, 20],
    [3000, 30],
  ]);
  const b = new Map([
    [2000, 5],
    [3000, 8],
    [4000, 1],
  ]);
  assert.deepEqual(intersectHourlyMapKeys([a, b]), [2000, 3000]);
});

test("buildForecastActualDeltaRows computes forecast minus actual", () => {
  const forecast = new Map([
    [1000, 100],
    [2000, 50],
  ]);
  const actual = new Map([
    [1000, 80],
    [2000, 60],
  ]);
  const rows = buildForecastActualDeltaRows(forecast, actual);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]!.deltaMw, 20);
  assert.equal(rows[1]!.deltaMw, -10);
});

test("mergeHourlyMapsToRowsIntersection drops partial hours", () => {
  const merged = mergeHourlyMapsToRowsIntersection([
    { map: new Map([[1000, 1]]), dataKey: "a" },
    { map: new Map([[2000, 2]]), dataKey: "b" },
  ]);
  assert.equal(merged.length, 0);
});

test("buildForecastActualDeltaRows zeros extreme delta", () => {
  const forecast = new Map([[1000, 40_000]]);
  const actual = new Map([[1000, 10_000]]);
  const rows = buildForecastActualDeltaRows(forecast, actual);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.deltaMw, 0);
  assert.equal(rows[0]!.qualityFiltered, true);
  assert.equal(rows[0]!.rawDeltaMw, 30_000);
});

test("buildForecastActualDeltaRowsFromBuckets zeros incomplete quarters", () => {
  const rows = buildForecastActualDeltaRowsFromBuckets(
    new Map([[1000, { avg: 100, minQuarters: 2 }]]),
    new Map([[1000, { avg: 80, minQuarters: 4 }]]),
  );
  assert.equal(rows[0]!.deltaMw, 0);
  assert.equal(rows[0]!.qualityReason, "incomplete_hour");
});

test("suspectForecastDeltaReason flags gesamt mismatch", () => {
  const reason = suspectForecastDeltaReason(50_000, 60_000, {
    minForecastQuarters: 4,
    minActualQuarters: 4,
  }, {
    forecastPaths: ["generation/forecast/total_day_ahead.json"],
    actualPaths: ["generation/actual/total.json"],
  });
  assert.equal(reason, "gesamt_mismatch");
});
