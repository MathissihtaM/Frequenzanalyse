import assert from "node:assert/strict";
import test from "node:test";

import {
  adjustBoundsToDataExtent,
  computeTimeRangeView,
  MS_DAY,
  MS_HOUR,
  rollingPresetBounds,
} from "./time-range-filter.ts";

const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);
const LOOKAHEAD_48H = 48 * MS_HOUR;

function hourlyPoints(fromMs: number, toMs: number): { t: number }[] {
  const pts: { t: number }[] = [];
  for (let t = fromMs; t <= toMs; t += MS_HOUR) {
    pts.push({ t });
  }
  return pts;
}

test("no future data: 7d + 48h shifts window to [now-7d, now]", () => {
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds(
    "7d",
    LOOKAHEAD_48H,
    NOW,
  );
  const points = hourlyPoints(NOW - 10 * MS_DAY, NOW);
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "7d",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: LOOKAHEAD_48H,
    points,
    now: NOW,
  });
  assert.equal(endMs, NOW);
  assert.equal(startMs, NOW - 7 * MS_DAY);
  assert.equal(endMs - startMs, 7 * MS_DAY);
});

test("partial future: 7d + 48h anchors at last point now+12h", () => {
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds(
    "7d",
    LOOKAHEAD_48H,
    NOW,
  );
  const lastT = NOW + 12 * MS_HOUR;
  const points = hourlyPoints(NOW - 10 * MS_DAY, lastT);
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "7d",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: LOOKAHEAD_48H,
    points,
    now: NOW,
  });
  assert.equal(endMs, lastT);
  assert.equal(startMs, lastT - 7 * MS_DAY);
  assert.equal(endMs - startMs, 7 * MS_DAY);
});

test("full future: 7d + 48h keeps theoretical bounds", () => {
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds(
    "7d",
    LOOKAHEAD_48H,
    NOW,
  );
  const points = hourlyPoints(NOW - 10 * MS_DAY, NOW + 48 * MS_HOUR);
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "7d",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: LOOKAHEAD_48H,
    points,
    now: NOW,
  });
  assert.equal(startMs, theoreticalStart);
  assert.equal(endMs, theoreticalEnd);
});

test("actual-only (lookahead 0): no adjustment", () => {
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds("7d", 0, NOW);
  const points = hourlyPoints(NOW - 10 * MS_DAY, NOW);
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "7d",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: 0,
    points,
    now: NOW,
  });
  assert.equal(startMs, theoreticalStart);
  assert.equal(endMs, theoreticalEnd);
});

test("custom preset: no adjustment even with lookahead", () => {
  const theoreticalStart = NOW - 7 * MS_DAY;
  const theoreticalEnd = NOW + LOOKAHEAD_48H;
  const points = hourlyPoints(theoreticalStart, NOW);
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "custom",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: LOOKAHEAD_48H,
    points,
    now: NOW,
  });
  assert.equal(startMs, theoreticalStart);
  assert.equal(endMs, theoreticalEnd);
});

test("day-ahead shift: filtered points cover full 7d window when fetch includes older past", () => {
  const LOOKAHEAD_96H = 96 * MS_HOUR;
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds(
    "7d",
    LOOKAHEAD_96H,
    NOW,
  );
  const lastT = NOW + 12 * MS_HOUR;
  const points = hourlyPoints(NOW - 7 * MS_DAY, lastT);
  const { startMs, endMs, filteredPoints } = adjustBoundsToDataExtent({
    presetId: "7d",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 7 * MS_DAY,
    lookaheadMs: LOOKAHEAD_96H,
    points,
    now: NOW,
  });
  assert.equal(endMs, lastT);
  assert.equal(startMs, lastT - 7 * MS_DAY);
  assert.equal(filteredPoints[0]!.t, startMs);
  assert.equal(filteredPoints[filteredPoints.length - 1]!.t, lastT);
});

test("24h future preset with only past data shifts to [now-24h, now]", () => {
  const points = hourlyPoints(NOW - 2 * MS_DAY, NOW);
  const { startMs: theoreticalStart, endMs: theoreticalEnd } = rollingPresetBounds(
    "24h",
    LOOKAHEAD_48H,
    NOW,
  );
  const { startMs, endMs } = adjustBoundsToDataExtent({
    presetId: "24h",
    theoreticalStartMs: theoreticalStart,
    theoreticalEndMs: theoreticalEnd,
    windowMs: 24 * MS_HOUR,
    lookaheadMs: LOOKAHEAD_48H,
    points,
    now: NOW,
  });
  assert.equal(endMs, NOW);
  assert.equal(startMs, NOW - 24 * MS_HOUR);
});

test("computeTimeRangeView integrates extent check for rolling presets", () => {
  const now = Date.now();
  const lastT = Math.floor(now / MS_HOUR) * MS_HOUR;
  const points = hourlyPoints(lastT - 10 * MS_DAY, lastT);
  const view = computeTimeRangeView(points, "7d", "", "", LOOKAHEAD_48H);
  assert.equal(view.endMs, lastT);
  assert.equal(view.startMs, lastT - 7 * MS_DAY);
  assert.equal(view.endMs - view.startMs, 7 * MS_DAY);
  assert.equal(view.filteredPoints.length > 0, true);
  assert.equal(view.filteredPoints[view.filteredPoints.length - 1]!.t, lastT);
});
