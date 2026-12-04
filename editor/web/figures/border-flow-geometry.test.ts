import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { geoMercator } from "d3-geo";
import type { Feature, Polygon } from "geojson";

import {
  boundaryAnchorLonLat,
  buildZoneCountryFeatureMap,
  buildZoneFeatureMap,
  clipLineStringToLand,
  centerSumBarHitPathD,
  europeOverviewFitCollection,
  featureBoundsBBoxCollection,
  featurePixelBounds,
  flowArrowHitPathD,
  flowArrowPathD,
  flowArrowVisualWidth,
  internalZoneBoundaryFeatures,
  orderedSharedBorderVertices,
  mercatorCenterOnFeatureBounds,
  mercatorCoverZoomFactor,
  mercatorFillViewportGaps,
  mercatorFitZoneFeatures,
  mercatorCenterLonLatAt,
  orientFlowLink,
  pointInFeatureLonLat,
  resolveFlowLink,
  smoothSpinePx,
  shouldShowFlowArrowMw,
  shouldShowCenterBarMw,
} from "./border-flow-geometry.ts";

function rectFeature(
  west: number,
  south: number,
  east: number,
  north: number,
  zones: string[] = [],
): Feature<Polygon> {
  return {
    type: "Feature",
    properties: { zones },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [west, south],
          [east, south],
          [east, north],
          [west, north],
          [west, south],
        ],
      ],
    },
  };
}

