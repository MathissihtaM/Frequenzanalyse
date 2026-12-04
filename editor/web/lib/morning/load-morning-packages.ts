import fs from "node:fs";
import path from "node:path";

import {
  extractStandLine,
  extractTitle,
  isIsoDate,
  parseMorningFilename,
} from "@/lib/morning/parse";
import type {
  MorningDataSource,
  MorningListEntry,
  MorningPackage,
} from "@/lib/morning/types";

const ARCHIVE_LIMIT = 14;

function repoRootFromWeb(): string {
  return path.resolve(process.cwd(), "..");
}

function pipelineMorningDir(): string {
  const override = process.env.MORNING_DATA_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(repoRootFromWeb(), "data/ops_internal");
}

function fixturesMorningDir(): string {
  return path.join(process.cwd(), "fixtures/morning");
}

function listMorningDatesInDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((name) => parseMorningFilename(name))
    .filter((date): date is string => date !== null && isIsoDate(date))
    .sort((a, b) => b.localeCompare(a));
}

export function resolveMorningDataSource(): {
  dir: string;
  source: MorningDataSource;
} {
  const pipelineDir = pipelineMorningDir();
  const pipelineDates = listMorningDatesInDir(pipelineDir);
  if (pipelineDates.length > 0) {
    return { dir: pipelineDir, source: "pipeline" };
  }
  return { dir: fixturesMorningDir(), source: "fixtures" };
}

export function listMorningPackageDates(): string[] {
  const { dir } = resolveMorningDataSource();
  return listMorningDatesInDir(dir);
}

function readMarkdownFile(dir: string, date: string): string | null {
  const filePath = path.join(dir, `USER_MORNING_${date}.md`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

function toPackage(date: string, markdown: string): MorningPackage {
  return {
    date,
    markdown,
    stand: extractStandLine(markdown),
    title: extractTitle(markdown),
  };
}

export function loadMorningPackage(date: string): MorningPackage | null {
  if (!isIsoDate(date)) return null;
  const { dir } = resolveMorningDataSource();
  const markdown = readMarkdownFile(dir, date);
  if (!markdown) return null;
  return toPackage(date, markdown);
}

export function loadLatestMorningPackage(): MorningPackage | null {
  const dates = listMorningPackageDates();
  if (dates.length === 0) return null;
  return loadMorningPackage(dates[0]!);
}

export function loadMorningArchive(limit = ARCHIVE_LIMIT): MorningListEntry[] {
  const { dir } = resolveMorningDataSource();
  const dates = listMorningDatesInDir(dir).slice(0, limit);
  const entries: MorningListEntry[] = [];
  for (const date of dates) {
    const markdown = readMarkdownFile(dir, date);
    if (!markdown) continue;
    entries.push({
      date,
      stand: extractStandLine(markdown),
      title: extractTitle(markdown),
    });
  }
  return entries;
}

export function loadMorningIndex(): {
  latest: MorningPackage | null;
  archive: MorningListEntry[];
  source: MorningDataSource;
  dataDir: string;
} {
  const { dir, source } = resolveMorningDataSource();
  const latest = loadLatestMorningPackage();
  const archive = loadMorningArchive(ARCHIVE_LIMIT);
  return { latest, archive, source, dataDir: dir };
}
