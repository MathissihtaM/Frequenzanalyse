import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { clearEntsoeCatalogCacheForTests, ENTSOE_CATALOG_CACHE_TTL_MS, fetchEntsoeCatalog, parseEntsoeChartCatalog } from "./fetch-entsoe-catalog";

function browser(t: TestContext) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { origin: "http://localhost:3000" } } });
  clearEntsoeCatalogCacheForTests();
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
    clearEntsoeCatalogCacheForTests();
  });
}
const ROW = { blob_path: "generation/actual/B16.json", title: "Solar", lookahead_hours: 0 };

test("chart projection retains horizons but removes bulky unused legacy metadata", () => {
  assert.deepEqual(parseEntsoeChartCatalog([{ ...ROW, description: "long", location: [1, 2] }, { title: "invalid" }]), [ROW]);
  assert.equal(parseEntsoeChartCatalog({ error: "broken" }), null);
});

test("concurrent explorer mounts share one compact request, fresh cache, and expiry refresh", async (t) => {
  browser(t);
  let clock = 1000;
  t.mock.method(Date, "now", () => clock);
  let calls = 0;
  let release!: (r: Response) => void;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    assert.equal(new URL(String(input)).searchParams.get("fields"), "chart");
    calls++;
    return calls === 1 ? new Promise<Response>((resolve) => { release = resolve; }) : Response.json([ROW]);
  });
  const a = fetchEntsoeCatalog(); const b = fetchEntsoeCatalog();
  assert.equal(calls, 1);
  release(Response.json([{ ...ROW, description: "legacy" }]));
  assert.deepEqual(await a, [ROW]); assert.deepEqual(await b, [ROW]);
  await fetchEntsoeCatalog(); assert.equal(calls, 1);
  clock += ENTSOE_CATALOG_CACHE_TTL_MS + 1;
  await fetchEntsoeCatalog(); assert.equal(calls, 2);
});

for (const failure of ["503", "json", "shape", "empty"] as const) {
  test(`catalog ${failure} responses are retried on the next mount`, async (t) => {
    browser(t); let calls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      if (++calls > 1) return Response.json([ROW]);
      if (failure === "503") return new Response("", { status: 503 });
      if (failure === "json") return new Response("not-json");
      return Response.json(failure === "empty" ? [] : { error: "broken" });
    });
    assert.deepEqual(await fetchEntsoeCatalog(), failure === "empty" ? [] : null);
    assert.deepEqual(await fetchEntsoeCatalog(), [ROW]); assert.equal(calls, 2);
  });
}
