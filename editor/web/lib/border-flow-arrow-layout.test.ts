import test from "node:test";
import assert from "node:assert/strict";
import { geoMercator } from "d3-geo";
import type { Feature, Polygon } from "geojson";

import {
  directedOverrideLonLat,
  flowLinkFromOverride,
  pairKey,
  parsePairKey,
  resolveFlowLinkWithOverride,
  serializeBorderFlowArrowLayout,
} from "./border-flow-arrow-layout.ts";
import { resolveFlowLink, pointInFeatureLonLat } from "../figures/border-flow-geometry.ts";
import savedLayout from "../figures/data/border-flow-arrow-layout.json";
import zones from "../figures/data/europe_zones_110m.json";

test("all saved connectors terminate on the land of their own endpoint zones", () => {
  const features = new Map(zones.features.map(f => [f.properties.zone, f as Feature]));
  for (const [key, route] of Object.entries(savedLayout.overrides)) {
    const [a, b] = key.split("|");
    for (const [zone, anchor] of [[a, route.tailLonLat], [b, route.tipLonLat]] as [string, number[]][]) {
      assert.ok(pointInFeatureLonLat(anchor[0], anchor[1], features.get(zone)!), `${key}: ${zone} endpoint outside land`);
    }
  }
});

const square = (x: number, y: number, s: number): Feature<Polygon> => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [x, y],
        [x + s, y],
        [x + s, y + s],
        [x, y + s],
        [x, y],
      ],
    ],
  },
});

test("pairKey and parsePairKey round-trip", () => {
  assert.equal(pairKey("DE_LU", "AT"), "AT|DE_LU");
  assert.deepEqual(parsePairKey("AT|DE_LU"), ["AT", "DE_LU"]);
});

test("resolveFlowLinkWithOverride uses override when present", () => {
  const proj = geoMercator().scale(100).translate([200, 200]);
  const a = square(0, 0, 10);
  const b = square(20, 0, 10);
  const pxA: [number, number] = [100, 200];
  const pxB: [number, number] = [300, 200];
  const override = {
    tailLonLat: [5, 5] as [number, number],
    tipLonLat: [25, 5] as [number, number],
  };
  const auto = resolveFlowLink(a, b, proj, pxA, pxB);
  const withO = resolveFlowLinkWithOverride(a, b, proj, pxA, pxB, "AT", "DE_LU", override);
  assert.ok(auto);
  assert.ok(withO);
  assert.notDeepEqual(withO!.tailPx, auto!.tailPx);
});

test("resolveFlowLinkWithOverride falls back without override", () => {
  const proj = geoMercator().scale(100).translate([200, 200]);
  const a = square(0, 0, 10);
  const b = square(20, 0, 10);
  const pxA: [number, number] = [100, 200];
  const pxB: [number, number] = [300, 200];
  const auto = resolveFlowLink(a, b, proj, pxA, pxB);
  const withO = resolveFlowLinkWithOverride(a, b, proj, pxA, pxB, "AT", "DE_LU", null);
  assert.deepEqual(withO, auto);
});

test("directedOverrideLonLat flips for reverse flow", () => {
  const o = {
    tailLonLat: [1, 2] as [number, number],
    tipLonLat: [3, 4] as [number, number],
  };
  assert.deepEqual(directedOverrideLonLat("AT", "DE_LU", o), o);
  assert.deepEqual(directedOverrideLonLat("DE_LU", "AT", o), {
    tailLonLat: [3, 4],
    tipLonLat: [1, 2],
  });
});

test("serializeBorderFlowArrowLayout sorts keys", () => {
  const json = serializeBorderFlowArrowLayout({
    "FR|DE_LU": { tailLonLat: [1, 2], tipLonLat: [3, 4] },
    "AT|DE_LU": { tailLonLat: [5, 6], tipLonLat: [7, 8] },
  });
  assert.ok(json.indexOf("AT|DE_LU") < json.indexOf("FR|DE_LU"));
});

test("flowLinkFromOverride projects lon/lat to spine", () => {
  const proj = geoMercator().scale(100).translate([0, 0]);
  const link = flowLinkFromOverride(proj, [0, 0], [10, 0]);
  assert.ok(link);
  assert.equal(link!.spinePx.length, 2);
});
