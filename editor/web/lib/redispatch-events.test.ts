import test from "node:test";
import assert from "node:assert/strict";

import { fetchRedispatchEvents } from "./redispatch-events";

const document = {
  data: {
    "2026-11-25T00:00:00Z#0": {
      begin: "2026-11-25T00:00:00Z",
      end: "2026-11-25T01:00:00Z",
      plant: "Test plant",
      direction: "Erhöhung",
      reason: "test",
    },
  },
};

test("deduplicates concurrent identical loads but allows a later refresh", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { ok: true, json: async () => document } as Response;
  };
  try {
    const options = { from: "2026-11-25T00:00:00.000Z", to: "2026-11-25T02:00:00.000Z" };
    const [first, second] = await Promise.all([fetchRedispatchEvents(options), fetchRedispatchEvents(options)]);
    assert.equal(calls, 1);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    await fetchRedispatchEvents(options);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not retain failed loads, so refresh can retry", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: false, json: async () => ({}) } as Response;
  };
  try {
    const options = { from: "2026-11-25T03:00:00.000Z", to: "2026-11-25T04:00:00.000Z" };
    const first = await fetchRedispatchEvents(options);
    const second = await fetchRedispatchEvents(options);
    assert.equal(first.ok, false);
    assert.equal(second.ok, false);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
