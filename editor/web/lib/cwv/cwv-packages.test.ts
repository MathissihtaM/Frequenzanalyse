import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getContentShell } from "@/lib/content-shell/get-content-shell";
import { collectGuestDashboardBlobPaths, guestDashboardBlobRange } from "@/lib/cwv/guest-dashboard-blob-paths";
import {
  blobSessionCacheKey,
  clearSessionBlobCacheForTests,
  getSessionCachedBlobs,
  setSessionCachedBlob,
} from "@/lib/cwv/entsoe-blob-session-cache";
import {
  CWV_PRECONNECT_FIRESTORE_DASHBOARD,
  CWV_PRECONNECT_STORAGE,
  preconnectOriginsForRoute,
} from "@/lib/cwv/preconnect";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { overviewFetchWindow } from "@/lib/statistics-overview-time";

const FORBIDDEN = [
  "live",
  "Echtzeit",
  "real-time",
  "alle Anlagen",
  "alle Energiedaten",
  "vollständig",
  "complete",
  "every plant",
  "OpenInfraMap",
  "besser als",
  "mehr Datentiefe",
];

function visibleMainTextFromShell(locale: "de" | "en", route: "dashboard" | "map"): string {
  const m = getContentShell(locale);
  if (route === "dashboard") {
    const d = m.dashboard;
    return [
      d.h1,
      d.lead,
      d.sections.market.title,
      d.sections.market.body,
      d.sections.grid.title,
      d.sections.grid.body,
      d.sections.explorer.title,
      d.sections.explorer.body,
      d.sections.related.title,
      ...Object.values(d.links),
      d.sections.sources.title,
      d.sections.sources.body,
      d.skeleton.chart,
      d.skeleton.map,
      d.skeleton.kpis,
    ].join(" ");
  }
  const map = m.map;
  return [
    map.h1,
    map.lead,
    map.sections.layers.title,
    ...map.sections.layers.items,
    map.sections.scope.title,
    map.sections.scope.body,
    map.sections.related.title,
    ...Object.values(map.links),
    map.placeholder,
  ].join(" ");
}

describe("CWV preconnect (PR-CWV-1)", () => {
  it("includes storage origin for dashboard and map", () => {
    assert.equal(CWV_PRECONNECT_STORAGE, true);
    for (const route of ["/dashboard", "/map"] as const) {
      const hrefs = preconnectOriginsForRoute(route).map((o) => o.href);
      assert.ok(hrefs.includes("https://firebasestorage.googleapis.com"));
    }
  });

  it("adds firestore only on dashboard when enabled", () => {
    const dash = preconnectOriginsForRoute("/dashboard").map((o) => o.href);
    const map = preconnectOriginsForRoute("/map").map((o) => o.href);
    if (CWV_PRECONNECT_FIRESTORE_DASHBOARD) {
      assert.ok(dash.includes("https://firestore.googleapis.com"));
    }
    assert.ok(!map.includes("https://firestore.googleapis.com"));
  });
});

describe("content shell copy (PR-CWV-2/3)", () => {
  it("DE dashboard and map shell text meets >=800 chars without forbidden words", () => {
    for (const route of ["dashboard", "map"] as const) {
      const text = visibleMainTextFromShell("de", route);
      assert.ok(text.length >= 800, `${route} DE shell ${text.length} chars`);
      for (const word of FORBIDDEN) {
        if (word === "vollständig" && /ohne Anspruch auf Vollständigkeit/i.test(text)) continue;
        assert.ok(!text.toLowerCase().includes(word.toLowerCase()), `${route}: forbidden "${word}"`);
      }
    }
  });

  it("shell H1 differs from typical page title wording", () => {
    const d = getContentShell("de").dashboard;
    assert.ok(!d.h1.toLowerCase().includes("powermonitor —"));
  });
});

