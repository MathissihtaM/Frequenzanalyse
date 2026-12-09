import assert from "node:assert/strict";
import test from "node:test";

import {
  DIURNAL_AXIS_ANCHOR_MS,
  buildDiurnalAggregation,
  buildDiurnalSamples,
  centralIntervalQuantiles,
  diurnalAxisAnchorMs,
  diurnalCentralBandRange,
  diurnalXDomain,
  localSecondsSinceWeekStart,
  quantileLinear,
} from "./explorer-diurnal.ts";

test("profile samples retain individual days, timestamps and each channel's own valid values", () => {
  const first = new Date(2026, 9, 1, 12, 0).getTime();
  const second = new Date(2026, 9, 2, 12, 0).getTime();
  const rows = [{t:first,a:10,b:null},{t:second,a:30,b:300},{t:NaN,a:99,b:99}];
  const samples = buildDiurnalSamples(rows,"a");
  assert.equal(samples.length,2);
  assert.deepEqual(samples.map(p=>p.value),[10,30]);
  assert.deepEqual(samples.map(p=>p.sourceTime),[first,second]);
  assert.equal(samples[0]!.t,samples[1]!.t);
  assert.deepEqual(buildDiurnalSamples(rows,"b").map(p=>p.value),[300]);
  for (const period of ["week","month"] as const) {
    const points=buildDiurnalSamples(rows.slice(0,2),"a",period);
    const profile=buildDiurnalAggregation(rows.slice(0,2),{keys:["a"],formulaMw:false,period,showMedian:false,centralPercents:[]});
    assert.deepEqual(points.map(p=>p.t),profile.map(p=>p.t));
  }
});

test("centralIntervalQuantiles: 90 % → p5–p95", () => {
  assert.deepEqual(centralIntervalQuantiles(90), { qLow: 0.05, qHigh: 0.95 });
  assert.deepEqual(centralIntervalQuantiles(80), { qLow: 0.1, qHigh: 0.9 });
});

test("quantileLinear interpolates median", () => {
  const sorted = [10, 20, 30, 40, 50];
  assert.equal(quantileLinear(sorted, 0.5), 30);
});

test("buildDiurnalAggregation: median and central band at fixed local hour", () => {
  const anchor = DIURNAL_AXIS_ANCHOR_MS;
  const noonSec = 12 * 3600;
  const tNoon = anchor + noonSec * 1000;

  const rows = [
    { t: tNoon, mw: 10 },
    { t: tNoon + 86400 * 1000, mw: 20 },
    { t: tNoon + 2 * 86400 * 1000, mw: 30 },
    { t: tNoon + 3 * 86400 * 1000, mw: 40 },
    { t: tNoon + 4 * 86400 * 1000, mw: 50 },
  ];

  const out = buildDiurnalAggregation(rows, {
    formulaMw: true,
    keys: [],
    showMedian: true,
    centralPercents: [90],
  });

  assert.equal(out.length, 1);
  const row = out[0]!;
  assert.equal(row.t, tNoon);
  assert.equal(row.mw, 30);
  assert.equal(row.mw_median, 30);
  assert.equal(row.mw_ci90_lo, 12);
  assert.equal(row.mw_ci90_hi, 48);
  assert.equal(row.mw_ci90_span, 36);
});

test("diurnalCentralBandRange returns [lo, hi] for chart band", () => {
  const row = { t: 0, mw_ci90_lo: 11, mw_ci90_hi: 49, mw_ci90_span: 38 };
  assert.deepEqual(diurnalCentralBandRange(row, "mw", 90), [11, 49]);
});

test("buildDiurnalAggregation week: buckets by weekday+time across weeks", () => {
  const anchor = diurnalAxisAnchorMs("week");
  const monNoonSec = 12 * 3600;
  const tMonNoon = anchor + monNoonSec * 1000;

  const rows = [
    { t: tMonNoon, mw: 10 },
    { t: tMonNoon + 7 * 86400 * 1000, mw: 30 },
  ];

  const out = buildDiurnalAggregation(rows, {
    formulaMw: true,
    keys: [],
    period: "week",
    showMedian: false,
    centralPercents: [],
  });

  assert.equal(out.length, 1);
  assert.equal(out[0]!.mw, 20);
});

test("localSecondsSinceWeekStart: Monday noon = 12h", () => {
  const anchor = diurnalAxisAnchorMs("week");
  const monNoon = anchor + 12 * 3600 * 1000;
  assert.equal(localSecondsSinceWeekStart(monNoon), 12 * 3600);
});

test("buildDiurnalAggregation: separate median per series key", () => {
  const anchor = DIURNAL_AXIS_ANCHOR_MS;
  const noonSec = 12 * 3600;
  const tNoon = anchor + noonSec * 1000;

  const rows = [
    { t: tNoon, a: 10, b: 1000 },
    { t: tNoon + 86400 * 1000, a: 30, b: 3000 },
  ];

  const out = buildDiurnalAggregation(rows, {
    formulaMw: false,
    keys: ["a", "b"],
    showMedian: true,
    centralPercents: [],
  });

  assert.equal(out.length, 1);
  const row = out[0]!;
  assert.equal(row.a, 20);
  assert.equal(row.a_median, 20);
  assert.equal(row.b, 2000);
  assert.equal(row.b_median, 2000);
});
