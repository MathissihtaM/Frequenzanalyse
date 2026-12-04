import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";
import { fetchGridFirestorePayload, getGridFirestoreProjectId, gridFirestoreEntityUrl } from "./grid-firestore-details.ts";
const savedFetch = globalThis.fetch;
const savedProject = process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
beforeEach(() => { process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = "entsomonitor"; });
afterEach(() => {
  globalThis.fetch = savedFetch;
  if (savedProject === undefined) delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
  else process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = savedProject;
});
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const fields = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).map(([key, entry]) => [key,
  typeof entry === "number" ? { integerValue: String(entry) } : { stringValue: entry }]));
const payload = { canonical_id: "g_abc", entity_type: "generator", name: "Wind turbine", properties: { capacity_kw: 5000 }, observations: [
  { source_id: "official", source_record_id: "42", properties: { hub_height: 125 }, geometry: { type: "Point", coordinates: [6, 50] }, raw: { arbitrary: { nested: [[1, 2], [3, 4]] } } },
  { source_id: "osm", source_record_id: "node/1", raw: { "generator:output:electricity": "5 MW" } },
] };
const json = JSON.stringify(payload);
const base = { schema_version: 1, canonical_id: "g_abc", release_id: "release-1", payload_bytes: Buffer.byteLength(json), payload_sha256: sha(json) };
const parent = (extra: Record<string, unknown> = {}) => ({ fields: fields({ ...base, encoding: "json", content_json: json, ...extra }) });

test("only an explicit valid project and immutable release enable direct document reads", () => {
  assert.equal(getGridFirestoreProjectId(), "entsomonitor");
  assert.equal(gridFirestoreEntityUrl("g_abc", "release-1"), "https://firestore.googleapis.com/v1/projects/entsomonitor/databases/(default)/documents/map_detail_releases/release-1/grid_map_entities/g_abc");
  for (const release of [undefined, "../other", "a/b", "x?token=1"]) assert.throws(() => gridFirestoreEntityUrl("g_abc", release), /pinned_release/);
  for (const id of ["../g", "g/abc", "g?x"]) assert.throws(() => gridFirestoreEntityUrl(id, "release-1"), /canonical_id/);
  process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID = "https://foreign.example";
  assert.throws(getGridFirestoreProjectId, /invalid_project/);
  delete process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID;
  assert.equal(gridFirestoreEntityUrl("g_abc"), null);
});

test("one direct document preserves every source attribute, original geometry and nested arrays", async () => {
  const controller = new AbortController();
  let calls = 0;
  globalThis.fetch = (async (input, init) => {
    calls++;
    assert.equal(input, gridFirestoreEntityUrl("g_abc", "release-1"));
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "force-cache");
    assert.equal(init?.signal, controller.signal);
    return Response.json(parent());
  }) as typeof fetch;
  const response = await fetchGridFirestorePayload("g_abc", "release-1", controller.signal);
  assert.deepEqual(response.value, payload);
  assert.equal(response.content.complete, true);
  assert.equal(calls, 1);
});

test("identity, schema, byte count and content digest are checked before display", async () => {
  for (const [override, error] of [
    [{ release_id: "other" }, /identity_mismatch/], [{ canonical_id: "g_other" }, /identity_mismatch/],
    [{ schema_version: 2 }, /identity_mismatch/], [{ payload_bytes: 1 }, /size_mismatch/],
    [{ payload_sha256: "0".repeat(64) }, /hash_mismatch/], [{ payload_bytes: 9999999999 }, /content_manifest/],
    [{ encoding: "unknown" }, /invalid_encoding/],
  ] as const) {
    globalThis.fetch = (async () => Response.json(parent(override))) as typeof fetch;
    await assert.rejects(fetchGridFirestorePayload("g_abc", "release-1"), error);
  }
  const wrong = JSON.stringify({ ...payload, canonical_id: "g_other" });
  globalThis.fetch = (async () => Response.json(parent({ content_json: wrong, payload_bytes: Buffer.byteLength(wrong), payload_sha256: sha(wrong) }))) as typeof fetch;
  await assert.rejects(fetchGridFirestorePayload("g_abc", "release-1"), /payload_identity_mismatch/);
});

test("oversized records initially return all source credits and fetch original parts only on demand", async () => {
  const summary = { ...payload, observations: payload.observations.map(({ source_id, source_record_id }) => ({ source_id, source_record_id })) };
  const chunks = [json.slice(0, 77), json.slice(77, 199), json.slice(199)];
  const requests: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requests.push(url);
    if (!url.includes("/grid_map_parts/")) return Response.json(parent({ encoding: "json_parts", part_count: chunks.length, summary_json: JSON.stringify(summary) }));
    const index = Number(url.split("/").at(-1));
    return Response.json({ fields: fields({ schema_version: 1, canonical_id: "g_abc", release_id: "release-1", index, part_count: chunks.length, content_json: chunks[index], sha256: sha(chunks[index]) }) });
  }) as typeof fetch;
  const initial = await fetchGridFirestorePayload("g_abc", "release-1");
  assert.deepEqual(initial.value, summary);
  assert.equal(initial.content.complete, false);
  assert.equal(requests.length, 1);
  const full = await fetchGridFirestorePayload("g_abc", "release-1", undefined, true);
  assert.deepEqual(full.value, payload);
  assert.equal(full.content.complete, true);
  assert.equal(requests.length, 5);
  assert.deepEqual(requests.slice(2).map((url) => url.split("/").at(-1)).sort(), ["000000", "000001", "000002"]);
});

test("incorrect part digests, numbering or identities never produce partial originals", async () => {
  for (const override of [{ index: 1 }, { release_id: "release-2" }, { sha256: "0".repeat(64) }]) {
    globalThis.fetch = (async (input) => Response.json(String(input).includes("/grid_map_parts/")
      ? { fields: fields({ schema_version: 1, canonical_id: "g_abc", release_id: "release-1", index: 0, part_count: 1, content_json: json, sha256: sha(json), ...override }) }
      : parent({ encoding: "json_parts", part_count: 1, summary_json: json }))) as typeof fetch;
    await assert.rejects(fetchGridFirestorePayload("g_abc", "release-1", undefined, true), /mismatch/);
  }
});

test("HTTP failures surface without query, list or SQL fallback", async () => {
  const calls: string[] = [];
  globalThis.fetch = (async (url) => { calls.push(String(url)); return new Response("", { status: 404 }); }) as typeof fetch;
  await assert.rejects(fetchGridFirestorePayload("g_abc", "release-1"), /http_404/);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith("https://firestore.googleapis.com/"));
});
