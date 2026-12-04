import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildBorderFlowMaximaPreview } from "../scripts/border-flow-maxima-preview";
import { borderFlowMaximaFixture } from "./border-flow-maxima-fixture";
import { BorderFlowsMap } from "../figures/BorderFlowsMap";
import { FLOW_BAR_ZONE_CODES } from "./border-flow-zone-policy";
import history from "./border-flow-observed-peaks.json";

test("Luxembourg never gets an independent bar pair", () => {
  assert.ok(!FLOW_BAR_ZONE_CODES.some(zone => String(zone) === "LU"));
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, borderFlowMaximaFixture("zone", "LU", false, { w: 655, h: 560 })));
  assert.equal(/data-flow-bar-zone="LU"/.test(html), false);
});

test("stress values retain different measured country and directional peaks", () => {
  const forward = borderFlowMaximaFixture("europe");
  const reverse = borderFlowMaximaFixture("europe", "DE_LU", true);
  assert.ok(new Set(forward.europeBorders!.map(b => b.exportAB)).size > 50,
    "connections must not share an arbitrary maximum MW value");
  assert.notEqual(forward.zoneTotals!.FR!.exportTotal, forward.zoneTotals!.NL!.exportTotal);
  assert.notEqual(forward.zoneTotals!.NL!.exportTotal, forward.zoneTotals!.NL!.importTotal);
  for (const b of forward.europeBorders!) {
    const row = history.edges[`${b.a}|${b.b}` as keyof typeof history.edges];
    assert.equal(b.exportAB, row.forward!.mw);
  }
  for (const b of reverse.europeBorders!) {
    const row = history.edges[`${b.a}|${b.b}` as keyof typeof history.edges];
    assert.equal(b.importAB, row.reverse!.mw);
  }
});

test("independent maxima stay clear in both directions, including hover, labels and narrow maps", () => {
  const out = path.resolve(__dirname, "../../.performance-data/flow-maxima-tests");
  const reports = buildBorderFlowMaximaPreview(out);
  assert.equal(reports.length, (FLOW_BAR_ZONE_CODES.length + 7) * 2);
  for (const report of reports) {
    assert.equal(report.conflicts.length, 0, `${report.id}: arrow versus maximum bar`);
    assert.equal(report.labelConflicts.length, 0, `${report.id}: arrow versus label`);
    assert.equal(report.barConflicts.length, 0, `${report.id}: overlapping bar groups`);
    const data = JSON.parse(fs.readFileSync(path.join(out, report.id + ".json"), "utf8"));
    if (report.id.startsWith("europe")) {
      assert.deepEqual(data.bars.filter((bar: { state: string }) => bar.state === "missing")
        .map((bar: { zone: string }) => bar.zone).sort(),
      ["CY", "MD", "XK"].flatMap(zone => [zone, zone]).sort(),
      "data gaps must remain visible and distinct from measured zero");
    }
    assert.deepEqual(report.zones, report.expectedZones, `${report.id}: all zones represented`);
    assert.deepEqual(report.foreignZones, [], `${report.id}: bars on another zone`);
    assert.deepEqual(report.labelledZones, report.zones, `${report.id}: each zone needs a visible label`);
    assert.deepEqual(report.outsideBars, [], `${report.id}: bodies must be inside their own zone`);
    assert.deepEqual(report.outsideArrowEnds, [], `${report.id}: arrow endpoints must be on land`);
    assert.ok(report.maxCenterDeviation < 0.03, `${report.id}: visual bar center must stay centered`);
    assert.equal(report.clippedLabels, 0, `${report.id}: clipped zone labels`);
    assert.equal(report.clippedBars, 0, `${report.id}: clipped bars`);
    assert.equal(report.barCount, report.expectedBars, `${report.id}: missing bars`);
    assert.ok(report.maxBarOffset <= (report.id.startsWith("europe") ? 72 : 48) + 0.01,
      `${report.id}: bars too far from country center`);
    if (report.id.endsWith("forward")) {
      const reversed = JSON.parse(fs.readFileSync(path.join(out, report.id.replace("forward", "reverse") + ".json"), "utf8"));
      assert.deepEqual(data.bars, reversed.bars, "direction reversal must not move the bars");
    }
  }
});