describe("border-flow-geometry flow links", () => {
  it("buildZoneCountryFeatureMap merges multi-country zones", () => {
    const de = rectFeature(8, 47, 15, 55, ["DE_LU"]);
    const lu = rectFeature(5.5, 49, 6.5, 50.5, ["DE_LU"]);
    const map = buildZoneCountryFeatureMap([de, lu]);
    const merged = map.get("DE_LU");
    assert.ok(merged);
    assert.equal(merged.geometry.type, "MultiPolygon");
  });

  it("BorderLink spans inland from each country's border anchor", () => {
    const a = rectFeature(0, 0, 10, 10);
    const b = rectFeature(10, 0, 20, 10);
    const ordered = orderedSharedBorderVertices(a, b);
    assert.ok(ordered.length >= 2);

    const proj = geoMercator().scale(100).translate([0, 0]);
    const pxA = proj([5, 5])!;
    const pxB = proj([15, 5])!;
    const link = resolveFlowLink(a, b, proj, pxA, pxB);
    assert.ok(link);
    assert.equal(link!.kind, "border");

    const distTailFrom = Math.hypot(link!.tailPx[0] - pxA[0], link!.tailPx[1] - pxA[1]);
    const distTipTo = Math.hypot(link!.tipPx[0] - pxB[0], link!.tipPx[1] - pxB[1]);
    assert.ok(distTailFrom < distTipTo, "tail should sit closer to source centroid than tip");
    assert.ok(link!.tipPx[0] > link!.tailPx[0], "arrow should cross from A to B");
    assert.equal(link!.spinePx.length, 2, "border spine should be a straight segment");
  });

  it("RemoteLink uses great-circle between separated polygons", () => {
    const a = rectFeature(0, 50, 5, 55);
    const b = rectFeature(20, 50, 25, 55);
    const proj = geoMercator().center([12.5, 52.5]).scale(800).translate([200, 100]);
    const pxA: [number, number] = [80, 100];
    const pxB: [number, number] = [320, 100];
    const link = resolveFlowLink(a, b, proj, pxA, pxB);
    assert.ok(link);
    assert.equal(link!.kind, "remote");
    assert.ok(link!.spinePx.length > 2);
    const mid = link!.spinePx[Math.floor(link!.spinePx.length / 2)]!;
    assert.ok(mid[0] > pxA[0] && mid[0] < pxB[0]);
  });

  it("remote spine stays smooth through inland endpoints (sea links)", () => {
    const uk = rectFeature(-5, 50, 2, 59);
    const no = rectFeature(5, 58, 15, 71);
    const proj = geoMercator().center([5, 58]).scale(650).translate([420, 320]);
    const pxUK = proj([0.5, 54])!;
    const pxNO = proj([9, 62])!;
    const link = resolveFlowLink(uk, no, proj, pxUK, pxNO);
    assert.ok(link);
    assert.equal(link!.kind, "remote");

    let maxTurnDeg = 0;
    for (let i = 1; i < link!.spinePx.length - 1; i++) {
      const p0 = link!.spinePx[i - 1]!;
      const p1 = link!.spinePx[i]!;
      const p2 = link!.spinePx[i + 1]!;
      const ax = p1[0] - p0[0];
      const ay = p1[1] - p0[1];
      const bx = p2[0] - p1[0];
      const by = p2[1] - p1[1];
      const la = Math.hypot(ax, ay) || 1;
      const lb = Math.hypot(bx, by) || 1;
      const dot = Math.max(-1, Math.min(1, (ax / la) * (bx / lb) + (ay / la) * (by / lb)));
      maxTurnDeg = Math.max(maxTurnDeg, (Math.acos(dot) * 180) / Math.PI);
    }
    assert.ok(maxTurnDeg < 18, `expected smooth remote spine, max turn ${maxTurnDeg.toFixed(1)}°`);
  });

  it("clipLineStringToLand drops segments over water", () => {
    const land = rectFeature(0, 0, 10, 10);
    const segments = clipLineStringToLand(
      [
        [-5, 5],
        [5, 5],
        [15, 5],
      ],
      land,
    );
    assert.equal(segments.length, 1);
    assert.ok(pointInFeatureLonLat(segments[0]![1]![0], segments[0]![1]![1], land));
    assert.ok(!pointInFeatureLonLat(-2.5, 5, land));
  });

  it("internalZoneBoundaryFeatures draws shared edges in multi-zone countries", () => {
    const ita = rectFeature(8, 36, 20, 47, [
      "IT_NORD",
      "IT_CNOR",
      "IT_CSUD",
      "IT_SUD",
      "IT_CALA",
      "IT_SARD",
      "IT_SICI",
    ]);
    const nord: Feature<Polygon> = {
      ...rectFeature(8, 44, 14, 47),
      properties: { zone: "IT_NORD" },
    };
    const cnor: Feature<Polygon> = {
      ...rectFeature(8, 40, 14, 44),
      properties: { zone: "IT_CNOR" },
    };
    const zoneMap = buildZoneFeatureMap([nord, cnor]);
    const lines = internalZoneBoundaryFeatures([ita], zoneMap);
    assert.ok(lines.length >= 1);
    assert.equal(lines[0]!.geometry.type, "LineString");
  });

  it("boundaryAnchorLonLat picks forward-facing boundary point", () => {
    const a = rectFeature(0, 0, 10, 10);
    const anchor = boundaryAnchorLonLat(a, [20, 5]);
    assert.ok(anchor);
    assert.ok(anchor![0] >= 9.5);
  });

  it("orientFlowLink reverses for import", () => {
    const link = resolveFlowLink(
      rectFeature(0, 0, 10, 10),
      rectFeature(10, 0, 20, 10),
      geoMercator().scale(100).translate([0, 0]),
      [0, 0],
      [200, 0],
    );
    assert.ok(link);
    const exp = orientFlowLink(link!, "export");
    const imp = orientFlowLink(link!, "import");
    assert.ok(exp.tipPx[0] > exp.tailPx[0]);
    assert.ok(imp.tipPx[0] < imp.tailPx[0]);
    assert.equal(exp.spinePx[0]![0], link!.tailPx[0]);
    assert.equal(imp.spinePx[0]![0], link!.tipPx[0]);
  });

  it("flowArrowPathD returns one closed path", () => {
    const d = flowArrowPathD(
      [
        [0, 0],
        [50, 20],
        [100, 0],
      ],
      8,
    );
    assert.ok(d.startsWith("M "));
    assert.ok(d.endsWith(" Z"));
    assert.equal((d.match(/Z/g) ?? []).length, 1);
  });

  it("flowArrowHitPathD matches arrow silhouette at visual width", () => {
    const spine: [number, number][] = [
      [0, 0],
      [50, 20],
      [100, 0],
    ];
    const base = flowArrowPathD(spine, 8);
    const hit = flowArrowHitPathD(spine, 8);
    assert.ok(base.length > 0);
    assert.equal(hit, base);
    const hitHover = flowArrowHitPathD(spine, 8, "shaft", true);
    const visHover = flowArrowPathD(spine, flowArrowVisualWidth(8, true));
    assert.equal(hitHover, visHover);
  });

  it("smoothSpinePx densifies curved spines", () => {
    const spine: [number, number][] = [
      [0, 0],
      [40, 30],
      [80, 10],
      [120, 0],
    ];
    const smooth = smoothSpinePx(spine, 6);
    assert.ok(smooth.length > spine.length);
    assert.deepEqual(smooth[0], spine[0]);
    assert.deepEqual(smooth[smooth.length - 1], spine[spine.length - 1]);
  });

  it("flowArrowStyle variants render paths", () => {
    const spine: [number, number][] = [
      [0, 0],
      [60, 25],
      [120, 0],
    ];
    for (const style of ["shaft", "dart", "chevron", "double"] as const) {
      const d = flowArrowPathD(spine, 8, style);
      assert.ok(d.length > 0, style);
    }
  });

  it("europeOverviewFitCollection caps northern reach for mercator fit", () => {
    const north = rectFeature(10, 65, 12, 71, ["NO_4"]);
    const south = rectFeature(8, 47, 12, 50, ["DE_LU"]);
    const fit = europeOverviewFitCollection([north, south], { maxNorthDeg: 62.5, padDeg: 0 });
    const ring = fit.features[0]!.geometry as Polygon;
    const lats = ring.coordinates[0]!.map((c) => c[1]!);
    assert.ok(Math.max(...lats) <= 62.5);
    assert.ok(Math.min(...lats) <= 47);
  });

  it("mercatorCoverZoomFactor enlarges portrait viewports", () => {
    const target = rectFeature(5, 45, 25, 55, ["DE_LU"]);
    const proj = geoMercator();
    proj.fitExtent(
      [
        [8, 8],
        [382, 780],
      ],
      target,
    );
    const factor = mercatorCoverZoomFactor(proj, target, 374, 772, 2);
    assert.ok(factor > 1.2);
  });

  it("shouldShowFlowArrowMw hides zero MW flows", () => {
    assert.equal(shouldShowFlowArrowMw(0), false);
    assert.equal(shouldShowFlowArrowMw(-0.2), false);
    assert.equal(shouldShowFlowArrowMw(0.4), false);
    assert.equal(shouldShowFlowArrowMw(0.6), true);
    assert.equal(shouldShowFlowArrowMw(1200), true);
    assert.equal(shouldShowCenterBarMw(0), false);
    assert.equal(shouldShowCenterBarMw(0.4), false);
    assert.equal(shouldShowCenterBarMw(0.6), true);
  });

  it("mercatorFitZoneFeatures fits feature extremes to viewport padding", () => {
    const west = rectFeature(-10, 45, -5, 50, ["PT"]);
    const east = rectFeature(20, 48, 28, 54, ["PL"]);
    const proj = geoMercator();
    const pad = 12;
    mercatorFitZoneFeatures(proj, [west, east], 400, 300, pad, { padDeg: 0 });
    const bounds = featurePixelBounds(proj, [west, east]);
    assert.ok(bounds);
    const tol = 3;
    assert.ok(Math.abs(bounds!.minX - pad) < tol, "left edge snug");
    assert.ok(Math.abs(bounds!.maxX - (400 - pad)) < tol, "right edge snug");
  });

  it("fits tall European extents without padding from a curved bounding-box edge", () => {
    const south = rectFeature(-10, 36, -9, 37, ["PT"]);
    const north = rectFeature(29, 70, 30, 71, ["NO_4"]);
    for (const [width, height] of [[700, 640], [400, 800], [1200, 500]]) {
      const projection = geoMercator();
      mercatorFitZoneFeatures(projection, [south, north], width!, height!, 8, { padDeg: 0 });
      const top = projection([30, 71])![1];
      const bottom = projection([-10, 36])![1];
      assert.ok(top >= 7.99 && bottom <= height! - 7.99);
      const west = projection([-10, 36])![0];
      const east = projection([30, 71])![0];
      assert.ok(west >= 7.99 && east <= width! - 7.99);
      assert.ok(Math.abs(top - 8) < 0.01 || Math.abs(west - 8) < 0.01, "fills the available height or width");
    }
  });

  it("featureBoundsBBoxCollection spans all feature corners", () => {
    const a = rectFeature(5, 40, 8, 44, ["AT"]);
    const b = rectFeature(12, 50, 15, 54, ["DE_LU"]);
    const fc = featureBoundsBBoxCollection([a, b], { padDeg: 0 });
    const ring = (fc.features[0]!.geometry as Polygon).coordinates[0]!;
    const lons = ring.map((c) => c[0]!);
    const lats = ring.map((c) => c[1]!);
    assert.equal(Math.min(...lons), 5);
    assert.equal(Math.max(...lons), 15);
    assert.equal(Math.min(...lats), 40);
    assert.equal(Math.max(...lats), 54);
  });

  it("mercatorCenterLonLatAt places focus at viewport center", () => {
    const zone = rectFeature(8, 47, 12, 51, ["AT"]);
    const neighbor = rectFeature(14, 48, 18, 52, ["HU"]);
    const proj = geoMercator();
    const viewW = 400;
    const viewH = 300;
    const pad = 10;
    mercatorFitZoneFeatures(proj, [zone, neighbor], viewW, viewH, pad, { padDeg: 0 });
    const focusLonLat: [number, number] = [10, 49];
    mercatorCenterLonLatAt(proj, focusLonLat, viewW / 2, viewH / 2);
    const p = proj(focusLonLat);
    assert.ok(p);
    assert.ok(Math.abs(p![0] - viewW / 2) < 1.5, "focus centered horizontally");
    assert.ok(Math.abs(p![1] - viewH / 2) < 1.5, "focus centered vertically");
  });
});

