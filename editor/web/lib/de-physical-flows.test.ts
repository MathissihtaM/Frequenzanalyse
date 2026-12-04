import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchBorderPhysicalFlows } from "./de-physical-flows.ts";

test("concurrent map visits share a request, refresh after expiry and retry failures", async (t) => {
  const body = { scope: "europe", borders: [], zoneTotals: {}, warnings: [] };
  let calls = 0;
  let now = Date.now();
  let fail = false;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    if (String(input).startsWith("https://firebasestorage.googleapis.com/")) {
      return new Response("{}", { status: 404 });
    }
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return new Response(JSON.stringify(fail ? {error: "unavailable"} : body), {status: fail ? 502 : 200});
  });
  const options = {scope: "europe", timeMode: "current"} as const;
  await Promise.all([fetchBorderPhysicalFlows(options), fetchBorderPhysicalFlows(options)]);
  assert.equal(calls, 1);
  await fetchBorderPhysicalFlows(options);
  assert.equal(calls, 1);
  now += 31_000;
  fail = true;
  await assert.rejects(fetchBorderPhysicalFlows(options), /unavailable/);
  fail = false;
  const result = await fetchBorderPhysicalFlows(options);
  assert.equal(calls, 3);
  assert.deepEqual(result, body);
});
