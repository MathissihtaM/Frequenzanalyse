import assert from "node:assert/strict";
import test from "node:test";

import { applyBlobEntriesToSources, fetchBlobsForSources } from "@/lib/fetch-catalog-blobs";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import { resolveZoneBlobPath } from "@/lib/zone-labels";

const SOLAR_PATH = "generation/actual/B16.json";
const SAMPLE_HOUR = "2025-07-15T12:00:00Z";
const RANGE = {
  from: "2025-07-15T12:00:00.000Z",
  to: "2025-07-15T13:00:00.000Z",
};

function scalarAtHour(data: Record<string, unknown> | undefined, hour: string): number | null {
  const v = data?.[hour];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

test("resolveZoneBlobPath prefixes non-DE_LU storage paths", () => {
  assert.equal(resolveZoneBlobPath(SOLAR_PATH, "AT"), "zones/AT/generation/actual/B16.json");
  assert.equal(resolveZoneBlobPath(SOLAR_PATH, "DE_LU"), SOLAR_PATH);
});

test("applyBlobEntriesToSources maps zone-scoped blob results to distinct source keys", () => {
  const sources = [
    { catalogId: "AT.gen.B16", zone: "AT" },
    { catalogId: "FR.gen.B16", zone: "FR" },
  ] as const;
  const processed = applyBlobEntriesToSources(sources, [
    {
      path: SOLAR_PATH,
      zone: "AT",
      ok: true,
      status: 200,
      json: { data: { [SAMPLE_HOUR]: 2904 } },
    },
    {
      path: SOLAR_PATH,
      zone: "FR",
      ok: true,
      status: 200,
      json: { data: { [SAMPLE_HOUR]: 14125.38 } },
    },
  ]);
  const atKey = explorerSourceKey("AT.gen.B16", "AT");
  const frKey = explorerSourceKey("FR.gen.B16", "FR");
  assert.equal(processed.rawById[atKey]?.[0]?.mw, 2904);
  assert.equal(processed.rawById[frKey]?.[0]?.mw, 14125.38);
  assert.notEqual(processed.rawById[atKey]?.[0]?.mw, processed.rawById[frKey]?.[0]?.mw);
});

function hourMs(iso: string): number {
  return Date.parse(iso);
}

test("live API: solar at one hour differs between DE_LU, AT and FR", async (t) => {
  const base = process.env.ENTSOE_API_BASE_URL?.trim();
  if (!base) {
    t.skip("ENTSOE_API_BASE_URL not set");
    return;
  }

  const sources = [
    { catalogId: "gen.B16", zone: "DE_LU" },
    { catalogId: "AT.gen.B16", zone: "AT" },
    { catalogId: "FR.gen.B16", zone: "FR" },
  ] as const;

  const entries = await fetchBlobsForSources(sources, RANGE);
  const processed = applyBlobEntriesToSources(sources, entries);

  const sampleMs = hourMs(SAMPLE_HOUR);
  const deMw = processed.rawById[explorerSourceKey("gen.B16", "DE_LU")]?.find(
    (p) => p.t === sampleMs,
  )?.mw;
  const atMw = processed.rawById[explorerSourceKey("AT.gen.B16", "AT")]?.find(
    (p) => p.t === sampleMs,
  )?.mw;
  const frMw = processed.rawById[explorerSourceKey("FR.gen.B16", "FR")]?.find(
    (p) => p.t === sampleMs,
  )?.mw;

  assert.ok(deMw != null && deMw > 0, `DE_LU solar missing at ${SAMPLE_HOUR}`);
  assert.ok(atMw != null && atMw > 0, `AT solar missing at ${SAMPLE_HOUR}`);
  assert.ok(frMw != null && frMw > 0, `FR solar missing at ${SAMPLE_HOUR}`);

  assert.notEqual(deMw, atMw, `DE_LU (${deMw}) must differ from AT (${atMw}) at ${SAMPLE_HOUR}`);
  assert.notEqual(deMw, frMw, `DE_LU (${deMw}) must differ from FR (${frMw}) at ${SAMPLE_HOUR}`);
  assert.notEqual(atMw, frMw, `AT (${atMw}) must differ from FR (${frMw}) at ${SAMPLE_HOUR}`);

  // Sanity: AT is much smaller than DE; FR is in between.
  assert.ok(atMw! < deMw!, "AT solar should be below DE_LU at sample hour");
  assert.ok(frMw! < deMw!, "FR solar should be below DE_LU at sample hour");
});

test("live API storage paths return distinct scalar maps per zone", async (t) => {
  const base = process.env.ENTSOE_API_BASE_URL?.trim();
  if (!base) {
    t.skip("ENTSOE_API_BASE_URL not set");
    return;
  }

  const root = base.replace(/\/$/, "");
  const sp = new URLSearchParams();
  sp.append("path", resolveZoneBlobPath(SOLAR_PATH, "DE_LU"));
  sp.append("path", resolveZoneBlobPath(SOLAR_PATH, "AT"));
  sp.append("path", resolveZoneBlobPath(SOLAR_PATH, "FR"));
  sp.set("from", RANGE.from);
  sp.set("to", RANGE.to);

  const res = await fetch(`${root}/blobs?${sp.toString()}`);
  assert.ok(res.ok, `blobs request failed: ${res.status}`);
  const payload = (await res.json()) as {
    results?: Array<{ path: string; json: { data?: Record<string, number> } }>;
  };

  const byPath = Object.fromEntries(
    (payload.results ?? []).map((r) => [r.path, scalarAtHour(r.json.data, SAMPLE_HOUR)]),
  );

  const de = byPath[resolveZoneBlobPath(SOLAR_PATH, "DE_LU")];
  const at = byPath[resolveZoneBlobPath(SOLAR_PATH, "AT")];
  const fr = byPath[resolveZoneBlobPath(SOLAR_PATH, "FR")];

  assert.ok(de != null && at != null && fr != null);
  assert.notEqual(de, at);
  assert.notEqual(de, fr);
  assert.notEqual(at, fr);
});
