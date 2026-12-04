import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildCoverageAlertHistory,
  cellCoverageAlertLevel,
  coverageAlertLevel,
  evaluateCoverageDayAlert,
} from "@/lib/coverage/alert";
import { parseCoverageJsonl } from "@/lib/coverage/parse";
import {
  buildCoverageDashboard,
  loadCoverageRecords,
  resolveCoverageDataSource,
} from "@/lib/coverage/load-coverage";
import { computeCellRollNdCoverage, computeRollNdCoverage } from "@/lib/coverage/roll";

const FIXTURE_JSONL = `{"delivery_date":"2026-07-01","coverage_pct":90.0,"n_inside":90,"n_scorable":100,"cells_scored":2,"forecast_source":"shadow","cells":{"solar/50Hertz":{"n_inside":10,"n_scorable":10,"coverage_pct":100.0},"wind_onshore/50Hertz":{"n_inside":80,"n_scorable":90,"coverage_pct":88.9}}}
{"delivery_date":"2026-07-02","coverage_pct":70.0,"n_inside":70,"n_scorable":100,"cells_scored":2,"forecast_source":"shadow","cells":{"solar/50Hertz":{"n_inside":5,"n_scorable":10,"coverage_pct":50.0},"wind_onshore/50Hertz":{"n_inside":65,"n_scorable":90,"coverage_pct":72.2}}}
{"delivery_date":"2026-07-03","coverage_pct":60.0,"n_inside":60,"n_scorable":100,"cells_scored":2,"forecast_source":"shadow","cells":{"solar/50Hertz":{"n_inside":4,"n_scorable":10,"coverage_pct":40.0},"wind_onshore/50Hertz":{"n_inside":56,"n_scorable":90,"coverage_pct":62.2}}}`;

test("parseCoverageJsonl parses JSONL rows with cells", () => {
  const records = parseCoverageJsonl(FIXTURE_JSONL);
  assert.equal(records.length, 3);
  assert.equal(records[0]!.deliveryDate, "2026-07-01");
  assert.equal(records[0]!.coveragePct, 90);
  assert.equal(records[0]!.cells?.["solar/50Hertz"]?.nScorable, 10);
  assert.equal(records[2]!.nInside, 60);
});

test("computeRollNdCoverage pools n_inside/n_scorable over window", () => {
  const records = parseCoverageJsonl(FIXTURE_JSONL);
  const roll = computeRollNdCoverage(records, 3);
  assert.equal(roll.nDaysAvailable, 3);
  assert.equal(roll.nInside, 90 + 70 + 60);
  assert.equal(roll.nScorable, 300);
  assert.equal(roll.coveragePct, 73.3);
  assert.deepEqual(roll.deliveryDates, ["2026-07-01", "2026-07-02", "2026-07-03"]);
});

test("coverage and cell alert thresholds match T-915/T-956", () => {
  assert.equal(coverageAlertLevel(84.9), "warn");
  assert.equal(coverageAlertLevel(79.9), "critical");
  assert.equal(coverageAlertLevel(85.0), null);
  assert.equal(cellCoverageAlertLevel(79.9), "warn");
  assert.equal(cellCoverageAlertLevel(74.9), "critical");
  assert.equal(cellCoverageAlertLevel(80.0), null);
});

test("computeCellRollNdCoverage aggregates per cell over roll window", () => {
  const records = parseCoverageJsonl(FIXTURE_JSONL);
  const cellRoll = computeCellRollNdCoverage(records, 3);
  assert.ok(cellRoll["solar/50Hertz"]);
  assert.equal(cellRoll["solar/50Hertz"]!.nInside, 10 + 5 + 4);
  assert.equal(cellRoll["solar/50Hertz"]!.nScorable, 30);
  assert.equal(cellRoll["solar/50Hertz"]!.roll3dCoveragePct, 63.3);
  assert.equal(cellRoll["wind_onshore/50Hertz"]!.roll3dCoveragePct, 74.4);
  assert.equal(cellRoll["wind_onshore/50Hertz"]!.level, "critical");
});

test("evaluateCoverageDayAlert returns null during warmup and alerts after", () => {
  const records = parseCoverageJsonl(FIXTURE_JSONL);
  assert.equal(evaluateCoverageDayAlert(records.slice(0, 2), "2026-07-02"), null);
  const alert = evaluateCoverageDayAlert(records, "2026-07-03");
  assert.ok(alert);
  assert.equal(alert!.level, "critical");
  assert.ok(alert!.roll3dCoveragePct !== null && alert!.roll3dCoveragePct < 80);
});

test("resolveCoverageDataSource falls back to fixtures when pipeline missing", () => {
  const prev = process.env.COVERAGE_DATA_PATH;
  const emptyFile = path.join(os.tmpdir(), `coverage-empty-${Date.now()}.jsonl`);
  fs.writeFileSync(emptyFile, "");
  process.env.COVERAGE_DATA_PATH = emptyFile;
  try {
    const { source, filePath } = resolveCoverageDataSource();
    assert.equal(source, "fixtures");
    assert.ok(filePath.endsWith(path.join("fixtures", "coverage", "coverage_daily.jsonl")));
  } finally {
    if (prev === undefined) delete process.env.COVERAGE_DATA_PATH;
    else process.env.COVERAGE_DATA_PATH = prev;
    fs.rmSync(emptyFile, { force: true });
  }
});

test("loadCoverageRecords and buildCoverageDashboard use fixture data", () => {
  const prev = process.env.COVERAGE_DATA_PATH;
  const emptyFile = path.join(os.tmpdir(), `coverage-empty-${Date.now()}.jsonl`);
  fs.writeFileSync(emptyFile, "");
  process.env.COVERAGE_DATA_PATH = emptyFile;
  try {
    const { records, source } = loadCoverageRecords();
    assert.equal(source, "fixtures");
    assert.ok(records.length >= 25, `expected ~30 fixture rows, got ${records.length}`);

    const dashboard = buildCoverageDashboard(records);
    assert.ok(dashboard.latest);
    assert.ok(dashboard.cellKeys.length >= 10);
    assert.ok(dashboard.alertHistory.length >= 1);
    assert.ok(buildCoverageAlertHistory(records).length >= dashboard.alertHistory.length - 1);
  } finally {
    if (prev === undefined) delete process.env.COVERAGE_DATA_PATH;
    else process.env.COVERAGE_DATA_PATH = prev;
    fs.rmSync(emptyFile, { force: true });
  }
});
