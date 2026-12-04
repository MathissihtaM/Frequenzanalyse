import assert from "node:assert/strict";
import test from "node:test";
import { chartWheelZoomFactor } from "./chart-zoom";
import { zoomTimeDomain } from "./canvas-time-series";
import { zoomScatterViewport } from "./scatter-viewport";

test("time series and scatter use the same anchored wheel response", () => {
  const full = [0, 1_000_000] as const;
  const factor = chartWheelZoomFactor(-80);
  const time = zoomTimeDomain(full, full, factor, 0.25);
  const scatter = zoomScatterViewport({ x: full, y: full }, { x: full, y: full }, factor, { x: 250_000, y: 250_000 });
  assert.deepEqual(scatter.x, time);
  assert.ok(Math.abs(chartWheelZoomFactor(80) * factor - 1) < 1e-12);
});

test("large wheel deltas are bounded in both directions", () => {
  assert.equal(chartWheelZoomFactor(0), 1);
  assert.equal(chartWheelZoomFactor(10000), Math.E);
  assert.equal(chartWheelZoomFactor(-10000), Math.exp(-1));
});
