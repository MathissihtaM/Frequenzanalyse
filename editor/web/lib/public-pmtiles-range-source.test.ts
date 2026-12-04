import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicPmtilesRangeSource } from "./public-pmtiles-range-source";

test("public archive ranges survive navigation but follow archive updates and storage policy", async () => {
  const storage = new Map<string, Response>();
  const originalFetch = globalThis.fetch;
  const oldCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
  const oldLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  let calls = 0;
  let version = 1;
  let cacheControl = "private, max-age=0";
  const etag = () => '"' + version + '"';
  Object.defineProperty(globalThis, "location", { configurable: true, value: new URL("https://example.org") });
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { open: async () => ({
    match: async (key: string) => storage.get(key)?.clone(),
    put: async (key: string, value: Response) => { storage.set(key, value); },
  }) } });
  globalThis.fetch = async (_url, options) => {
    calls++;
    const range = new Headers(options?.headers).get("range")!;
    const [from, to] = range.slice(6).split("-").map(Number);
    return new Response(new Uint8Array(to! - from! + 1).fill(version), {
      status: 206, headers: { etag: etag(), "cache-control": cacheControl },
    });
  };
  const url = "https://firebasestorage.googleapis.com/v0/b/example/o/tiles%2Fmastr-pv.pmtiles?alt=media";
  const visit = async (archive = url) => {
    const source = new PublicPmtilesRangeSource(archive);
    const header = await source.getBytes(0, 16384);
    const { data } = await source.getBytes(20000, 100000, undefined, header.etag);
    assert.equal(new Uint8Array(data)[0], version);
  };
  try {
    await visit();
    await visit();
    assert.equal(calls, 3);
    version++;
    await visit();
    assert.equal(calls, 5);
    cacheControl = "no-store";
    await visit();
    await visit();
    assert.equal(calls, 9);
    cacheControl = "public";
    await visit(url + "&token=private");
    await visit(url + "&token=private");
    assert.equal(calls, 13);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, descriptor] of [["caches", oldCaches], ["location", oldLocation]] as const) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
