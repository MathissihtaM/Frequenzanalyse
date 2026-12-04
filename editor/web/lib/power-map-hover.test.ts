import assert from "node:assert/strict";
import { test } from "node:test";
import { createPowerMapHover } from "./power-map-hover.ts";

test("multiple pointer events use one combined hit test at the newest position", () => {
  let callback: FrameRequestCallback | undefined;
  const queries: unknown[] = [], cursors: string[] = [];
  let schedules = 0;
  const hover = createPowerMapHover({ isMoving: () => false,
    hasFeature: point => { queries.push(point); return true; },
    setCursor: cursor => cursors.push(cursor),
    schedule: next => { schedules++; callback = next; return schedules; }, cancel: () => {} });
  for (let x = 0; x < 20; x++) hover.move({ x, y: 10 });
  assert.equal(schedules, 1);
  assert.deepEqual(queries, []);
  callback!(0);
  assert.deepEqual(queries, [{ x: 19, y: 10 }]);
  assert.deepEqual(cursors, ["pointer"]);
});

test("dragging and zooming suppress queries, including already queued frames", () => {
  let moving = false, callback: FrameRequestCallback | undefined, queries = 0;
  const cancelled: number[] = [], cursors: string[] = [];
  const hover = createPowerMapHover({ isMoving: () => moving, hasFeature: () => { queries++; return true; },
    setCursor: cursor => cursors.push(cursor), schedule: next => { callback = next; return 1; }, cancel: id => cancelled.push(id) });
  hover.move({ x: 1, y: 1 });
  moving = true;
  hover.move({ x: 2, y: 2 });
  assert.deepEqual(cancelled, [1]);
  callback!(0);
  assert.equal(queries, 0);
  assert.equal(cursors.at(-1), "");
  moving = false;
  hover.move({ x: 3, y: 3 }); callback!(0);
  assert.equal(queries, 1);
});

test("movement start, pointer leave and disposal cancel pending hits and clear the cursor", () => {
  let callback: FrameRequestCallback | undefined, queries = 0;
  const hover = createPowerMapHover({ isMoving: () => false, hasFeature: () => { queries++; return false; },
    setCursor: cursor => assert.equal(cursor, ""), schedule: next => { callback = next; return 7; }, cancel: id => assert.equal(id, 7) });
  hover.move({ x: 1, y: 1 }); hover.clear(); callback!(0);
  assert.equal(queries, 0);
});
