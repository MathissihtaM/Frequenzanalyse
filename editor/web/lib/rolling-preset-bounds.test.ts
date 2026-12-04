import assert from "node:assert/strict";
import test from "node:test";

import { MS_DAY, MS_HOUR, rollingPresetBounds, rollingPresetFetchBounds } from "./time-range-filter.ts";

const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);

test("7d + 48h: two days future, five days past", () => {
  const { startMs, endMs } = rollingPresetBounds("7d", 48 * MS_HOUR, NOW);
  assert.equal(endMs, NOW + 48 * MS_HOUR);
  assert.equal(startMs, NOW + 48 * MS_HOUR - 7 * MS_DAY);
  assert.equal(endMs - startMs, 7 * MS_DAY);
});

test("7d + 0h: full window in the past ending at now", () => {
  const { startMs, endMs } = rollingPresetBounds("7d", 0, NOW);
  assert.equal(endMs, NOW);
  assert.equal(startMs, NOW - 7 * MS_DAY);
  assert.equal(endMs - startMs, 7 * MS_DAY);
});

test("24h + 48h: entire window in the future", () => {
  const { startMs, endMs } = rollingPresetBounds("24h", 48 * MS_HOUR, NOW);
  assert.equal(endMs, NOW + 24 * MS_HOUR);
  assert.equal(startMs, NOW);
  assert.equal(endMs - startMs, 24 * MS_HOUR);
});

test("30d + 48h: two days future, twenty-eight days past", () => {
  const { startMs, endMs } = rollingPresetBounds("30d", 48 * MS_HOUR, NOW);
  assert.equal(endMs, NOW + 48 * MS_HOUR);
  assert.equal(startMs, NOW + 48 * MS_HOUR - 30 * MS_DAY);
  assert.equal(endMs - startMs, 30 * MS_DAY);
});

test("fetch 7d + 96h: full 7d past for API even when display starts at now-3d", () => {
  const display = rollingPresetBounds("7d", 96 * MS_HOUR, NOW);
  const fetch = rollingPresetFetchBounds("7d", 96 * MS_HOUR, NOW);
  assert.equal(fetch.endMs, display.endMs);
  assert.equal(fetch.startMs, NOW - 7 * MS_DAY);
  assert.equal(display.startMs, NOW + 96 * MS_HOUR - 7 * MS_DAY);
});

test("fetch 7d + 0h: same as display bounds", () => {
  const display = rollingPresetBounds("7d", 0, NOW);
  const fetch = rollingPresetFetchBounds("7d", 0, NOW);
  assert.equal(fetch.startMs, display.startMs);
  assert.equal(fetch.endMs, display.endMs);
});
