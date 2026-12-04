import test from "node:test";
import assert from "node:assert/strict";
import { BFM_METRIC_ID_KEY, BFM_DEFAULT_SETTINGS, readBorderFlowsSettings, writeBorderFlowsSettings } from "./border-flows-config";

test("direct metric selector starts with day-ahead, migrates old wind settings and retains new choices", (t) => {
  const descriptors = ["window", "localStorage"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } });
  t.after(() => { for (const [key, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  } });
  assert.equal(readBorderFlowsSettings().metricId, "market.priceDa");
  values.set(BFM_METRIC_ID_KEY, "gen.B19");
  assert.equal(readBorderFlowsSettings().metricId, "market.priceDa");
  writeBorderFlowsSettings({ ...BFM_DEFAULT_SETTINGS, metricId: "gen.B16", palette: "greens" });
  assert.equal(readBorderFlowsSettings().metricId, "gen.B16");
  assert.equal(readBorderFlowsSettings().palette, "greens");
  writeBorderFlowsSettings({ ...readBorderFlowsSettings(), metricId: "none" });
  assert.equal(readBorderFlowsSettings().metricId, "none");
});
