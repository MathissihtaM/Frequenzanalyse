import fs from "node:fs";
import path from "node:path";

import { normalizeScorecard, toListEntry } from "@/lib/scorecard/normalize";
import type {
  DailyScorecard,
  ScorecardDataSource,
  ScorecardListEntry,
} from "@/lib/scorecard/types";

const SCORECARD_REL =
  "WeatherForecast/day_ahead_forecast/evaluation/runs/EXP-CELL-BESTOF/scorecards";

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function pipelineScorecardsDir(): string {
  const override = process.env.SCORECARD_DATA_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(repoRootFromWeb(), SCORECARD_REL);
}

function fixturesScorecardsDir(): string {
  return path.join(process.cwd(), "fixtures/scorecards");
}

function listJsonDatesInDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .map((name) => name.replace(/\.json$/, ""))
    .sort((a, b) => b.localeCompare(a));
}

export function resolveScorecardDataSource(): {
  dir: string;
  source: ScorecardDataSource;
} {
  const pipelineDir = pipelineScorecardsDir();
  const pipelineDates = listJsonDatesInDir(pipelineDir);
  if (pipelineDates.length > 0) {
    return { dir: pipelineDir, source: "pipeline" };
  }
  const fixturesDir = fixturesScorecardsDir();
  return { dir: fixturesDir, source: "fixtures" };
}

export function listScorecardDates(): string[] {
  const { dir } = resolveScorecardDataSource();
  return listJsonDatesInDir(dir);
}

function readRawJson(dir: string, date: string): unknown {
  const filePath = path.join(dir, `${date}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

export function loadScorecard(date: string): DailyScorecard | null {
  const { dir } = resolveScorecardDataSource();
  const raw = readRawJson(dir, date);
  return normalizeScorecard(raw, date);
}

export function loadScorecardList(): {
  entries: ScorecardListEntry[];
  source: ScorecardDataSource;
  dataDir: string;
} {
  const { dir, source } = resolveScorecardDataSource();
  const dates = listJsonDatesInDir(dir);
  const entries: ScorecardListEntry[] = [];
  for (const date of dates) {
    const card = normalizeScorecard(readRawJson(dir, date), date);
    if (card) entries.push(toListEntry(card));
  }
  return { entries, source, dataDir: dir };
}

export function loadRollingSeries(maxDays = 14): { date: string; zonalAsOfPct: number | null }[] {
  const { dir } = resolveScorecardDataSource();
  const dates = listJsonDatesInDir(dir).slice(0, maxDays).reverse();
  return dates.map((date) => {
    const card = normalizeScorecard(readRawJson(dir, date), date);
    return { date, zonalAsOfPct: card?.zonalAsOfPct ?? null };
  });
}
