import assert from "node:assert/strict";
import test from "node:test";
import { dashboardAvailability, dashboardSource, dashboardAlignedSeries } from "./dashboard-completeness";

const H = 3_600_000, Q = H / 4;
const points = (end: number) => Array.from({ length: end / Q + 1 }, (_, i) => ({ t: i * Q, v: i }));

test("latest common time respects internal gaps and never carries a quarter-hour observation forward", () => {
  const series = new Map([["a", points(10 * H)], ["b", points(10 * H).filter(p => p.t !== 10 * H)]]);
  assert.equal(dashboardAvailability(series, ["a", "b"], 10 * H).at, 10 * H - Q);
  assert.equal(dashboardSource(series, "b").at(10 * H), null);
});

test("one continuous outage must exceed five whole hours before its source is omitted", () => {
  const series = new Map([["a", points(10 * H)], ["b", points(4 * H)]]);
  const exact = dashboardAvailability(series, ["a", "b"], 9 * H + Q);
  assert.deepEqual(exact.excluded, []);
  assert.equal(exact.at, 4 * H);
  const later = dashboardAvailability(series, ["a", "b"], 9 * H + 2 * Q);
  assert.deepEqual(later.excluded, ["b"]);
  assert.equal(later.at, 9 * H + 2 * Q);
});

test("two long outages keep the last point where every source was present", () => {
  const series = new Map([["a", points(10 * H)], ["b", points(4 * H)], ["c", points(3 * H)]]);
  const result = dashboardAvailability(series, ["a", "b", "c"], 10 * H);
  assert.deepEqual(result.excluded, []);
  assert.equal(result.at, 3 * H);
});

test("all sources missing the same tail do not count as a single source exception", () => {
  const series = new Map([["a", points(3 * H)], ["b", points(3 * H)]]);
  assert.deepEqual(dashboardAvailability(series, ["a", "b"], 10 * H).excluded, []);
});

test("native hourly data may cover an hour but never the next hour", () => {
  const series = new Map([["hourly", [{ t: 0, v: 1 }, { t: H, v: 2 }]]]);
  const source = dashboardSource(series, "hourly");
  assert.equal(source.at(H + 3 * Q)?.v, 2);
  assert.equal(source.at(2 * H), null);
});

test("chart series retain the identical common quarter hours, including real zero values", () => {
  const series = new Map([["a", points(H)], ["b", points(H).filter(p => p.t !== Q)]]);
  const result = dashboardAlignedSeries(series, ["a", "b"], 0, H, H);
  assert.deepEqual(result.series.get("a")?.map(p => p.t), [0, 2 * Q, 3 * Q]);
  assert.deepEqual(result.series.get("b")?.map(p => p.t), [0, 2 * Q, 3 * Q]);
  assert.equal(result.series.get("a")?.[0].v, 0);
});

test("a failed source with no samples remains missing, never becomes measured zero", () => {
  const series = new Map([["a", points(H)], ["failed", []]]);
  const result = dashboardAlignedSeries(series, ["a", "failed"], 0, H, H);
  assert.deepEqual(result.excluded, []);
  assert.deepEqual(result.series.get("a"), []);
  assert.deepEqual(result.series.get("failed"), []);
});

test("the long-outage exception preserves historical samples and does not relax short historical gaps", () => {
  const series = new Map([["a", points(10 * H)], ["b", points(4 * H)]]);
  const result = dashboardAlignedSeries(series, ["a", "b"], 0, 10 * H + Q, 10 * H);
  assert.ok(result.series.get("b")?.some(p => p.t === 4 * H));
  assert.ok(!result.series.get("a")?.some(p => p.t === 5 * H));
  assert.ok(result.series.get("a")?.some(p => p.t === 10 * H));
});
