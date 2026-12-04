import test from "node:test";
import assert from "node:assert/strict";
import { placeFlowArrows, placeFlowBars, flowBarConflicts, routeAroundFixedBars } from "./border-flow-placement.ts";
import { geoMercator } from "d3-geo";
import { loadBorderFlowArrowLayout } from "./border-flow-arrow-layout.ts";

const horizontal = (key: string, y: number) => ({ key, spine: [[0, y], [100, y]] as [number, number][], strokeWidth: 5 });

test("straight connectors go around fixed central bars while both endpoints stay on their own land", () => {
  const obstacle = { left: 43, right: 57, top: -8, bottom: 8 };
  const saved = { ...obstacle };
  const onLand = (zone: string, point: [number, number]) => point[1] >= -30 && point[1] <= 30 &&
    (zone === "A" ? point[0] >= -60 && point[0] <= 0 : point[0] >= 0 && point[0] <= 60);
  const route = routeAroundFixedBars([{ key: "A|B", a: "A", b: "B", spine: [[-50, 0], [50, 0]], forwardWidth: 4, reverseWidth: 4 }], [obstacle], onLand)["A|B"];
  assert.equal(route.spine.length, 2);
  assert.ok(onLand("A", route.spine[0]) && onLand("B", route.spine[1]));
  assert.ok(Math.hypot(route.spine[1][0] - route.spine[0][0], route.spine[1][1] - route.spine[0][1]) >= 65);
  assert.deepEqual(flowBarConflicts([{ key: "A|B", spine: route.spine, strokeWidth: 4 * route.widthScale },
    { key: "B|A", spine: [...route.spine].reverse(), strokeWidth: 4 * route.widthScale }], [obstacle]), []);
  assert.deepEqual(obstacle, saved, "the zone's bars must never move to make room for an arrow");
});

test("collision checks use the actual hover path and round 2.2px outline", () => {
  const edge = { ...horizontal("measured-outline", 0), strokeWidth: 4 };
  assert.equal(flowBarConflicts([edge], [{ left: 20, right: 25, top: 3.55, bottom: 3.65 }]).length, 1);
  assert.equal(flowBarConflicts([edge], [{ left: 20, right: 25, top: 3.65, bottom: 4.5 }]).length, 0);
  assert.equal(flowBarConflicts([edge], [{ left: 91, right: 91.5, top: 6.65, bottom: 7 }]).length, 0,
    "the outline must not inflate the entire arrowhead a second time");
});

test("keeps the full straight connection even when an obstacle is present", () => {
  const [edge] = placeFlowArrows([horizontal("a", 0)], [{ left: 35, right: 65, top: -10, bottom: 10 }], "europe");
  assert.ok(edge.spine.at(-1)![0] > edge.spine[0]![0]);
  assert.ok(edge.spine.every(p => Math.abs(p[1]) <= 22));
  assert.deepEqual(edge.spine[0], [0, 0]);
  assert.deepEqual(edge.spine.at(-1), [100, 0]);
  assert.deepEqual(edge.spine, [[0, 0], [100, 0]]);
});

test("retains overlapping routes, metadata and their geographic anchors", () => {
  const source = [horizontal("a", 0), horizontal("b", 0)].map(e => ({ ...e, value: 123, isStale: true }));
  const result = placeFlowArrows(source, [], "europe");
  assert.equal(result.length, source.length);
  for (const edge of result) {
    assert.equal(edge.value, 123);
    assert.equal(edge.isStale, true);
    assert.ok(edge.spine.at(-1)![0] > edge.spine[0]![0]);
  }
  result.forEach((edge, i) => {
    assert.deepEqual(edge.spine[0], source[i].spine[0]);
    assert.deepEqual(edge.spine.at(-1), source[i].spine.at(-1));
  });
  assert.deepEqual(source[0].spine, [[0, 0], [100, 0]], "input routes stay unchanged");
});

test("placement is deterministic regardless of incoming border order", () => {
  const source = [horizontal("a", 0), horizontal("b", 0), horizontal("c", 4)];
  const positions = (items: typeof source) => Object.fromEntries(placeFlowArrows(items, [], "europe").sort((a, b) => a.key.localeCompare(b.key)).map(e => [e.key, e.spine]));
  assert.deepEqual(positions(source), positions([...source].reverse()));
});

