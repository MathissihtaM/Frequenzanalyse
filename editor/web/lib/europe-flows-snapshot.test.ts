import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { EntsoeScalarSeriesDoc } from "./entsoe-series.ts";
import {
  buildEuropeBorderFlowsSnapshot,
  mapWithConcurrency,
  type LoadScalarFn,
} from "./europe-flows-snapshot.ts";
import { blobPathPhysicalExport, blobPathPhysicalImport } from "./physical-flows-aggregate.ts";

function scalarDoc(mw: number): EntsoeScalarSeriesDoc {
  return {
    data: { "2026-01-01T12:00:00Z": mw },
  };
}

describe("europe-flows-snapshot", () => {
  it("mapWithConcurrency preserves order", async () => {
    const out = await mapWithConcurrency([1, 2, 3, 4], 2, async (n) => n * 2);
    assert.deepEqual(out, [2, 4, 6, 8]);
  });

  it("buildEuropeBorderFlowsSnapshot aggregates borders and zone totals", async () => {
    const loadScalar: LoadScalarFn = async (zone, rawPath) => {
      if (zone === "DE_LU" && rawPath === blobPathPhysicalExport("AT")) {
        return scalarDoc(-1200);
      }
      if (zone === "AT" && rawPath === blobPathPhysicalExport("DE_LU")) {
        return scalarDoc(800);
      }
      if (zone === "DE_LU" && rawPath === blobPathPhysicalImport("AT")) {
        return scalarDoc(300);
      }
      if (zone === "AT" && rawPath === blobPathPhysicalImport("DE_LU")) {
        return scalarDoc(-200);
      }
      return null;
    };

    const snapshot = await buildEuropeBorderFlowsSnapshot(loadScalar);
    const deAt = snapshot.borders.find((b) => b.a === "AT" && b.b === "DE_LU");
    assert.ok(deAt);
    assert.equal(deAt.exportAB, 800);
    assert.equal(deAt.importAB, 1200);
    assert.equal(deAt.netFlowAB, 1200);
    assert.equal(snapshot.zones.DE_LU?.exportTotal, 1200);
    assert.equal(snapshot.zones.DE_LU?.importTotal, 300);
    assert.equal(snapshot.zones.AT?.exportTotal, 800);
    assert.equal(snapshot.zones.AT?.importTotal, 200);
    assert.ok(snapshot.updatedAt);
    assert.ok(snapshot.valueAt);
  });
});
