import test from "node:test";
import assert from "node:assert/strict";
import { currentFlowsFromBundle } from "./europe-flow-bundle";

const now = Date.parse("2026-11-11T14:15:00Z");
const source = {
  schemaVersion: 1, generatedAt: new Date(now).toISOString(), scope: "europe",
  referenceMode: "latest_per_border", updatedAt: new Date(now - 60_000).toISOString(),
  missingBorders: [], warnings: [],
  borders: [
    { a: "DE_LU", b: "FR", exportAB: 20, importAB: 50, netFlowAB: -50, valueAt: new Date(now - 900_000).toISOString() },
    { a: "DE_LU", b: "AT", exportAB: 0, importAB: 0, netFlowAB: 0, valueAt: new Date(now).toISOString() },
    { a: "DE_LU", b: "CH", exportAB: 200, importAB: 0, netFlowAB: 200, valueAt: new Date(now - 2 * 3_600_000).toISOString() },
  ],
};

test("compact flows preserve direction, zero values and measurement time", () => {
  const result = currentFlowsFromBundle(source, now)!;
  assert.equal(result.borders.length, 3);
  assert.deepEqual(result.zoneTotals.DE_LU, { exportTotal: 200, importTotal: 50 });
  assert.deepEqual(result.zoneTotals.FR, { exportTotal: 50, importTotal: 0 });
  assert.equal(result.valueAt, source.borders[1].valueAt);
  assert.equal(result.updatedAt, source.updatedAt);
});

test("a stored border ages out on the client and its flow disappears from totals", () => {
  const result = currentFlowsFromBundle(source, now + 1_000)!;
  assert.equal(result.borders.length, 2);
  assert.deepEqual(result.missingBorders, ["DE_LU|CH"]);
  assert.deepEqual(result.zoneTotals.DE_LU, { exportTotal: 0, importTotal: 50 });
  assert.equal(result.zoneTotals.CH, undefined);
});

test("expired, invalid and future-only inputs cannot become live arrows", () => {
  assert.equal(currentFlowsFromBundle(source, now + 21 * 60_000), null);
  assert.equal(currentFlowsFromBundle({ ...source, borders: [{ ...source.borders[0], netFlowAB: null }] }, now), null);
  assert.equal(currentFlowsFromBundle({ ...source, borders: [{ ...source.borders[0], valueAt: new Date(now + 900_000).toISOString() }] }, now)?.borders.length, 0);
});
