import assert from "node:assert/strict";
import test from "node:test";

import { buildComparisonHours, computeComparisonMetric } from "./forecast-comparison";

test("uses national ISO timestamps rather than HH:MM per-TSO labels", () => {
  const rows = buildComparisonHours(
    [{ hour_utc: "01:00", solar_p50: 110 }],
    [{ timestamp: "2026-07-13T01:00:00+00:00" }],
    "2026-07-13",
    "solar_p50",
    { "2026-07-13T01:00:00.000Z": 120 },
    { "2026-07-13T01:00:00.000Z": 100 },
  );

  assert.deepEqual(rows, [
    {
      hourUtc: "2026-07-13T01:00:00.000Z",
      model: 110,
      tsoDayAhead: 120,
      actual: 100,
    },
  ]);
});

test("computes MAE and skill from complete three-way observations only", () => {
  const metric = computeComparisonMetric([
    { hourUtc: "2026-07-13T00:00:00.000Z", model: 110, tsoDayAhead: 120, actual: 100 },
    { hourUtc: "2026-07-13T01:00:00.000Z", model: 80, tsoDayAhead: 70, actual: 100 },
    { hourUtc: "2026-07-13T02:00:00.000Z", model: 100, tsoDayAhead: null, actual: 100 },
  ]);

  assert.equal(metric.samples, 2);
  assert.equal(metric.modelMae, 15);
  assert.equal(metric.tsoMae, 25);
  assert.equal(metric.skill, 0.4);
  assert.equal(metric.modelAbsGwh, 0.03);
  assert.equal(metric.tsoAbsGwh, 0.05);
  assert.ok(Math.abs(metric.excessGwh! + 0.02) < 1e-12);
  assert.equal(metric.gwhSkill, 0.4);
});

test("reports unavailable metrics when no complete comparison exists", () => {
  assert.deepEqual(
    computeComparisonMetric([
      { hourUtc: "2026-07-13T00:00:00.000Z", model: 100, tsoDayAhead: 90, actual: null },
    ]),
    { samples: 0, modelMae: null, tsoMae: null, skill: null,
      modelAbsGwh: null, tsoAbsGwh: null, excessGwh: null, gwhSkill: null },
  );
});
