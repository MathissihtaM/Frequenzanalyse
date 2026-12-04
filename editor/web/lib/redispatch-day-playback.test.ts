import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateMatchedForHour, hourBalanceBreakdown, hourBalanceMw } from "./redispatch-day-playback";
import { redispatchReportedMeanMw, type RedispatchEvent } from "./redispatch-events";

function measure(overrides: Partial<RedispatchEvent>): RedispatchEvent {
  return { begin: "2026-06-30T09:00:00Z", end: "2026-06-30T11:15:00Z", plant: "50H_WEMA_CR_PE", direction: "Wirkleistungseinspeisung reduzieren", reason: "Strombedingter Redispatch", meanMw: 37, maxMw: 50, ...overrides };
}

test("June 30 at 13:00 shows the reported 37 MW reduction, without a morning countermeasure", () => {
  const measures = [measure({}), measure({ begin: "2026-06-30T03:00:00Z", end: "2026-06-30T05:00:00Z", plant: "illwerke vkw AG", direction: "Wirkleistungseinspeisung erhöhen", meanMw: 200 })];
  assert.deepEqual(hourBalanceBreakdown(measures, "2026-06-30", 13).total, { increaseMw: 0, decreaseMw: 37, deltaMw: -37 });
  assert.equal(hourBalanceBreakdown(measures, "2026-06-30", 14).total.deltaMw, 0);
});

test("reported mean excludes missing values instead of substituting a peak", () => {
  assert.equal(redispatchReportedMeanMw(measure({ meanMw: null, maxMw: 200 })), null);
  const aggregate = aggregateMatchedForHour([{ ...measure({ meanMw: null, maxMw: 200 }), loc: { plantName: "test", lat: 51, lon: 10, matchSource: "alias" } }], "2026-06-30", 13);
  assert.equal(hourBalanceMw(aggregate).decreaseMw, 0);
});

test("unmapped plants and exchange trades remain included in reported totals", () => {
  const measures = [measure({}), measure({ plant: "Börse", direction: "Wirkleistungseinspeisung erhöhen", meanMw: 20 }), measure({ plant: "unknown-test-station-xyz", direction: "Wirkleistungseinspeisung erhöhen", meanMw: 10 })];
  const balance = hourBalanceBreakdown(measures, "2026-06-30", 13);
  assert.equal(balance.offMapTotal.increaseMw, 20);
  assert.equal(balance.unmappedTotal.increaseMw, 10);
  assert.deepEqual(balance.total, { increaseMw: 30, decreaseMw: 37, deltaMw: -7 });
});

test("daylight-saving days have 25 and 23 playable hour slots without gaps or repeats", async () => {
  const { gridDaySlotCount, gridHourSlotBounds, formatHourLabelDe, eventsOnDay, gridDayKeysBetween } = await import("./redispatch-day-playback");
  assert.equal(gridDaySlotCount("2026-06-30"), 24);
  assert.equal(gridDaySlotCount("2026-10-25"), 25);
  assert.equal(gridDaySlotCount("2026-03-29"), 23);
  // October: 02:00 MESZ (00:00 UTC) and 02:00 MEZ (01:00 UTC) are two different slots.
  assert.equal(new Date(gridHourSlotBounds("2026-10-25", 2)[0]).toISOString(), "2026-10-25T00:00:00.000Z");
  assert.equal(new Date(gridHourSlotBounds("2026-10-25", 3)[0]).toISOString(), "2026-10-25T01:00:00.000Z");
  assert.notEqual(formatHourLabelDe("2026-10-25", 2), formatHourLabelDe("2026-10-25", 3));
  assert.equal(new Date(gridHourSlotBounds("2026-10-25", 24)[1]).toISOString(), "2026-10-25T23:00:00.000Z");
  // March: the slot after 01:00 MEZ is 03:00 MESZ.
  assert.equal(new Date(gridHourSlotBounds("2026-03-29", 2)[0]).toISOString(), "2026-03-29T01:00:00.000Z");
  assert.equal(new Date(gridHourSlotBounds("2026-03-29", 22)[1]).toISOString(), "2026-03-29T22:00:00.000Z");
  // A measure in the last local hour of the long day belongs to that day only.
  const late = measure({ begin: "2026-10-25T22:30:00Z", end: "2026-10-25T22:45:00Z" });
  assert.equal(eventsOnDay([late], "2026-10-25").length, 1);
  assert.equal(eventsOnDay([late], "2026-10-26").length, 0);
  // Multi-day measures list every local day, also across the short March day.
  assert.deepEqual(gridDayKeysBetween(Date.parse("2026-03-28T22:30:00Z"), Date.parse("2026-03-30T00:30:00Z")), ["2026-03-28", "2026-03-29", "2026-03-30"]);
});