describe("centerSumBarHitPathD", () => {
  const base = {
    leftX: 100,
    rightX: 140,
    barW: 28,
    baselineY: 200,
    pad: 8,
    labelExtent: 24,
  };

  it("builds three subpaths for unequal export/import bars (notched gap)", () => {
    const d = centerSumBarHitPathD({
      ...base,
      hE: 80,
      hI: 40,
      showE: true,
      showI: true,
    });
    const subpaths = d.split(/\s(?=M )/).filter(Boolean);
    assert.equal(subpaths.length, 3);
    const bridgeTop = 200 - 40 - 8;
    assert.match(d, new RegExp(`M [\\d.]+ ${bridgeTop}`));
  });

  it("uses a single padded bar when only export is shown", () => {
    const d = centerSumBarHitPathD({
      ...base,
      hE: 60,
      hI: 0,
      showE: true,
      showI: false,
    });
    const subpaths = d.split(/\s(?=M )/).filter(Boolean);
    assert.equal(subpaths.length, 1);
    assert.doesNotMatch(d, /M 132/);
  });
});


it("land containment reads existing 3D rings without changing polygons or holes", () => {
  const feature: Feature<Polygon> = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [
    [[0,0,10],[10,0,10],[10,10,10],[0,10,10],[0,0,10]],
    [[4,4,10],[6,4,10],[6,6,10],[4,6,10],[4,4,10]],
  ] } };
  const before = JSON.stringify(feature);
  for (const ring of feature.geometry.coordinates) { ring.forEach(Object.freeze); Object.freeze(ring); }
  Object.freeze(feature.geometry.coordinates);
  assert.equal(pointInFeatureLonLat(2, 2, feature), true);
  assert.equal(pointInFeatureLonLat(5, 5, feature), false);
  assert.equal(pointInFeatureLonLat(12, 2, feature), false);
  const multi: Feature = { ...feature, geometry: { type: "MultiPolygon", coordinates: [feature.geometry.coordinates,
    [[[20,20],[21,20],[21,21],[20,21],[20,20]]]] } };
  assert.equal(pointInFeatureLonLat(20.5, 20.5, multi), true);
  assert.equal(pointInFeatureLonLat(5, 5, multi), false);
  assert.equal(JSON.stringify(feature), before);
});
