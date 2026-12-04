import fs from "node:fs";
import path from "node:path";

import { normalizeMonthlySummary } from "@/lib/scorecard/normalize-monthly";
import type { MonthlySummary, MonthlySummaryDataSource } from "@/lib/scorecard/monthly-types";
import { resolveScorecardDataSource } from "@/lib/scorecard/load-scorecards";

const MONTHLY_FILENAME = "MONTHLY_SUMMARY.json";

function readMonthlyJson(dir: string): unknown {
  const filePath = path.join(dir, MONTHLY_FILENAME);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

export function loadMonthlySummary(): {
  summary: MonthlySummary | null;
  source: MonthlySummaryDataSource;
  dataDir: string;
} {
  const { dir, source } = resolveScorecardDataSource();
  const summary = normalizeMonthlySummary(readMonthlyJson(dir));
  return { summary, source, dataDir: dir };
}
