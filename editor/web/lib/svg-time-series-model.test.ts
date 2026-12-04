import test from "node:test";
import assert from "node:assert/strict";
import { nearestTimeSeriesIndex, svgTimeSeriesModel } from "./svg-time-series-model";

test("SVG model retains gaps, edge neighbours and visible series axis scales", () => {
  const model = svgTimeSeriesModel({ data: [[0, 1, 2, 3, 4], [10, 20, null, 40, 50], [1000, 2000, 3000, 4000, 5000]], series: [{ key: "a", label: "A", color: "red", axisId: "power" }, { key: "b", label: "B", color: "blue", axisId: "power", hidden: true }], axes: [{ id: "power", label: "MW" }], domain: [1, 3], width: 600, height: 300 });
  assert.deepEqual(model.series[0]!.points, [{ x: 0, y: 10 }, { x: 1, y: 20 }, { x: 2, y: null }, { x: 3, y: 40 }, { x: 4, y: 50 }]);
  assert.equal(model.axes[0]!.domain[0], 0);
  assert.ok(model.axes[0]!.domain[1] < 100);
  assert.ok(model.plot.width > 400);
});

test("nearest timestamp lookup handles boundaries, sparse data and empty series", () => {
  assert.equal(nearestTimeSeriesIndex([], 3), -1);
  assert.equal(nearestTimeSeriesIndex([10, 20, 40], -10), 0);
  assert.equal(nearestTimeSeriesIndex([10, 20, 40], 100), 2);
  assert.equal(nearestTimeSeriesIndex([10, 20, 40], 29), 1);
});
