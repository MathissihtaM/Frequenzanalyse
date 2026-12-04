import test from "node:test";
import assert from "node:assert/strict";
import { canvasTimeSeriesData, clampTimeDomain, reconcileTimeViewport, zoomTimeDomain } from "./canvas-time-series";

test("large time series retain isolated spikes and explicit gaps at full resolution", () => {
  const rows = Array.from({ length: 100_000 }, (_, t) => ({ t, a: t === 50_001 ? 999_999 : t === 50_002 ? null : 1, b: t % 2 ? undefined : -t }));
  const [x, a, b] = canvasTimeSeriesData(rows, ["a", "b"]);
  assert.equal(x.length, rows.length);
  assert.equal(a![50_001], 999_999);
  assert.equal(a![50_002], null);
  assert.equal(b![5], null);
  assert.equal(b![6], -6);
});

test("background rolling refresh retains an inspected absolute interval while the overview tracks new data", () => {
  const initial = reconcileTimeViewport(null, [0, 1_000_000], "DE_LU:30d");
  const refreshed = [10_000, 1_010_000] as const;
  assert.deepEqual(reconcileTimeViewport(initial, refreshed, initial.resetKey).range, refreshed);
  const zoomed = { ...initial, range: [200_000, 300_000] as const };
  assert.deepEqual(reconcileTimeViewport(zoomed, refreshed, initial.resetKey).range, zoomed.range);
});

test("legend and label renderer rebuilds preserve zoom, but explicit preset, custom bounds or zone changes reset it", () => {
  const zoomed = { bounds: [0, 1_000_000] as const, range: [200_000, 300_000] as const, resetKey: "DE_LU:30d" };
  assert.deepEqual(reconcileTimeViewport(zoomed, zoomed.bounds, zoomed.resetKey).range, zoomed.range);
  for (const resetKey of ["DE_LU:90d", "AT:30d", "DE_LU:custom:100:200"]) {
    assert.deepEqual(reconcileTimeViewport(zoomed, [100, 2_000_000], resetKey).range, [100, 2_000_000]);
  }
});

test("retained zoom is clamped when refreshed data no longer covers the inspected interval", () => {
  const zoomed = { bounds: [0, 1_000_000] as const, range: [20_000, 120_000] as const, resetKey: "DE_LU:30d" };
  assert.deepEqual(reconcileTimeViewport(zoomed, [100_000, 1_100_000], zoomed.resetKey).range, [100_000, 200_000]);
});

test("alignment sorts timestamps and replaces duplicate observations without inventing values", () => {
  assert.deepEqual(canvasTimeSeriesData([{ t: 3, a: 9 }, { t: 1, a: 2 }, { t: 1, a: 4 }, { t: NaN, a: 1 }, { t: 2, a: Infinity }], ["a", "missing"]), [[1, 2, 3], [4, null, 9], [null, null, null]]);
});

test("zoom anchors on cursor, pans at edges and never escapes selected preset", () => {
  const full: [number, number] = [0, 1_000_000];
  assert.deepEqual(zoomTimeDomain(full, full, 0.5, 0.25), [125_000, 625_000]);
  assert.deepEqual(clampTimeDomain(full, [-100_000, 400_000]), [0, 500_000]);
  assert.deepEqual(clampTimeDomain(full, [800_000, 1_300_000]), [500_000, 1_000_000]);
  assert.deepEqual(zoomTimeDomain(full, [200_000, 300_000], 100), full);
  assert.deepEqual(zoomTimeDomain(full, [200_000, 300_000], 0.001), [220_000, 280_000]);
});
