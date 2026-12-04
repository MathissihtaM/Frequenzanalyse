import test from "node:test";
import assert from "node:assert/strict";

import {
  assertCuratedMetricsMultiZone,
  BORDER_FLOWS_MAP_METRICS,
  borderFlowsMetricById,
} from "@/lib/border-flows-map-metrics";
import { isDeLuOnlyBlobPath } from "@/lib/catalog-zone";

test("curated map metrics exclude DE-only blob paths", () => {
  assert.doesNotThrow(() => assertCuratedMetricsMultiZone());
  for (const m of BORDER_FLOWS_MAP_METRICS) {
    if (m.kind !== "blob") continue;
    assert.equal(isDeLuOnlyBlobPath(m.blobPath), false, m.blobPath);
  }
});

test("borderFlowsMetricById resolves flow and blob metrics", () => {
  assert.equal(borderFlowsMetricById("none").kind, "none");
  assert.equal(borderFlowsMetricById("flows.netTotal").kind, "flows");
  assert.equal(borderFlowsMetricById("gen.actual.total").kind, "blob");
});
