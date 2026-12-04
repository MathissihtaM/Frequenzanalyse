import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMonthlySummaryMap,
  countGroupedEntries,
  formatScorecardMonthLabel,
  groupScorecardEntriesByMonth,
  monthKeyFromDate,
} from "@/lib/scorecard/group-by-month";
import { normalizeMonthlySummary } from "@/lib/scorecard/normalize-monthly";
import type { ScorecardListEntry } from "@/lib/scorecard/types";

function entry(date: string): ScorecardListEntry {
  return {
    date,
    zonalAsOfPct: 1,
    zonalMeanSkillPct: 2,
    trafficLight: "🟢",
    actualsStatus: "complete",
    forecastSource: "live",
  };
}

test("monthKeyFromDate extracts YYYY-MM", () => {
  assert.equal(monthKeyFromDate("2026-08-01"), "2026-08");
  assert.equal(monthKeyFromDate("2025-12-31"), "2025-12");
});

test("groupScorecardEntriesByMonth sorts months newest first and preserves day order", () => {
  const groups = groupScorecardEntriesByMonth([
    entry("2026-07-26"),
    entry("2026-08-01"),
    entry("2026-07-01"),
    entry("2026-07-15"),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.month, "2026-08");
  assert.deepEqual(groups[0]?.entries.map((e) => e.date), ["2026-08-01"]);
  assert.equal(groups[1]?.month, "2026-07");
  assert.deepEqual(groups[1]?.entries.map((e) => e.date), [
    "2026-07-26",
    "2026-07-01",
    "2026-07-15",
  ]);
});

test("countGroupedEntries matches flat list length", () => {
  const entries = [entry("2026-08-02"), entry("2026-08-01"), entry("2026-07-31")];
  const groups = groupScorecardEntriesByMonth(entries);
  assert.equal(countGroupedEntries(groups), entries.length);
});

test("buildMonthlySummaryMap indexes months for header lookup", () => {
  const summary = normalizeMonthlySummary({
    months: [{ month: "2026-07", n_days: 31, n_scored: 3, gate_c_status: "PASS" }],
  });
  assert.ok(summary);
  const map = buildMonthlySummaryMap(summary);
  assert.equal(map.get("2026-07")?.nScored, 3);
  assert.equal(map.get("2026-06"), undefined);
});

test("formatScorecardMonthLabel renders German month name", () => {
  assert.match(formatScorecardMonthLabel("2026-08"), /2026/);
  assert.match(formatScorecardMonthLabel("2026-08"), /august/i);
});
