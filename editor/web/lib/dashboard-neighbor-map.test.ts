import assert from "node:assert/strict";
import test from "node:test";
import { geoMercator } from "d3-geo";
import type { Feature } from "geojson";
import biddingZones from "@/figures/data/europe_zones_110m.json";
import { pointInFeatureLonLat } from "@/figures/border-flow-geometry";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BorderFlowsMap } from "@/figures/BorderFlowsMap";
import NeighborPriceMap, { priceRampColor } from "@/components/dashboard/NeighborPriceMap";
import { colorForMetric, computeMetricDomain } from "@/lib/border-flows-choropleth";
import type { EuropeBorderPair } from "@/lib/physical-flows-aggregate";
import { dashboardNeighborMapScope } from "@/lib/dashboard-neighbor-map";
import { formatZoneCode, ZONE_NEIGHBORS } from "@/lib/zone-labels";

const borders: EuropeBorderPair[] = [
  { a: "BE", b: "NL", exportAB: 100, importAB: 0 },
  { a: "FR", b: "BE", exportAB: 200, importAB: 0 },
  { a: "FR", b: "DE_LU", exportAB: 300, importAB: 0 },
  { a: "ES", b: "PT", exportAB: 400, importAB: 0 },
];

test("dashboard uses country detail arrows with visible, localized net flow quantities", () => {
  const html = renderToStaticMarkup(createElement(NeighborPriceMap, {
    own: "DE_LU", locale: "de",
    rows: [{ zone: "DE_LU", price: 100 }, { zone: "FR", price: 90 }, { zone: "PL", price: 110 }],
    flows: [{ zone: "FR", netMw: 1700 }, { zone: "PL", netMw: -2100 }, { zone: "CZ", netMw: 0 }],
  }));
  assert.equal((html.match(/data-flow-value=/g) ?? []).length, 2);
  assert.match(html, /1[,.]7 GW/);
  assert.match(html, /2[,.]1 GW/);
  assert.ok(html.includes('data-flow-from="DE_LU" data-flow-to="FR"'));
  assert.ok(html.includes('data-flow-from="PL" data-flow-to="DE_LU"'));
  assert.ok(html.includes("fill-[#B08A2E]") && html.includes("fill-[#C43F82]"));
  const domain = computeMetricDomain({ DE_LU: 100, FR: 90, PL: 110 })!;
  assert.equal(priceRampColor(100, [100, 90, 110]), colorForMetric(100, domain, "blues"));
});

test("persistent flow labels remain opt-in for the Europe-Flows map", () => {
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "zone", focusZone: "DE_LU", exportFlows: [{ counterpart: "FR", value: 1700 }],
  }));
  assert.ok(!html.includes("data-flow-value="));
});

test("dashboard scope contains only focus and literal direct neighbors, with focus-border flows", () => {
  const scope = dashboardNeighborMapScope("BE", borders);
  assert.deepEqual(scope.zones, ["BE", ...ZONE_NEIGHBORS.BE]);
  assert.deepEqual(scope.borders, borders.slice(0, 2));
  // Neighbor-to-neighbor borders are outside this selected country's comparison.
  assert.ok(!scope.borders.includes(borders[2]));
  assert.equal(borders.length, 4, "filtering must leave the KPI source data intact");
});

test("switching focus replaces the whole scope, including isolated zones", () => {
  const dutch = dashboardNeighborMapScope("NL", borders);
  assert.deepEqual(dutch.zones, ["NL", ...ZONE_NEIGHBORS.NL]);
  assert.deepEqual(dutch.borders, [borders[0]]);
  assert.deepEqual(dashboardNeighborMapScope("CY", borders), { zones: ["CY"], borders: [] });
  assert.deepEqual(dashboardNeighborMapScope("UA", []).zones, ["UA", ...ZONE_NEIGHBORS.UA]);
});

test("scoped Europe SVG exposes only selected zones and labels, without outside country backgrounds", () => {
  const scope = dashboardNeighborMapScope("BE", borders);
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", focusZone: "BE", visibleZones: scope.zones,
    europeBorders: scope.borders, showCenterBars: false, onZoneClick: () => {},
  }));
  const hits = [...html.matchAll(/data-map-zone="([^"]+)"/g)].map((match) => match[1]).sort();
  assert.deepEqual(hits, [...scope.zones].sort());
  const labels = [...html.matchAll(/<text\b[^>]*>([^<]+)<\/text>/g)].map((match) => match[1]).sort();
  assert.deepEqual(labels, scope.zones.map((zone) => formatZoneCode(zone)).sort());
  assert.equal([...html.matchAll(/data-flow-arrow-hit=/g)].length, 2);

  const single = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", focusZone: "BE", visibleZones: ["BE"],
    showCenterBars: false, onZoneClick: () => {},
  }));
  assert.equal([...single.matchAll(/<path\b/g)].length, 3, "only one fill, hit and outline; no unrelated country backgrounds");
});

