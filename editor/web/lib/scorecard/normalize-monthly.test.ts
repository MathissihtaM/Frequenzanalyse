import { operationText } from "@/lib/i18n/operations";
import assert from "node:assert/strict";
import test from "node:test";

import { loadMonthlySummary } from "@/lib/scorecard/load-monthly-summary";
import { gateCTooltip, normalizeMonthlySummary } from "@/lib/scorecard/normalize-monthly";

const FIXTURE_MONTH = {
  month: "2026-05",
  n_days: 31,
  n_scored: 31,
  mean_zonal_asof_pct: -2.06,
  mean_zonal_mean_pct: -1.93,
  mean_national_skill_pct: -1.88,
  best_day: { date: "2026-05-19", zonal_asof_pct: 10.21 },
  worst_day: { date: "2026-05-28", zonal_asof_pct: -23.73 },
  gate_c_status: "FAIL (1c+1z)",
  worst_cell_monthly: { cell_key: "solar/TransnetBW", mean_skill_pct: -21.73 },
};

test("normalizeMonthlySummary maps T-965 month shape", () => {
  const summary = normalizeMonthlySummary({
    task: "T-965",
    months: [FIXTURE_MONTH],
  });
  assert.ok(summary);
  assert.equal(summary.months.length, 1);
  const row = summary.months[0]!;
  assert.equal(row.month, "2026-05");
  assert.equal(row.meanNationalSkillPct, -1.88);
  assert.equal(row.meanZonalAsOfPct, -2.06);
  assert.equal(row.bestDay.date, "2026-05-19");
  assert.equal(row.gateCPass, false);
  assert.deepEqual(row.gateCViolations, { cells: 1, zonal: 1 });
});

test("normalizeMonthlySummary flags historical_replay and incomplete months", () => {
  const summary = normalizeMonthlySummary({
    months: [
      { month: "2025-03", n_days: 31, n_scored: 31, gate_c_status: "PASS" },
      { month: "2026-08", n_days: 2, n_scored: 1, gate_c_status: "FAIL (3c+1z)" },
    ],
  });
  assert.ok(summary);
  const y2025 = summary.months.find((m) => m.month === "2025-03");
  const aug = summary.months.find((m) => m.month === "2026-08");
  assert.ok(y2025?.isHistoricalReplay);
  assert.equal(y2025?.isIncomplete, false);
  assert.ok(aug?.isIncomplete);
  assert.equal(aug?.gateCPass, false);
});

test("gateCTooltip describes FAIL violations", () => {
  const summary = normalizeMonthlySummary({ months: [FIXTURE_MONTH] });
  const row = summary!.months[0]!;
  const tip = gateCTooltip(row);
  assert.ok(tip.startsWith(operationText("gateCFailTooltip")));
  assert.match(tip, /Zell-Verletzung/);
  assert.match(tip, /Zonal-Verletzung/);
  assert.match(tip, /solar\/TransnetBW/);
});

test("loadMonthlySummary reads fixtures when pipeline absent", () => {
  const prev = process.env.SCORECARD_DATA_DIR;
  process.env.SCORECARD_DATA_DIR = "/nonexistent/scorecards";
  try {
    const { summary, source } = loadMonthlySummary();
    assert.ok(summary);
    assert.equal(source, "fixtures");
    assert.ok(summary.months.length >= 20);
    const may = summary.months.find((m) => m.month === "2026-05");
    assert.ok(may);
    assert.equal(may.meanNationalSkillPct, -1.88);
    assert.equal(may.bestDay.date, "2026-05-19");
  } finally {
    if (prev === undefined) delete process.env.SCORECARD_DATA_DIR;
    else process.env.SCORECARD_DATA_DIR = prev;
  }
});
