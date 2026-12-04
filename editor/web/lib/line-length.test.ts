import assert from "node:assert/strict";
import test from "node:test";
import { lineLengthMeters } from "./line-length";

test("uses the complete route, not the straight distance between endpoints", () => {
  const meters = lineLengthMeters({ type: "LineString", coordinates: [[0, 0], [1, 0], [0, 0]] })!;
  assert.ok(Math.abs(meters - 222390.16) < 1);
});

test("sums separate parts without connecting their endpoints; ignores altitude", () => {
  const meters = lineLengthMeters({ type: "MultiLineString", coordinates: [
    [[0, 0, 0], [1, 0, 100]], [[100, 0], [101, 0]],
  ] })!;
  assert.ok(Math.abs(meters - 222390.16) < 1);
});

test("handles dateline crossings and latitude-dependent distances", () => {
  const dateLine = lineLengthMeters({ type: "LineString", coordinates: [[179.9, 0], [-179.9, 0]] })!;
  assert.ok(Math.abs(dateLine - 22239.016) < 1);
  const north = lineLengthMeters({ type: "LineString", coordinates: [[0, 60], [1, 60]] })!;
  assert.ok(north > 55000 && north < 56000);
});

test("rejects missing, non-line and invalid geometry instead of reporting partial length", () => {
  assert.equal(lineLengthMeters(null), null);
  assert.equal(lineLengthMeters({ type: "Point", coordinates: [0, 0] }), null);
  assert.equal(lineLengthMeters({ type: "LineString", coordinates: [] }), null);
  assert.equal(lineLengthMeters({ type: "MultiLineString", coordinates: [[[0, 0], [1, 0]], [[0, 91], [1, 0]]] }), null);
});