test("the unscoped Europe map keeps all zones and its existing label behavior", () => {
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", showCenterBars: false, onZoneClick: () => {},
  }));
  const hits = [...html.matchAll(/data-map-zone="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(hits.includes("BE"));
  assert.ok(hits.includes("ES"));
  assert.ok(hits.length > dashboardNeighborMapScope("BE", []).zones.length);
  assert.equal([...html.matchAll(/<text\b/g)].length, 0);
});

function zoneSvgBounds(html: string, zone: string) {
  const hit = [...html.matchAll(/<path\b[^>]*>/g)].find((match) => match[0].includes(`data-map-zone="${zone}"`));
  assert.ok(hit, `missing hit geometry for ${zone}`);
  const path = /\sd="([^"]+)"/.exec(hit[0])?.[1];
  assert.ok(path);
  const coordinates = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const xs = coordinates.filter((_, index) => index % 2 === 0);
  const ys = coordinates.filter((_, index) => index % 2 === 1);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

test("focus fit prominently contains the selected country while keeping neighbors as context", () => {
  for (const focusZone of ["BE", "NO_2", "LU"] as const) {
    const scope = dashboardNeighborMapScope(focusZone, []);
    const props = {
      mode: "europe" as const, focusZone, visibleZones: scope.zones,
      showCenterBars: false, onZoneClick: () => {},
    };
    const focused = renderToStaticMarkup(createElement(BorderFlowsMap, { ...props, fitToFocusZone: true }));
    const bounds = zoneSvgBounds(focused, focusZone);
    assert.ok(bounds.left >= 95 && bounds.right <= 705);
    assert.ok(bounds.top >= 95 && bounds.bottom <= 705);
    assert.ok(Math.max(bounds.right - bounds.left, bounds.bottom - bounds.top) >= 600);
    assert.ok(Math.abs((bounds.left + bounds.right) / 2 - 400) <= 1, "focus is horizontally centered");
    assert.ok(Math.abs((bounds.top + bounds.bottom) / 2 - 400) <= 1, "focus is vertically centered");
    assert.equal([...focused.matchAll(/data-map-zone=/g)].length, scope.zones.length);
  }
});

test("focused dashboard legend renders below the map rather than over the country", () => {
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", focusZone: "BE", visibleZones: dashboardNeighborMapScope("BE", []).zones,
    fitToFocusZone: true, legendPlacement: "below", showCenterBars: false,
    metricConfig: { id: "price", label: "Test price scale", unit: "EUR/MWh", palette: "ylorrd" },
    zoneMetricValues: { BE: 100, NL: 150 },
  }));
  assert.ok(html.indexOf("Test price scale") > html.indexOf("</svg>"));
  assert.ok(!html.includes("absolute bottom-2 right-2"));
  assert.ok(html.includes("shrink-0 border-t"));
});

function renderFocusArrows(focusZone: "BE" | "NL", europeBorders: EuropeBorderPair[], colorFlowsByFocusZone = true) {
  return renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", focusZone, europeBorders, colorFlowsByFocusZone,
    visibleZones: dashboardNeighborMapScope(focusZone, europeBorders).zones,
    showCenterBars: false,
  }));
}

