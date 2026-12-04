import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SYNC_ZONE_CODES } from "./zone-registry.generated";

import {
  findMapCurrentReferenceTimeFromZoneSeries,
  aggregateScalarDocAtReferenceTime,
  blobChoroplethStatFromFlowStat,
} from "./zone-map-values-aggregate.ts";

describe("zone-map-values-aggregate (current tRef)", () => {
  it("findMapCurrentReferenceTimeFromZoneSeries uses the latest timestamp shared by 90% of zones", () => {
    const tEarly = Date.parse("2026-01-01T10:00:00Z");
    const tLate = Date.parse("2026-01-05T10:00:00Z");
    const zones = Array.from({ length: 10 }, (_, i) => ({
      zone: SYNC_ZONE_CODES[i]!,
      points: [{ t: tEarly - 7 * 86400000, mw: 0 }, { t: i < 9 ? tEarly : tLate, mw: 1 }],
    }));
    const tRef = findMapCurrentReferenceTimeFromZoneSeries(zones, 0.9);
    assert.equal(tRef, tEarly);
  });

  it("aggregateScalarDocAtReferenceTime picks nearest point to tRef", () => {
    const doc = {
      data: {
        "2026-01-01T10:00:00Z": 10,
        "2026-01-01T11:00:00Z": 20,
      },
    };
    const tRef = Date.parse("2026-01-01T10:30:00Z");
    assert.equal(aggregateScalarDocAtReferenceTime(doc, tRef, {}), 10);
  });

  it("blobChoroplethStatFromFlowStat maps flow-only stats to mean", () => {
    assert.equal(blobChoroplethStatFromFlowStat("mean"), "mean");
    assert.equal(blobChoroplethStatFromFlowStat("median"), "median");
    assert.equal(blobChoroplethStatFromFlowStat("max_export"), "mean");
    assert.equal(blobChoroplethStatFromFlowStat("max_import_gesamt"), "mean");
  });
});

it("does not display a week-old value at today's reference time", () => {
  assert.equal(aggregateScalarDocAtReferenceTime({ data: { "2026-01-01T00:00:00Z": 99 } }, Date.parse("2026-01-08T00:00:00Z"), {}), null);
});
