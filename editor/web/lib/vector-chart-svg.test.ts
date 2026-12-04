import test from "node:test";
import assert from "node:assert/strict";
import { createVectorChartSvg, vectorTicks, type VectorChartModel } from "./vector-chart-svg";

const base: VectorChartModel = {
  width: 600, height: 320, clipId: "test-one", plot: { left: 60, top: 10, width: 480, height: 250 },
  x: { domain: [0, 10], format: String }, axes: [{ id: "left", domain: [0, 10], label: "MW" }],
  series: [{ label: 'PV <img onerror="bad"> & Wind', color: "#123456", axisId: "left", points: [{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }, { x: 3, y: 4 }] }],
};

test("vector line export contains actual geometry, preserves gaps and escapes user labels", () => {
  const svg = createVectorChartSvg(base);
  assert.match(svg, /<path d="M60 235L108 210M204 160"/);
  assert.match(svg, /PV &lt;img onerror=&quot;bad&quot;&gt; &amp; Wind/);
  assert.doesNotMatch(svg, /<image|base64|<script|<img /);
  assert.match(svg, /clip-path="url\(#test-one\)"/);
});

test("scatter exports visible points and fit geometry while excluding hidden series", () => {
  const svg = createVectorChartSvg({ ...base, series: [
    { label: "points", color: "#123456", kind: "points", points: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 12, y: 2 }, { x: NaN, y: 1 }] },
    { label: "hidden", color: "#000000", hidden: true, points: [{ x: 1, y: 2 }] },
  ] });
  assert.equal((svg.match(/<circle /g) ?? []).length, 2);
  assert.doesNotMatch(svg, /hidden/);
});

test("dense Canvas data can export full vector resolution independently of display renderer", () => {
  const points = Array.from({ length: 50_000 }, (_, index) => ({ x: index / 5000, y: index === 25_001 ? 9.99 : 1 }));
  const svg = createVectorChartSvg({ ...base, series: [{ label: "dense", color: "#123456", points }] });
  const path = /<path d="(M[^\"]*)" fill="none" stroke="#123456"/.exec(svg)![1]!;
  assert.equal((path.match(/[ML]/g) ?? []).length, 50_000);
  assert.doesNotMatch(svg, /<image|base64/);
});

test("tick spacing and clip IDs remain independent across compact charts", () => {
  assert.deepEqual(vectorTicks([0, 100], 2), [0, 50, 100]);
  assert.deepEqual(vectorTicks([NaN, 1]), []);
  assert.match(createVectorChartSvg({ ...base, clipId: "test-two" }), /id="test-two"/);
  assert.throws(() => createVectorChartSvg({ ...base, width: 0 }), /Invalid vector chart size/);
});
