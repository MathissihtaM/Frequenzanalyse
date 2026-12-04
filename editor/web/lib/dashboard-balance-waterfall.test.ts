import assert from "node:assert/strict";
import test from "node:test";
import { dashboardBalanceWaterfall } from "./dashboard-balance-waterfall";
import type { OverviewNow } from "./dashboard-overview";

const balance: OverviewNow["balance"] = {
  at: 1, generationMw: 52_000, netImportMw: 7_000, storageMw: 2_000,
  loadMw: 60_000, coverageMw: 57_000, differenceMw: 3_000, residualLoadMw: 40_000, excluded: [],
};

test("waterfall adds imports, removes charging, and shows the measured discrepancy", () => {
  const { steps } = dashboardBalanceWaterfall(balance);
  assert.deepEqual(steps.map(({ id, start, end }) => [id, start, end]), [
    ["generation", 0, 52_000], ["import", 52_000, 59_000],
    ["storage", 59_000, 57_000], ["difference", 57_000, 60_000], ["load", 0, 60_000],
  ]);
});

test("exports and a negative difference shorten the accumulated bar", () => {
  const { steps } = dashboardBalanceWaterfall({ ...balance, netImportMw: -7_000, loadMw: 40_000, differenceMw: -3_000 });
  assert.equal(steps[1].id, "export");
  assert.equal(steps[1].end, 45_000);
  assert.equal(steps[3].end, 40_000);
});

test("missing inputs do not become zero or invent a position for later contributions", () => {
  const { steps } = dashboardBalanceWaterfall({ ...balance, generationMw: null, differenceMw: null });
  assert.equal(steps[0].end, null);
  assert.equal(steps[1].mw, 7_000);
  assert.equal(steps[1].start, null);
  assert.equal(steps[2].end, null);
  assert.equal(steps.at(-1)?.end, 60_000, "reported load remains independent");
});

test("zero charging stays a real zero, and tiny rounding differences do not add a row", () => {
  const { steps } = dashboardBalanceWaterfall({ ...balance, storageMw: 0, differenceMw: 10 });
  assert.equal(steps[2].end, 59_000);
  assert.ok(!steps.some(step => step.id === "difference"));
});
