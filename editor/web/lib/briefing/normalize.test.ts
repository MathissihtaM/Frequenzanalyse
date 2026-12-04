import assert from "node:assert/strict";
import test from "node:test";

import { normalizeBriefing } from "@/lib/briefing/normalize";

test("normalizeBriefing tolerates minimal shape", () => {
  const doc = normalizeBriefing({ target_date: "2026-08-02" });
  assert.ok(doc);
  assert.equal(doc.targetDate, "2026-08-02");
  assert.equal(doc.gestern.available, false);
  assert.equal(doc.heute.available, false);
});

test("normalizeBriefing maps T-849 blocks", () => {
  const doc = normalizeBriefing({
    target_date: "2026-08-02",
    ampel: { traffic_light: "🔴", line: "test line" },
    gestern: {
      available: true,
      date: "2026-08-01",
      status: "partial",
      zonal_asof_pct: -5.3,
      zonal_mean_skill_pct: -2.1,
      top_cells: [{ cell_key: "solar/50Hertz", skill_pct: 6.25 }],
      flop_cells: [],
    },
    heute: {
      available: true,
      date: "2026-08-02",
      status: "ok",
      p50_gwh: 572.9,
      peak_hour_utc: 13,
      peak_p50_mw: 53957,
      delta_vs_da_pct: 1.3,
    },
  });
  assert.ok(doc);
  assert.equal(doc.ampel.trafficLight, "🔴");
  assert.equal(doc.gestern.zonalMeanSkillPct, -2.1);
  assert.equal(doc.heute.p50Gwh, 572.9);
  assert.equal(doc.heute.peakHourUtc, 13);
});

test("normalizeBriefing returns null without date", () => {
  assert.equal(normalizeBriefing({}), null);
  assert.equal(normalizeBriefing(null), null);
});
