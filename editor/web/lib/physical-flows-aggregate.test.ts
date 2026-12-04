import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  type BlobRow,
  aggregateEuropePhysicalFlowsFromSnapshot,
  aggregateEuropePhysicalFlowsFromBlobMap,
  borderFlowDetailHref,
  blobPathPhysicalExport,
  completenessEndPerBorderPair,
  dominantBorderDirection,
  europeBorderFlowEndpoints,
  findMapCurrentReferenceTimeFromBorders,
  mapReferenceTimesMatch,
  netFlowABSigned,
  parseBorderFlowDetailZones,
  physicalFlowBlobPathsForZone,
  uniqueSyncBorderPairs,
  zoneBlobRowKey,
  zoneFromUrlSegment,
  zonePhysicalFlowsFromEurope,
  zoneTotalsFromDisplayedEuropeBorders,
  zoneToUrlSegment,
} from "./physical-flows-aggregate.ts";
import { SYNC_ZONE_CODES } from "./zone-registry.generated.ts";

describe("physical-flows-aggregate (zones)", () => {
  it("physicalFlowBlobPathsForZone returns export+import per neighbor", () => {
    const paths = physicalFlowBlobPathsForZone("AT");
    assert.ok(paths.some((p) => p.includes("export_to_DE_LU")));
    assert.ok(paths.some((p) => p.includes("import_from_DE_LU")));
    assert.equal(paths.length % 2, 0);
  });

  it("uniqueSyncBorderPairs has each edge once", () => {
    const pairs = uniqueSyncBorderPairs();
    assert.ok(pairs.length > 50);
    const keys = new Set(pairs.map(([a, b]) => [a, b].sort().join("|")));
    assert.equal(keys.size, pairs.length);
    for (const [a, b] of pairs) {
      assert.ok(SYNC_ZONE_CODES.includes(a));
      assert.ok(SYNC_ZONE_CODES.includes(b));
    }
  });

  it("zone URL segments round-trip", () => {
    assert.equal(zoneToUrlSegment("DE_LU"), "de-lu");
    assert.equal(zoneFromUrlSegment("de-lu"), "DE_LU");
    assert.equal(zoneFromUrlSegment("dk-1"), "DK_1");
  });

  it("dominantBorderDirection picks larger magnitude", () => {
    assert.equal(dominantBorderDirection(100, 50), "export");
    assert.equal(dominantBorderDirection(30, 80), "import");
    assert.equal(dominantBorderDirection(10, 10), "export");
  });

  it("netFlowABSigned uses ENTSO-E export sign", () => {
    assert.equal(netFlowABSigned(800, -1200), 1200);
    assert.equal(netFlowABSigned(-1200, 800), -1200);
    assert.equal(netFlowABSigned(-500, null), -500);
    assert.equal(netFlowABSigned(null, 400), -400);
  });

  it("europeBorderFlowEndpoints follows netFlowAB sign", () => {
    const ep = europeBorderFlowEndpoints({
      a: "AT",
      b: "DE_LU",
      exportAB: 800,
      importAB: 1200,
      netFlowAB: 1200,
    });
    assert.equal(ep.from, "AT");
    assert.equal(ep.to, "DE_LU");
    assert.equal(ep.value, 1200);
    const rev = europeBorderFlowEndpoints({
      a: "AT",
      b: "DE_LU",
      exportAB: 800,
      importAB: 1200,
      netFlowAB: -900,
    });
    assert.equal(rev.from, "DE_LU");
    assert.equal(rev.to, "AT");
    assert.equal(rev.value, 900);
  });

  it("zoneTotalsFromDisplayedEuropeBorders matches one arrow per border", () => {
    const totals = zoneTotalsFromDisplayedEuropeBorders([
      { a: "AT", b: "DE_LU", exportAB: 800, importAB: 1200, netFlowAB: 1200 },
      { a: "AT", b: "CZ", exportAB: 500, importAB: 200, netFlowAB: 500 },
    ]);
    assert.equal(totals.DE_LU?.exportTotal, 0);
    assert.equal(totals.DE_LU?.importTotal, 1200);
    assert.equal(totals.AT?.exportTotal, 500 + 1200);
    assert.equal(totals.AT?.importTotal, 0);
    assert.equal(totals.CZ?.exportTotal, 0);
    assert.equal(totals.CZ?.importTotal, 500);
  });

  it("aggregateEuropePhysicalFlowsFromBlobMap aggregates border means", () => {
    const byZonePath = new Map<string, BlobRow>([
      [
        zoneBlobRowKey("AT", blobPathPhysicalExport("DE_LU")),
        { ok: true, doc: { data: { "2026-01-01T00:00:00Z": 100, "2026-01-01T01:00:00Z": 200 } } },
      ],
      [
        zoneBlobRowKey("DE_LU", blobPathPhysicalExport("AT")),
        { ok: true, doc: { data: { "2026-01-01T00:00:00Z": 50, "2026-01-01T01:00:00Z": 80 } } },
      ],
    ]);
    const out = aggregateEuropePhysicalFlowsFromBlobMap(byZonePath, {
      timeMode: "range",
      stat: "mean",
    });
    const border = out.borders.find((b) => b.a === "AT" && b.b === "DE_LU");
    assert.ok(border);
    assert.equal(border.exportAB, 150);
    assert.equal(border.importAB, 65);
    assert.equal(out.scope, "europe");
  });

  it("completenessEndPerBorderPair uses min of both export series ends", () => {
    const byZonePath = new Map<string, BlobRow>([
      [
        zoneBlobRowKey("AT", blobPathPhysicalExport("DE_LU")),
        { ok: true, doc: { data: { "2026-01-01T10:00:00Z": 100 } } },
      ],
      [
        zoneBlobRowKey("DE_LU", blobPathPhysicalExport("AT")),
        { ok: true, doc: { data: { "2026-01-01T12:00:00Z": 50 } } },
      ],
    ]);
    assert.equal(
      completenessEndPerBorderPair(byZonePath, "AT", "DE_LU"),
      Date.parse("2026-01-01T10:00:00Z"),
    );
  });

  it("completenessEndPerBorderPair uses the available direction", () => {
    const byZonePath = new Map<string, BlobRow>([
      [
        zoneBlobRowKey("AT", blobPathPhysicalExport("DE_LU")),
        { ok: true, doc: { data: { "2026-01-01T10:00:00Z": 100 } } },
      ],
    ]);
    assert.equal(completenessEndPerBorderPair(byZonePath, "AT", "DE_LU"), Date.parse("2026-01-01T10:00:00Z"));
  });

  it("findMapCurrentReferenceTimeFromBorders uses latest timestamp covered by 90% of borders", () => {
    const tEarly = Date.parse("2026-01-01T10:00:00Z");
    const tLate = Date.parse("2026-01-05T10:00:00Z");
    const byZonePath = new Map<string, { ok: boolean; doc: { data: Record<string, number> } }>();
    const pairs = uniqueSyncBorderPairs().slice(0, 10);
    for (let i = 0; i < pairs.length; i++) {
      const [a, b] = pairs[i]!;
      const t = i < 9 ? tEarly : tLate;
      const iso = new Date(t).toISOString();
      byZonePath.set(zoneBlobRowKey(a, blobPathPhysicalExport(b)), {
        ok: true,
        doc: { data: { "2025-12-25T00:00:00Z": 1, [iso]: 100 } },
      });
      byZonePath.set(zoneBlobRowKey(b, blobPathPhysicalExport(a)), {
        ok: true,
        doc: { data: { "2025-12-25T00:00:00Z": 1, [iso]: 50 } },
      });
    }
    const tRef = findMapCurrentReferenceTimeFromBorders(byZonePath, 0.9);
    assert.equal(tRef, tEarly);
  });

  it("mapReferenceTimesMatch compares instants regardless of ISO formatting", () => {
    assert.equal(
      mapReferenceTimesMatch("2026-01-01T10:00:00Z", "2026-01-01T10:00:00.000Z"),
      true,
    );
    assert.equal(mapReferenceTimesMatch("2026-01-01T10:00:00Z", "2026-01-01T11:00:00Z"), false);
    assert.equal(mapReferenceTimesMatch(undefined, "2026-01-01T10:00:00Z"), false);
  });

  it("aggregateEuropePhysicalFlowsFromBlobMap current uses explicit tRef", () => {
    const tRef = Date.parse("2026-01-01T01:00:00Z");
    const byZonePath = new Map<string, BlobRow>([
      [
        zoneBlobRowKey("AT", blobPathPhysicalExport("DE_LU")),
        { ok: true, doc: { data: { "2026-01-01T00:00:00Z": 100, "2026-01-01T01:00:00Z": 200 } } },
      ],
      [
        zoneBlobRowKey("DE_LU", blobPathPhysicalExport("AT")),
        { ok: true, doc: { data: { "2026-01-01T00:00:00Z": 50, "2026-01-01T01:00:00Z": 80 } } },
      ],
    ]);
    const out = aggregateEuropePhysicalFlowsFromBlobMap(byZonePath, {
      timeMode: "current",
      stat: "mean",
      tRef,
    });
    const border = out.borders.find((b) => b.a === "AT" && b.b === "DE_LU");
    assert.ok(border);
    assert.equal(border.exportAB, 200);
    assert.equal(border.importAB, 80);
    assert.equal(out.valueAt, "2026-01-01T01:00:00.000Z");
  });

  it("aggregateEuropePhysicalFlowsFromSnapshot", () => {
    const out = aggregateEuropePhysicalFlowsFromSnapshot({
      updatedAt: "2026-01-01T00:00:00Z",
      borders: [{ a: "DE_LU", b: "AT", exportAB: 100, importAB: 50 }],
      zones: { DE_LU: { exportTotal: 100, importTotal: 50 } },
    });
    assert.equal(out.scope, "europe");
    assert.equal(out.borders.length, 1);
    assert.equal(out.borders[0]?.netFlowAB, 100);
    assert.equal(out.zoneTotals.DE_LU?.exportTotal, 100);
  });

  it("borderFlowDetailHref and parseBorderFlowDetailZones", () => {
    assert.equal(
      borderFlowDetailHref("DE_LU", "AT"),
      "/statistics/international/flows/border?zone=DE_LU&counterpart=AT",
    );
    assert.deepEqual(parseBorderFlowDetailZones("DE_LU", "AT"), {
      focusZone: "DE_LU",
      counterpart: "AT",
    });
    assert.equal(parseBorderFlowDetailZones("DE_LU", "ES"), null);
  });

  it("zonePhysicalFlowsFromEurope derives flows for focus zone neighbors", () => {
    const europe = aggregateEuropePhysicalFlowsFromSnapshot({
      borders: [
        { a: "AT", b: "DE_LU", exportAB: 800, importAB: 600 },
        { a: "AT", b: "CZ", exportAB: 100, importAB: 200 },
      ],
      zones: {},
    });
    const z = zonePhysicalFlowsFromEurope(europe, "AT");
    assert.equal(z.focusZone, "AT");
    assert.equal(z.exportFlows.find((f) => f.counterpart === "DE_LU")?.value, 800);
    assert.equal(z.importFlows.find((f) => f.counterpart === "DE_LU"), undefined);
    assert.equal(z.exportFlows.find((f) => f.counterpart === "CZ"), undefined);
    assert.equal(z.importFlows.find((f) => f.counterpart === "CZ")?.value, 200);
  });
});


