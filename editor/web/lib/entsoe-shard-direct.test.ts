import assert from "node:assert/strict";
import test from "node:test";
import { clearShardDirectCacheForTests, fetchScalarViaShards, SHARD_HISTORY_CACHE_TTL_MS, SHARD_RECENT_CACHE_TTL_MS } from "./entsoe-shard-direct";

const PATH = "generation/actual/B16.json";
const FROM = "2026-10-22T00:00:00Z";
const TO = "2026-11-21T00:00:00Z";
const NOW = Date.parse(TO);
function objectPath(input: RequestInfo | URL): string {
  return decodeURIComponent(new URL(String(input)).pathname.split("/o/")[1]!);
}
function validResponse(path: string): Response {
  return Response.json(path.endsWith("meta.json") ? { title: "Solar", updatedAt: TO }
    : { data: path.includes("10-2026") ? { [FROM]: 10 } : { [TO]: 20 } });
}

test("overlapping concurrent windows share metadata and month requests, then filter independently", async () => {
  clearShardDirectCacheForTests();
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const fetchImpl: typeof fetch = async (input) => {
    const path = objectPath(input); calls.push(path);
    await gate; return validResponse(path);
  };
  const all = fetchScalarViaShards(PATH, FROM, TO, { fetchImpl, now: NOW });
  const narrow = fetchScalarViaShards(PATH, TO, TO, { fetchImpl, now: NOW });
  assert.equal(calls.length, 3);
  release();
  const [full, one] = await Promise.all([all, narrow]);
  assert.deepEqual(full?.data, { [FROM]: 10, [TO]: 20 });
  assert.deepEqual(one?.data, { [TO]: 20 });
  await fetchScalarViaShards(PATH, FROM, TO, { fetchImpl, now: NOW });
  assert.equal(calls.length, 3, "fresh month objects are shared across range changes");
});

test("current metadata/month refresh after a minute and historical corrections after five minutes", async (t) => {
  clearShardDirectCacheForTests();
  let clock = NOW;
  t.mock.method(Date, "now", () => clock);
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const path = objectPath(input); calls.push(path); return validResponse(path);
  };
  const run = () => fetchScalarViaShards(PATH, FROM, TO, { fetchImpl });
  await run();
  clock += SHARD_RECENT_CACHE_TTL_MS + 1;
  await run();
  assert.equal(calls.length, 5);
  assert.equal(calls.filter((p) => p.includes("10-2026")).length, 1);
  clock = NOW + SHARD_HISTORY_CACHE_TTL_MS + 1;
  await run();
  assert.equal(calls.length, 8);
  assert.equal(calls.filter((p) => p.includes("10-2026")).length, 2);
});

test("a missing month with API fallback is probed again after exactly 30 seconds", async (t) => {
  let clock = NOW;
  t.mock.method(Date, "now", () => clock);
  let monthRequests = 0;
  const fetchImpl: typeof fetch = async (input) => {
    const path = objectPath(input);
    if (path.endsWith("meta.json")) return validResponse(path);
    monthRequests++;
    return monthRequests === 1 ? new Response(null, { status: 404 }) : validResponse(path);
  };
  const load = () => fetchScalarViaShards(PATH, TO, TO, { fetchImpl, apiFallback: true });
  assert.equal(await load(), null);
  clock += 29_999;
  assert.equal(await load(), null, "the API still handles the missing month during the retry interval");
  assert.equal(monthRequests, 1);
  clock++;
  assert.deepEqual((await load())?.data, { [TO]: 20 });
  assert.equal(monthRequests, 2);
});

for (const failure of ["503", "404", "json", "shape", "empty"] as const) {
  test(`${failure} shard cannot poison the next successful request`, async () => {
    clearShardDirectCacheForTests();
    let monthCalls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      const path = objectPath(input);
      if (path.endsWith("meta.json")) return validResponse(path);
      monthCalls++;
      if (monthCalls > 1) return validResponse(path);
      if (failure === "503" || failure === "404") return new Response("", { status: Number(failure) });
      if (failure === "json") return new Response("not-json");
      return Response.json(failure === "empty" ? { data: {} } : { data: [] });
    };
    const options = { fetchImpl, now: NOW };
    const first = await fetchScalarViaShards(PATH, TO, TO, options);
    assert.deepEqual(first?.data ?? null, failure === "empty" ? {} : null);
    assert.deepEqual((await fetchScalarViaShards(PATH, TO, TO, options))?.data, { [TO]: 20 });
    assert.equal(monthCalls, 2);
  });
}

test("invalid metadata is retried and cache keys isolate zones", async () => {
  clearShardDirectCacheForTests();
  let metaCalls = 0;
  const fetchImpl: typeof fetch = async (input) => {
    const path = objectPath(input);
    if (path.endsWith("meta.json") && ++metaCalls === 1) return Response.json({});
    return validResponse(path);
  };
  assert.equal(await fetchScalarViaShards(PATH, TO, TO, { fetchImpl, now: NOW }), null);
  assert.ok(await fetchScalarViaShards(PATH, TO, TO, { fetchImpl, now: NOW }));
  assert.ok(await fetchScalarViaShards(`zones/AT/${PATH}`, TO, TO, { fetchImpl, now: NOW }));
  assert.equal(metaCalls, 3);
});

test("bounded object cache evicts old paths instead of growing with every visited statistic", async () => {
  clearShardDirectCacheForTests();
  let calls = 0;
  const fetchImpl: typeof fetch = async (input) => { calls++; return validResponse(objectPath(input)); };
  for (let i = 0; i < 33; i++) await fetchScalarViaShards(`test/${i}.json`, TO, TO, { fetchImpl, now: NOW });
  assert.equal(calls, 66);
  await fetchScalarViaShards("test/0.json", TO, TO, { fetchImpl, now: NOW });
  assert.equal(calls, 68);
});
