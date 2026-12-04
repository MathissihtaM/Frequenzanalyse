import fs from "node:fs";
import path from "node:path";

import { buildCoverageAlertHistory, evaluateCoverageDayAlert } from "@/lib/coverage/alert";
import { COVERAGE_ROLL_DAYS } from "@/lib/coverage/constants";
import { parseCoverageJsonl } from "@/lib/coverage/parse";
import { computeCellRollNdCoverage, computeRollNdCoverage } from "@/lib/coverage/roll";
import type {
  CoverageDailyRecord,
  CoverageDashboardData,
  CoverageDataSource,
} from "@/lib/coverage/types";

const COVERAGE_REL =
  "WeatherForecast/day_ahead_forecast/evaluation/runs/EXP-CELL-BESTOF/live_e2e/coverage_daily.jsonl";

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function pipelineCoveragePath(): string {
  const override = process.env.COVERAGE_DATA_PATH?.trim();
  if (override) return path.resolve(override);
  return path.join(repoRootFromWeb(), COVERAGE_REL);
}

function fixturesCoveragePath(): string {
  return path.join(process.cwd(), "fixtures/coverage/coverage_daily.jsonl");
}

function readJsonlFile(filePath: string): CoverageDailyRecord[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    return parseCoverageJsonl(fs.readFileSync(filePath, "utf8"));
  } catch {
    return [];
  }
}

export function resolveCoverageDataSource(): {
  filePath: string;
  source: CoverageDataSource;
} {
  const pipelinePath = pipelineCoveragePath();
  const pipelineRecords = readJsonlFile(pipelinePath);
  if (pipelineRecords.length > 0) {
    return { filePath: pipelinePath, source: "pipeline" };
  }
  return { filePath: fixturesCoveragePath(), source: "fixtures" };
}

export function loadCoverageRecords(): {
  records: CoverageDailyRecord[];
  source: CoverageDataSource;
  dataPath: string;
} {
  const { filePath, source } = resolveCoverageDataSource();
  const records = readJsonlFile(filePath);
  return { records, source, dataPath: filePath };
}

function collectCellKeys(records: CoverageDailyRecord[]): string[] {
  const keys = new Set<string>();
  for (const rec of records) {
    if (!rec.cells) continue;
    for (const key of Object.keys(rec.cells)) keys.add(key);
  }
  return [...keys].sort((a, b) => a.localeCompare(b));
}

export function buildCoverageDashboard(records: CoverageDailyRecord[]): CoverageDashboardData {
  const latest = records.length > 0 ? records[records.length - 1]! : null;
  const recordsUpToLatest = latest ? records : [];
  const pooledRoll3d =
    recordsUpToLatest.length >= COVERAGE_ROLL_DAYS
      ? computeRollNdCoverage(recordsUpToLatest.slice(-COVERAGE_ROLL_DAYS), COVERAGE_ROLL_DAYS)
      : recordsUpToLatest.length > 0
        ? computeRollNdCoverage(recordsUpToLatest, COVERAGE_ROLL_DAYS)
        : null;
  const cellRoll3d =
    recordsUpToLatest.length > 0
      ? computeCellRollNdCoverage(recordsUpToLatest.slice(-COVERAGE_ROLL_DAYS), COVERAGE_ROLL_DAYS)
      : {};

  const latestAlert =
    latest && recordsUpToLatest.length >= COVERAGE_ROLL_DAYS
      ? evaluateCoverageDayAlert(recordsUpToLatest, latest.deliveryDate, COVERAGE_ROLL_DAYS)
      : null;

  return {
    records,
    latest,
    pooledRoll3d,
    cellRoll3d,
    latestAlert,
    alertHistory: buildCoverageAlertHistory(records, COVERAGE_ROLL_DAYS),
    cellKeys: collectCellKeys(records),
  };
}

export function loadCoverageDashboard(): CoverageDashboardData & {
  source: CoverageDataSource;
  dataPath: string;
} {
  const { records, source, dataPath } = loadCoverageRecords();
  return { ...buildCoverageDashboard(records), source, dataPath };
}