describe("guest dashboard blob paths (PR-CWV-4)", () => {
  it("preloads only the three hero and leading-chart blobs", () => {
    const paths = collectGuestDashboardBlobPaths();
    assert.deepEqual(paths, [
      "generation/actual/B16.json",
      "load/actual_total_load.json",
      "market/prices/day_ahead.json",
    ]);
  });

  it("covers the real eight-day hero window after child mount delay", (t) => {
    const now = Date.parse("2026-10-09T10:20:39.456Z");
    const batch = guestDashboardBlobRange(now);
    t.mock.method(Date, "now", () => now + 90_000);
    const hero = overviewFetchWindow(null);
    assert.ok(Date.parse(batch.from) <= hero.fromMs);
    assert.ok(Date.parse(batch.to) >= hero.toMs);
  });
});

describe("entsoe blob session cache (PR-CWV-4)", () => {
  it("round-trips cached entries by range key", () => {
    clearSessionBlobCacheForTests();
    const key = blobSessionCacheKey({
      path: "market/prices/day_ahead.json",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-08T00:00:00.000Z",
      zone: "DE_LU",
    });
    setSessionCachedBlob(key, {
      path: "market/prices/day_ahead.json",
      ok: true,
      status: 200,
      json: { data: { "2026-01-01T00:00:00.000Z": 1 } },
      zone: "DE_LU",
    });
    const batch = getSessionCachedBlobs(["market/prices/day_ahead.json"], {
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-08T00:00:00.000Z",
      zone: "DE_LU",
    });
    assert.ok(batch);
    assert.equal(batch.length, 1);
    clearSessionBlobCacheForTests();
  });

  it("coalesces child subset loads into the pending dashboard batch", async () => {
    clearSessionBlobCacheForTests();
    const originalFetch = globalThis.fetch;
    let requestCount = 0;
    let resolveResponse!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    globalThis.fetch = async () => {
      requestCount += 1;
      return response;
    };

    const options = {
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-08T00:00:00.000Z",
      zone: "DE_LU",
    };
    const paths = ["market/prices/day_ahead.json", "generation/actual/B16.json"];

    try {
      const dashboardBatch = fetchEntsoeBlobs(paths, options);
      const childOptions = {
        ...options,
        from: "2026-01-01T00:00:01.000Z",
        to: "2026-01-07T23:59:59.000Z",
      };
      const childSubset = fetchEntsoeBlobs([paths[0]!], childOptions);
      assert.equal(requestCount, 1);

      resolveResponse(
        new Response(
          JSON.stringify({
            results: paths.map((path) => ({
              path,
              status: 200,
              json: { data: { "2026-01-01T00:00:00.000Z": 1 } },
            })),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const [allEntries, subsetEntries] = await Promise.all([dashboardBatch, childSubset]);
      assert.equal(allEntries.length, 2);
      assert.deepEqual(subsetEntries.map((entry) => entry.path), [paths[0]]);
      assert.equal(requestCount, 1);

      const cachedSubset = await fetchEntsoeBlobs([paths[1]!], childOptions);
      assert.deepEqual(cachedSubset.map((entry) => entry.path), [paths[1]]);
      assert.equal(requestCount, 1);
    } finally {
      globalThis.fetch = originalFetch;
      clearSessionBlobCacheForTests();
    }
  });

  it("coalesces the hero's actual fetch window into the initial batch", async (t) => {
    clearSessionBlobCacheForTests();
    const now = Date.parse("2026-10-09T10:20:39.456Z");
    const options = { ...guestDashboardBlobRange(now), zone: "DE_LU" };
    const paths = collectGuestDashboardBlobPaths();
    let calls = 0;
    let respond!: (response: Response) => void;
    t.mock.method(globalThis, "fetch", () => {
      calls++;
      return new Promise<Response>((resolve) => { respond = resolve; });
    });
    t.mock.method(Date, "now", () => now + 90_000);
    const { fromMs, toMs } = overviewFetchWindow(null);
    const initial = fetchEntsoeBlobs(paths, options);
    const hero = fetchEntsoeBlobs(paths, {
      zone: "DE_LU",
      from: new Date(fromMs).toISOString(),
      to: new Date(toMs).toISOString(),
    });
    assert.equal(calls, 1, "hero must join the initial request rather than fetch eight days separately");
    respond(Response.json({ results: paths.map((path) => ({
      path, status: 200, json: { data: { "2026-10-09T10:00:00.000Z": 1 } },
    })) }));
    await Promise.all([initial, hero]);
    clearSessionBlobCacheForTests();
  });
});