function barAnchors(markup: string) {
  const groups = new Map<string, { left: number; right: number; top: number; baseline: number }>();
  for (const match of markup.matchAll(/<rect\b[^>]*data-flow-bar-zone="([^"]+)"[^>]*>/g)) {
    const a = (name: string) => Number(new RegExp(`\\b${name}="([^"]+)"`).exec(match[0])![1]);
    const old = groups.get(match[1]);
    groups.set(match[1], { left: Math.min(old?.left ?? Infinity, a("x")),
      right: Math.max(old?.right ?? -Infinity, a("x") + a("width")), top: Math.min(old?.top ?? Infinity, a("y")), baseline: Math.round((a("y") + a("height")) * 100) / 100 });
  }
  return [...groups].map(([zone, b]) => [zone, { x: Math.round((b.left + b.right) * 50) / 100, y: Math.round((b.top + b.baseline) * 50) / 100 }] as const).sort((a, b) => a[0].localeCompare(b[0]));
}

test("lower live values keep the visible bar pair centered in its zone", () => {
  for (const mode of ["europe", "zone"] as const) {
    const maximum = borderFlowMaximaFixture(mode, "NL", false, { w: 655, h: 560 });
    const live = { ...maximum, centerBarTotals: { exportTotal: maximum.centerBarTotals!.exportTotal / 10, importTotal: maximum.centerBarTotals!.importTotal / 10 },
      zoneTotals: Object.fromEntries(Object.entries(maximum.zoneTotals!).map(([zone, t]) => [zone,
        { exportTotal: t.exportTotal / 10, importTotal: t.importTotal / 10 }])),
      europeBorders: maximum.europeBorders!.map((b, i) => ({ ...b, exportAB: b.exportAB / 10 })),
      exportFlows: maximum.exportFlows!.map((f, i) => ({ ...f, value: f.value / 10 })),
    };
    const maximumCenters = barAnchors(renderToStaticMarkup(createElement(BorderFlowsMap, maximum)));
    const liveCenters = barAnchors(renderToStaticMarkup(createElement(BorderFlowsMap, live)));
    assert.deepEqual(maximumCenters.map(([zone]) => zone), liveCenters.map(([zone]) => zone));
    maximumCenters.forEach(([zone, point], i) => {
      assert.ok(Math.abs(point.x - liveCenters[i][1].x) < 0.03 && Math.abs(point.y - liveCenters[i][1].y) < 0.03,
        `${mode}: ${zone} visible center moved with live values`);
    });
  }
});


test("measured zero bars disappear while the remaining bar stays centered", () => {
  for (const mode of ["europe", "zone"] as const) {
    for (const totals of [{ exportTotal: 0, importTotal: 500 }, { exportTotal: 500, importTotal: 0 }, { exportTotal: 0, importTotal: 0 }]) {
      const props = { ...borderFlowMaximaFixture(mode, "NL"),
        centerBarTotals: totals, zoneTotals: { NL: totals }, visibleZones: ["NL" as const] };
      const html = renderToStaticMarkup(createElement(BorderFlowsMap, props));
      const bars = [...html.matchAll(/<rect\b[^>]*data-flow-bar-zone="NL"[^>]*>/g)];
      const expected = Number(totals.exportTotal > 0) + Number(totals.importTotal > 0);
      assert.equal(bars.length, expected, `${mode}: zero must not produce an empty rectangle`);
      if (!expected) {
        assert.equal(/data-flow-sum-hit=/.test(html), false, "no invisible bar hit target when both values are zero");
        continue;
      }
      const anchor = /data-flow-land-anchor="([^"]+)"/.exec(bars[0][0])![1].split(",").map(Number);
      const attr = (name: string) => Number(new RegExp(`\\b${name}="([^"]+)"`).exec(bars[0][0])![1]);
      assert.ok(Math.abs(attr("x") + attr("width") / 2 - anchor[0]) < 0.02, "the single visible bar remains at the zone center");
      assert.ok(Math.abs(attr("y") + attr("height") / 2 - anchor[1]) < 0.02);
      assert.ok(bars[0][0].includes(totals.exportTotal > 0 ? "#B08A2E" : "#C43F82"), "only the nonzero direction is rendered");
    }
  }
});