describe("current flow observations", () => {
  it("keeps the direction, age and real timestamp when selecting a zone", () => {
    const zone = zonePhysicalFlowsFromEurope({ borders: [
      { a: "AT", b: "DE_LU", exportAB: 500, importAB: 0, netFlowAB: -500,
        valueAt: "2026-09-16T22:30:00Z", isStale: false },
      { a: "FR", b: "DE_LU", exportAB: 100, importAB: 0, netFlowAB: 100,
        valueAt: "2026-09-16T10:00:00Z", isStale: true },
    ], valueAt: "2026-09-16T22:45:00Z" }, "DE_LU");
    assert.equal(zone.exportFlows[0]?.counterpart, "AT");
    assert.equal(zone.exportFlows[0]?.value, 500);
    assert.equal(zone.importFlows[0]?.counterpart, "FR");
    assert.equal(zone.importFlows[0]?.isStale, true);
    assert.equal(zone.importFlows[0]?.valueAt, "2026-09-16T10:00:00Z");
    assert.equal(zone.staleBorders, 1);
    assert.equal(zone.valueAt, "2026-09-16T22:30:00Z");
  });
});

it("every border shown on the map opens a detail page in both directions", () => {
  for (const [a, b] of uniqueSyncBorderPairs()) {
    for (const [from, to] of [[a,b], [b,a]]) {
      const url = new URL(borderFlowDetailHref(from!, to!), "https://powermonitor.net");
      assert.deepEqual(parseBorderFlowDetailZones(url.searchParams.get("zone"), url.searchParams.get("counterpart")), {focusZone: from, counterpart: to});
    }
  }
});