test("dashboard arrows use Contrast gold and magenta, with neutral overview arrows", () => {
  const focusBorders = dashboardNeighborMapScope("BE", borders).borders;
  const html = renderFocusArrows("BE", focusBorders);
  assert.equal((html.match(/class="fill-\[#B08A2E\]/g) ?? []).length, 1);
  assert.equal((html.match(/class="fill-\[#C43F82\]/g) ?? []).length, 1);
  assert.equal((html.match(/data-flow-motion=/g) ?? []).length, 2);
  assert.ok(html.includes('stroke="#F8FAFC"'), "light outlines separate arrows from price fills");
  assert.ok(!html.includes("fill-[#57534E]"));
  const overview = renderFocusArrows("BE", focusBorders, false);
  assert.equal((overview.match(/class="fill-\[#57534E\]/g) ?? []).length, 2);
});

test("arrow colors follow signed direction and the selected country", () => {
  const reversed: EuropeBorderPair[] = [{ a: "BE", b: "NL", exportAB: 100, importAB: 0, netFlowAB: -50 }];
  const belgium = renderFocusArrows("BE", reversed);
  assert.ok(belgium.includes("fill-[#C43F82]"));
  assert.ok(!belgium.includes("fill-[#B08A2E]"));
  const netherlands = renderFocusArrows("NL", reversed);
  assert.ok(netherlands.includes("fill-[#B08A2E]"));
  assert.ok(!netherlands.includes("fill-[#C43F82]"));
});

test("delayed borders retain the gray stale-data indicator", () => {
  const html = renderFocusArrows("BE", [{ ...borders[0], isStale: true }]);
  assert.ok(html.includes("fill-neutral-500"));
  assert.ok(!html.includes("fill-[#B08A2E]"));
  assert.ok(!html.includes("data-flow-motion="), "delayed data must not imply a live moving flow");
  assert.ok(html.includes('stroke-dasharray="4 3"'));
});

test("small-country center bars fit the country instead of covering its border routes", () => {
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "zone", focusZone: "BE", showCenterBars: true, onZoneClick: () => {},
    exportFlows: [{ counterpart: "FR", value: 1000 }],
    importFlows: [{ counterpart: "NL", value: 1200 }],
  }));
  const bars = [...html.matchAll(/<rect\b[^>]*class="fill-\[#(?:B08A2E|C43F82)\]"[^>]*>/g)].map(m => m[0]);
  assert.equal(bars.length, 2);
  const width = Number(/\bwidth="([^"]+)"/.exec(bars[0])?.[1]);
  const height = Math.max(...bars.map(b => Number(/\bheight="([^"]+)"/.exec(b)?.[1])));
  const bounds = zoneSvgBounds(html, "BE");
  assert.ok(width * 2 < bounds.right - bounds.left, "both bars remain narrower than Belgium");
  assert.ok(height < bounds.bottom - bounds.top, "bars remain shorter than the country");
  assert.equal((html.match(/data-flow-arrow-hit=/g) ?? []).length, 2, "both border flows remain available");
});

test("Dutch bars remain centered while straight coastal links stay on their own land", () => {
  const props = {
    mode: "zone" as const, focusZone: "NL" as const,
    exportFlows: [{ counterpart: "DE_LU" as const, value: 4600 }, { counterpart: "BE" as const, value: 600 }, { counterpart: "DK_1" as const, value: 700 }],
    importFlows: [{ counterpart: "GB" as const, value: 500 }, { counterpart: "NO_2" as const, value: 300 }],
  };
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, { ...props, showCenterBars: true }));
  const withoutBars = renderToStaticMarkup(createElement(BorderFlowsMap, { ...props, showCenterBars: false }));
  const spines = (markup: string) => [...markup.matchAll(/<path\b[^>]*data-flow-motion=""[^>]*>/g)].map(m => {
    const d = /\sd="([^"]+)"/.exec(m[0])![1];
    const n = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    return { start: n.slice(0, 2), end: n.slice(-2) };
  });
  const anchors = spines(html);
  assert.equal(anchors.length, 5);
  const original = spines(withoutBars);
  anchors.forEach((edge, i) => {
    const length = Math.hypot(edge.end[0] - edge.start[0], edge.end[1] - edge.start[1]);
    const oldLength = Math.hypot(original[i].end[0] - original[i].start[0], original[i].end[1] - original[i].start[1]);
    assert.ok(length >= oldLength * 0.65 - 0.02, "avoid compressed connector stubs");
  });
  const descriptor = JSON.parse(/data-flow-projection="([^"]+)"/.exec(html)![1].replaceAll("&quot;", '"'));
  const projection = geoMercator().scale(descriptor.scale).translate(descriptor.translate).center(descriptor.center).rotate(descriptor.rotate);
  for (const block of html.matchAll(/<g\b[^>]*data-flow-arrow=""[^>]*>[\s\S]*?<\/g>/g)) {
    const motion = /<path\b[^>]*data-flow-motion=""[^>]*>/.exec(block[0])![0];
    const coords = /\sd="([^"]+)"/.exec(motion)![1].match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    assert.equal(coords.length, 4, "the connector stays straight");
    for (const [attribute, point] of [["from", coords.slice(0, 2)], ["to", coords.slice(-2)]] as [string, number[]][]) {
      const zone = new RegExp(`data-flow-${attribute}="([^"]+)"`).exec(block[0])![1];
      const feature = biddingZones.features.find(f => f.properties.zone === zone)! as Feature;
      const p = projection.invert!([point[0], point[1]])!;
      assert.ok(pointInFeatureLonLat(p[0], p[1], feature), `${zone}: endpoint must be on its own land`);
    }
  }
  const bars = [...html.matchAll(/<rect\b[^>]*class="fill-\[#(?:B08A2E|C43F82)\]"[^>]*>/g)].map(m => {
    const attr = (name: string) => Number(new RegExp(`\\b${name}="([^"]+)"`).exec(m[0])![1]);
    return { x: attr("x"), y: attr("y"), w: attr("width"), h: attr("height") };
  });
  for (const { end: [x, y] } of anchors) for (const bar of bars) {
    assert.ok(x < bar.x - 2 || x > bar.x + bar.w + 2 || y < bar.y - 2 || y > bar.y + bar.h + 2,
      "every geographic arrow tip remains outside the center bars");
  }
});


test("flow motion stays visible at map scale and has no pause control", () => {
  const html = renderToStaticMarkup(createElement(BorderFlowsMap, {
    mode: "europe", focusZone: "BE", europeBorders: [borders[0]],
    showCenterBars: false, onOpenSettings: () => {},
  }));
  assert.ok(html.includes('data-flow-motion=""'));
  assert.ok(html.includes('vector-effect="non-scaling-stroke"'), "moving marks keep their screen thickness");
  assert.equal((html.match(/<button\b/g) ?? []).length, 1, "only the map settings control remains");
  assert.ok(!html.includes("animation-play-state"), "there is no paused animation state");
});
