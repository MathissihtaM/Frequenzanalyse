import assert from "node:assert/strict";
import test from "node:test";
import { selectScatterViewport, zoomScatterViewport } from "./scatter-viewport";

const full = { x: [0, 100] as const, y: [-50, 50] as const };
test("anchored zoom preserves cursor position and cannot escape data extent", () => {
  const zoomed = zoomScatterViewport(full, full, 0.5, { x: 20, y: 0 });
  assert.deepEqual(zoomed, { x: [10, 60], y: [-25, 25] });
  assert.deepEqual(zoomScatterViewport(zoomed, full, 100), full);
  assert.deepEqual(zoomScatterViewport(full, full, NaN), full);
});
test("rectangular selection normalizes reverse drags and rejects zero-area selections", () => {
  assert.deepEqual(selectScatterViewport(full, { x: 90, y: 40 }, { x: -10, y: -70 }), { x: [0, 90], y: [-50, 40] });
  assert.equal(selectScatterViewport(full, { x: 0, y: 0 }, { x: 0, y: 20 }), null);
});
