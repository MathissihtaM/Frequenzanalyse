import assert from "node:assert/strict";
import test from "node:test";
import { eventOverlapsSlot } from "./redispatch-day-playback";
import { dayRedispatchWindow, parseRedispatchDateTime, redispatchDateTimeInput, redispatchWindowSlots, rollingRedispatchWindow } from "./redispatch-time-window";

test("rolling window covers exactly 24 elapsed hours and clips both edge slots", () => {
  const now = Date.parse("2026-11-20T12:37:42Z");
  const range = rollingRedispatchWindow(now);
  assert.equal(range.to - range.from, 24 * 3_600_000);
  assert.equal(range.to, Date.parse("2026-11-20T12:37:00Z"));
  const slots = redispatchWindowSlots(range.from, range.to);
  assert.equal(slots.length, 25);
  assert.equal(slots[0].start, range.from);
  assert.equal(slots.at(-1)!.end, range.to);
  for (let i = 1; i < slots.length; i++) assert.equal(slots[i - 1].end, slots[i].start);
  assert.ok(slots.every(slot => slot.end <= now));
});

test("a measure spanning midnight remains present in consecutive playback slots", () => {
  const slots = redispatchWindowSlots(Date.parse("2026-11-19T22:00Z"), Date.parse("2026-11-20T01:00Z"));
  const measure = { begin: "2026-11-19T22:30Z", end: "2026-11-20T00:30Z", plant: "test", direction: "erhöhen", reason: "test" };
  assert.deepEqual(slots.map(s => [s.day, s.hour]), [["2026-11-19", 23], ["2026-11-20", 0], ["2026-11-20", 1]]);
  assert.ok(slots.every(slot => eventOverlapsSlot(measure, slot.start, slot.end)));
  assert.equal(eventOverlapsSlot({ ...measure, begin: "2026-11-20T01:00Z", end: "2026-11-20T02:00Z" }, slots[2].start, slots[2].end), false);
});

test("calendar shortcuts handle DST and stop today's window at now", () => {
  const future = Date.parse("2027-01-01T00:00Z");
  for (const [day, count] of [["2026-03-29", 23], ["2026-10-25", 25]] as const) {
    const range = dayRedispatchWindow(day, future);
    assert.equal(redispatchWindowSlots(range.from, range.to).length, count);
  }
  const now = Date.parse("2026-11-20T12:37Z");
  const today = dayRedispatchWindow("2026-11-20", now);
  assert.equal(today.to, now);
  assert.equal(redispatchWindowSlots(today.from, today.to).at(-1)!.end, now);
});

test("Berlin input rejects spring gaps and resolves the repeated autumn hour explicitly", () => {
  assert.equal(parseRedispatchDateTime("2026-03-29T02:30", "from"), null);
  assert.equal(parseRedispatchDateTime("2026-10-25T02:30", "from"), Date.parse("2026-10-25T00:30Z"));
  assert.equal(parseRedispatchDateTime("2026-10-25T02:30", "to"), Date.parse("2026-10-25T01:30Z"));
  assert.equal(redispatchDateTimeInput(Date.parse("2026-11-20T12:37Z")), "2026-11-20T13:37");
  assert.equal(parseRedispatchDateTime("2026-11-20T13:37", "from"), Date.parse("2026-11-20T12:37Z"));
  assert.equal(parseRedispatchDateTime("2026-02-30T13:00", "from"), null);
  assert.deepEqual(redispatchWindowSlots(100, 100), []);
  assert.deepEqual(redispatchWindowSlots(200, 100), []);
});
