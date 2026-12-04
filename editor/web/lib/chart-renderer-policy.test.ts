import assert from "node:assert/strict";
import test from "node:test";
import { scatterRenderer } from "./chart-renderer-policy";

test("scatter uses Canvas below the full-data WebGL threshold", () => {
  for (const count of [0, 834, 2500, 2501, 49_999]) assert.equal(scatterRenderer(count), "canvas");
  assert.equal(scatterRenderer(50_000), "webgl");
  assert.equal(scatterRenderer(100_000), "webgl");
});
