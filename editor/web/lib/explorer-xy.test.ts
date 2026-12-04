import assert from "node:assert/strict";
import test from "node:test";

import {
  clipFitCurveToDomains,
  clipSegmentToDomains,
  linearRegressionYOnX,
  regressionLineSegment,
} from "./explorer-xy.ts";

test("clipSegmentToDomains keeps a segment fully inside the plot", () => {
  const seg = clipSegmentToDomains({ x: 2, y: 3 }, { x: 8, y: 7 }, [0, 10], [0, 10]);
  assert.deepEqual(seg, [
    { x: 2, y: 3 },
    { x: 8, y: 7 },
  ]);
});

test("clipSegmentToDomains clips a line that would extend below and left of the axes", () => {
  const seg = clipSegmentToDomains({ x: -5, y: -10 }, { x: 20, y: 30 }, [0, 10], [0, 10]);
  assert.equal(seg.length, 2);
  for (const p of seg) {
    assert.ok(p.x >= 0 && p.x <= 10);
    assert.ok(p.y >= 0 && p.y <= 10);
  }
  assert.ok(Math.abs(seg[0].x - 1.25) < 1e-6);
  assert.ok(Math.abs(seg[0].y - 0) < 1e-6);
  assert.ok(Math.abs(seg[1].x - 7.5) < 1e-6);
  assert.ok(Math.abs(seg[1].y - 10) < 1e-6);
});

test("clipFitCurveToDomains clips a regression line to axis domains", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 2 },
    { x: 3, y: 3 },
  ];
  const reg = linearRegressionYOnX(points);
  assert.ok(reg);
  const line = regressionLineSegment(reg);
  const clipped = clipFitCurveToDomains(line, [1, 2], [1, 2]);
  assert.deepEqual(clipped, [[{ x: 1, y: 1 }, { x: 2, y: 2 }]]);
});