test("straightens curved sea routes without moving either endpoint", () => {
  const straight = horizontal("a", 0);
  const curve = { key: "b", spine: [[0, 50], [50, 75], [100, 50]] as [number, number][], strokeWidth: 4 };
  const result = placeFlowArrows([straight, curve], [], "europe");
  assert.deepEqual(result[0].spine, straight.spine);
  assert.deepEqual(result[1].spine, [curve.spine[0], curve.spine.at(-1)]);
  assert.deepEqual(placeFlowArrows([], [], "zone"), []);
});

test("handles short arrows without reversing or removing them", () => {
  const source = { ...horizontal("short", 0), spine: [[10, 0], [0, 0]] as [number, number][] };
  const [edge] = placeFlowArrows([source], [{ left: -2, right: 12, top: -5, bottom: 5 }], "zone");
  assert.ok(edge.spine.at(-1)![0] < edge.spine[0]![0]);
  assert.ok(Math.hypot(edge.spine.at(-1)![0] - edge.spine[0]![0], edge.spine.at(-1)![1] - edge.spine[0]![1]) >= 9.99);
  assert.deepEqual(edge.spine, source.spine);
  assert.ok(edge.strokeWidth <= 10 / 6, "short arrows get slimmer instead of compressed");
});

test("a blocked endpoint cannot push a connection out to sea", () => {
  const [edge] = placeFlowArrows([{ key: "NL-BE", spine: [[390, 400], [371, 440]], strokeWidth: 5 }],
    [{ left: 362, right: 398, top: 338, bottom: 446 },
      { left: 402, right: 438, top: 430, bottom: 446 }], "zone");
  assert.deepEqual(edge.spine[0], [390, 400]);
  assert.deepEqual(edge.spine.at(-1), [371, 440]);
  assert.ok(edge.strokeWidth <= Math.hypot(19, 40) / 6);
});

test("all saved border and sea connections retain both anchors in both directions", () => {
  const projection = geoMercator().scale(600).translate([0, 0]);
  const routes = Object.entries(loadBorderFlowArrowLayout().overrides).flatMap(([key, route]) => {
    const spine = [projection(route.tailLonLat)!, projection(route.tipLonLat)!];
    return [{ key, spine, strokeWidth: 6.5 }, { key: key + "-reverse", spine: [...spine].reverse(), strokeWidth: 6.5 }];
  });
  const result = placeFlowArrows(routes, [{ left: 40, right: 180, top: -700, bottom: -450 }], "europe");
  result.forEach((edge, i) => {
    assert.deepEqual(edge.spine[0], routes[i].spine[0]);
    assert.deepEqual(edge.spine.at(-1), routes[i].spine.at(-1));
  });
});

test("moves a covering bar to an allowed land position while keeping its arrow fixed", () => {
  const edge = { key: "sea", spine: [[0, -100], [0, 0]] as [number, number][], strokeWidth: 4 };
  const offset = placeFlowBars([edge], [{ left: -8, right: 8, top: -5, bottom: 15 }],
    [[0, 0], [20, 0], [-20, 0]]);
  assert.deepEqual(offset, [20, 0]);
  assert.deepEqual(edge.spine, [[0, -100], [0, 0]]);
});

test("bar positioning avoids neighboring bars and prefers the unchanged center when clear", () => {
  const bars = [{ left: -8, right: 8, top: -5, bottom: 15 }];
  assert.deepEqual(placeFlowBars([], bars, [[20, 0], [0, 0]]), [0, 0]);
  const edge = { key: "sea", spine: [[0, -100], [0, 0]] as [number, number][], strokeWidth: 4 };
  assert.deepEqual(placeFlowBars([edge], bars, [[0, 0], [20, 0], [-20, 0]],
    [{ left: 12, right: 28, top: -5, bottom: 15 }]), [-20, 0]);
});


test("an already clear straight link skips alternative land searches", () => {
  let landChecks = 0;
  const spine: [[number, number], [number, number]] = [[0, 0], [100, 0]];
  const routes = routeAroundFixedBars([{ key: "clear-link-no-search", a: "A", b: "B", spine, forwardWidth: 3, reverseWidth: 0 }],
    [{ left: 40, right: 50, top: 50, bottom: 60 }], () => { landChecks++; return true; });
  assert.deepEqual(routes["clear-link-no-search"], { spine, widthScale: 1 });
  assert.equal(landChecks, 2, "only the two actual endpoints need land checks");
});
