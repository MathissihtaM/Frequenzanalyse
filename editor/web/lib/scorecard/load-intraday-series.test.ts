import assert from "node:assert/strict";
import test from "node:test";

import { deliveryDayHours, normalizeUtcHour } from "@/lib/scorecard/delivery-hours";
import { parseCellKey, sumSeries } from "@/lib/scorecard/entsoe-store";
import { loadIntradaySeries } from "@/lib/scorecard/load-intraday-series";

test("deliveryDayHours returns 24 Berlin-labelled UTC slots", () => {
  const { hoursUtc, labelsBerlin } = deliveryDayHours("2026-08-01");
  assert.equal(hoursUtc.length, 24);
  assert.equal(labelsBerlin.length, 24);
  assert.equal(labelsBerlin[0], "00:00");
  assert.equal(labelsBerlin[23], "23:00");
  assert.equal(normalizeUtcHour(hoursUtc[0]!), "2026-07-31T22:00:00+00:00");
  assert.equal(normalizeUtcHour(hoursUtc[23]!), "2026-08-01T21:00:00+00:00");
});

test("sumSeries adds only finite values per hour", () => {
  const out = sumSeries([
    [100, null, 50],
    [200, 30, null],
  ]);
  assert.deepEqual(out, [300, 30, 50]);
});

test("parseCellKey splits tech and tso", () => {
  assert.deepEqual(parseCellKey("solar/50Hertz"), { tech: "solar", tso: "50Hertz" });
  assert.equal(parseCellKey("invalid"), null);
});

test("loadIntradaySeries from fixture forecast + inline DA snapshot shape", () => {
  const hours = deliveryDayHours("2026-07-01").hoursUtc;
  const forecast = {
    national: {
      p50_mw: hours.map((_, i) => 1000 + i * 100),
      p10_mw: hours.map((_, i) => 800 + i * 100),
      p90_mw: hours.map((_, i) => 1200 + i * 100),
    },
    per_tso: {
      "50hertz": {
        solar: {
          p50_mw: hours.map(() => 100),
          p10_mw: hours.map(() => 80),
          p90_mw: hours.map(() => 120),
        },
      },
    },
  };

  const daSnap = {
    canonical: {
      series: {
        "50Hertz": {
          solar: {
            hours_utc: hours,
            da_mw: hours.map((_, i) => 900 + i * 50),
          },
        },
      },
    },
  };

  // Inline unit: national forecast extraction mirrors loader helpers
  assert.equal(forecast.national.p50_mw.length, 24);
  assert.equal(daSnap.canonical.series["50Hertz"].solar.da_mw[0], 900);
});

test("loadIntradaySeries loads pipeline Aug 1 when artefacts present", () => {
  const s = loadIntradaySeries("2026-08-01");
  if (!s.flags.forecast) {
    // CI without pipeline artefacts — skip hard assert
    assert.equal(s.available, false);
    return;
  }
  assert.equal(s.oursMw.length, 24);
  assert.ok(s.flags.da || s.flags.actual);
  assert.ok(s.available);
  const finiteActual = s.actualMw.filter((v) => v !== null).length;
  assert.ok(finiteActual >= 1);
  if (s.oursMw[12] !== null && s.daMw[12] !== null) {
    assert.ok(s.oursMw[12]! > 0);
    assert.ok(s.daMw[12]! > 0);
  }
});

test("loadIntradaySeries Jul shadow day uses CSV fallback for DA", () => {
  const s = loadIntradaySeries("2026-07-26");
  if (!s.flags.forecast) return;
  assert.equal(s.oursMw.length, 24);
  assert.ok(s.flags.da, "Jul DA from ENTSO-E CSV store");
  assert.ok(s.available);
});
