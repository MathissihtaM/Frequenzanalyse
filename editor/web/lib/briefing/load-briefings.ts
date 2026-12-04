import fs from "node:fs";
import path from "node:path";

import { normalizeBriefing, toListEntry } from "@/lib/briefing/normalize";
import type {
  BriefingDataSource,
  BriefingListEntry,
  MorningBriefing,
} from "@/lib/briefing/types";

const BRIEFING_REL =
  "WeatherForecast/day_ahead_forecast/evaluation/runs/EXP-CELL-BESTOF/briefings";

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function pipelineBriefingsDir(): string {
  const override = process.env.BRIEFING_DATA_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(repoRootFromWeb(), BRIEFING_REL);
}

function fixturesBriefingsDir(): string {
  return path.join(process.cwd(), "fixtures/briefings");
}

function listJsonDatesInDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .map((name) => name.replace(/\.json$/, ""))
    .sort((a, b) => b.localeCompare(a));
}

export function resolveBriefingDataSource(): {
  dir: string;
  source: BriefingDataSource;
} {
  const pipelineDir = pipelineBriefingsDir();
  const pipelineDates = listJsonDatesInDir(pipelineDir);
  if (pipelineDates.length > 0) {
    return { dir: pipelineDir, source: "pipeline" };
  }
  const fixturesDir = fixturesBriefingsDir();
  return { dir: fixturesDir, source: "fixtures" };
}

export function listBriefingDates(): string[] {
  const { dir } = resolveBriefingDataSource();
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

export function loadBriefing(date: string): MorningBriefing | null {
  const { dir } = resolveBriefingDataSource();
  const raw = readRawJson(dir, date);
  return normalizeBriefing(raw, date);
}

export function loadBriefingList(): {
  entries: BriefingListEntry[];
  source: BriefingDataSource;
  dataDir: string;
} {
  const { dir, source } = resolveBriefingDataSource();
  const dates = listJsonDatesInDir(dir);
  const entries: BriefingListEntry[] = [];
  for (const date of dates) {
    const briefing = normalizeBriefing(readRawJson(dir, date), date);
    if (briefing) entries.push(toListEntry(briefing));
  }
  return { entries, source, dataDir: dir };
}
