import test from "node:test";
import assert from "node:assert/strict";
import { chartRasterSnapshots, registerChartVectorExporter } from "./chart-vector-export";

test("GPU composite PNG snapshots use host logical dimensions, not detached canvas bounds", () => {
  const host = { dataset: {}, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 640, height: 320 }) } as unknown as HTMLElement;
  const raster = { width: 1280, height: 640, getBoundingClientRect: () => ({ width: 0, height: 0 }) } as unknown as HTMLCanvasElement;
  const detach = registerChartVectorExporter(host, () => "<svg/>", () => raster);
  assert.deepEqual(chartRasterSnapshots(host), [{ canvas: raster, width: 640, height: 320 }]);
  detach();
  assert.deepEqual(chartRasterSnapshots(host), []);
});

test("renderer cleanup cannot unregister a newer provider, and SVG providers skip raster snapshots", () => {
  const host = { dataset: {}, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 640, height: 320 }) } as unknown as HTMLElement;
  const oldCleanup = registerChartVectorExporter(host, () => "old");
  const newCleanup = registerChartVectorExporter(host, () => "new", () => null);
  oldCleanup();
  assert.equal(host.dataset.vectorChart, "true");
  assert.deepEqual(chartRasterSnapshots(host), []);
  newCleanup();
  assert.equal(host.dataset.vectorChart, undefined);
});
