import assert from "node:assert/strict";
import test from "node:test";

import { normalizeScorecard } from "@/lib/scorecard/normalize";

test("normalizeScorecard tolerates missing fields", () => {
  const card = normalizeScorecard({ target_date: "2026-08-01" });
  assert.ok(card);
  assert.equal(card.targetDate, "2026-08-01");
  assert.equal(card.actualsStatus, "pending");
  assert.equal(card.zonalAsOfPct, null);
  assert.equal(card.zonalMeanSkillPct, null);
  assert.deepEqual(card.cells, []);
  assert.equal(card.national.skillPct, null);
});

test("normalizeScorecard maps T-824 cell shape", () => {
  const card = normalizeScorecard({
    target_date: "2026-07-26",
    actuals_status: "partial",
    zonal_asof_pct: 16.82,
    traffic_light: "🟢",
    national: { skill_pct: 21.73, mae_model_mw: 2622.1 },
    cells: [
      {
        cell_key: "solar/50Hertz",
        tech: "solar",
        tso: "50Hertz",
        skill_pct: 44.05,
        mae: 299.5,
        mae_da: 535.3,
        n: 16,
      },
    ],
  });
  assert.ok(card);
  assert.equal(card.cells[0]?.cellKey, "solar/50Hertz");
  assert.equal(card.cells[0]?.skillPct, 44.05);
  assert.equal(card.national.skillPct, 21.73);
});

test("normalizeScorecard maps zonal_mean_skill_pct (T-843)", () => {
  const card = normalizeScorecard({
    target_date: "2026-07-26",
    zonal_asof_pct: 16.82,
    zonal_mean_skill_pct: 13.46,
  });
  assert.ok(card);
  assert.equal(card.zonalAsOfPct, 16.82);
  assert.equal(card.zonalMeanSkillPct, 13.46);
});

test("normalizeScorecard returns null without date", () => {
  assert.equal(normalizeScorecard({}), null);
  assert.equal(normalizeScorecard(null), null);
});
