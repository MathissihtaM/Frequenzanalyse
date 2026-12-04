import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import type { GridSearchHit } from "./grid-data.ts";
import { createGridStaticSearchClient, gridSearchTokenBucket, normalizeGridSearchText, parseGridStaticSearchTransport } from "./grid-static-search.ts";
const RID = "search-pinned", BASE = `https://powermonitor.net/map-data/releases/${RID}`;
type Row = GridSearchHit & { terms?: string };
type Proof = { file: string; bytes: number; sha256: string; count: number; name_count?: number };
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const json = (value: unknown) => JSON.stringify(value) + "\n";
const bucket = (token: string) => sha([...token].slice(0, 2).join("")).slice(0, 2);
const row = (ordinal: number, name: string, sources = ["official"]): Row => ({ canonical_id: `g_${ordinal.toString(16).padStart(24, "0")}`, name,
  entity_type: "generator", lon: 6 + ordinal / 1_000_000, lat: 50, source_ids: sources, properties: { power: 5700, energy_type: "wind" } });
function fixture(rows: Row[], mutate?: (index: Record<string, unknown>, files: Map<string, string>) => void) {
  const files = new Map<string, string>(), terms = new Map<string, number[]>(), sources = new Map<string, number[]>();
  const write = (file: string, value: unknown, count: number): Proof => {
    const raw = json(value); files.set(file, raw); return { file, bytes: Buffer.byteLength(raw), sha256: sha(raw), count };
  };
  rows.forEach((record, ordinal) => {
    for (const word of new Set(normalizeGridSearchText(`${record.name} ${record.terms ?? ""}`).split(" "))) if (word) terms.set(word, [...(terms.get(word) ?? []), ordinal]);
    for (const id of record.source_ids) sources.set(id, [...(sources.get(id) ?? []), ordinal]);
  });
  const groups = new Map<string, Record<string, number[]>>();
  for (const [term, postings] of terms) { const key = bucket(term), group = groups.get(key) ?? {}; group[term] = postings; groups.set(key, group); }
  const names = new Map<string, Record<string, number[]>>();
  rows.forEach((record, ordinal) => {
    const name = normalizeGridSearchText(record.name), key = bucket(name.split(" ")[0]), group = names.get(key) ?? {};
    group[name] = [...(group[name] ?? []), ordinal]; names.set(key, group);
    if (!groups.has(key)) groups.set(key, {});
  });
  const termFiles = Object.fromEntries([...groups].map(([key, group]) => [key, write(`search-${RID}-terms-${key}.json`,
    { version: 1, release_id: RID, terms: group, names: names.get(key) ?? {} }, Object.values(group).reduce((sum, values) => sum + values.length, 0))]));
  for (const [key, proof] of Object.entries(termFiles)) proof.name_count = Object.values(names.get(key) ?? {}).reduce((sum, values) => sum + values.length, 0);
  const recordFiles: Record<string, Proof> = {};
  for (let start = 0; start < rows.length; start += 512) {
    const records = rows.slice(start, start + 512).map(({ terms: unusedTerms, ...record }) => { void unusedTerms; return record; });
    recordFiles[start / 512] = write(`search-${RID}-records-${String(start / 512).padStart(6, "0")}.json`, { version: 1, release_id: RID, offset: start, records }, records.length);
  }
  const sourceFiles = Object.fromEntries([...sources].map(([source_id, ids]) => [source_id,
    write(`search-${RID}-sources-${sha(source_id)}.json`, { version: 1, release_id: RID, source_id, ids }, ids.length)]));
  const index = { version: 1, release_id: RID, normalization: "nfkd_lower_alnum_v1", single_character_tokens: "exact", name_priority: "normalized_name_v1", partial: false,
    records_page_size: 512, record_count: rows.length, terms: termFiles, records: recordFiles, sources: sourceFiles };
  mutate?.(index, files);
  const raw = json(index); files.set("manifest.json", raw);
  const transport = { kind: "static-search", manifest: "search/manifest.json", bytes: Buffer.byteLength(raw), sha256: sha(raw) };
  const config = parseGridStaticSearchTransport(transport, RID, BASE), requests: { url: string; init?: RequestInit }[] = [];
  const fetchData = (async (input, init) => {
    const url = String(input); requests.push({ url, init }); assert.ok(url.startsWith(`${BASE}/search/`));
    const raw = files.get(url.slice(`${BASE}/search/`.length)); return raw === undefined ? new Response("missing", { status: 404 }) : new Response(raw);
  }) as typeof fetch;
  return { files, config, requests, fetchData, transport };
}
function rewriteFile(index: Record<string, unknown>, files: Map<string, string>, section: "terms" | "records" | "sources", key: string, change: (value: Record<string, unknown>) => void) {
  const proof = (index[section] as Record<string, Proof>)[key], value = JSON.parse(files.get(proof.file)!) as Record<string, unknown>; change(value);
  const raw = json(value); files.set(proof.file, raw); proof.bytes = Buffer.byteLength(raw); proof.sha256 = sha(raw);
}

test("normalization and UTF-8 two-codepoint buckets match the exporter across languages", async () => {
  assert.equal(normalizeGridSearchText("Électricité Straße — κόσμος Ångström"), "electricite strasse κοσμοσ angstrom");
  assert.equal(normalizeGridSearchText("  Ö  １２  foo_bar/SEE-123 "), "o 12 foo bar see 123");
  for (const token of ["block", "g", "κω", "𐐨x"]) assert.equal(await gridSearchTokenBucket(token), bucket(token));
});
test("static descriptor stays under the exact immutable site release", () => {
  const transport = { kind: "static-search", manifest: "search/manifest.json", bytes: 10, sha256: "a".repeat(64) };
  assert.equal(parseGridStaticSearchTransport(transport, RID, `/map-data/releases/${RID}`).manifest_url, `${BASE}/search/manifest.json`);
  for (const base of [BASE + "/../other", BASE + "?token=x", BASE + "#fragment", BASE.replace(RID, "other"), "https://user@example.org" + new URL(BASE).pathname]) assert.throws(() => parseGridStaticSearchTransport(transport, RID, base), /invalid_search_base/);
  for (const extra of [{ manifest: "../manifest.json" }, { manifest: "https://foreign.example/search.json" }, { manifest: "search/manifest.json?x=1" }, { bytes: 0 }, { sha256: "A".repeat(64) }, { token: "unnecessary" }]) assert.throws(() => parseGridStaticSearchTransport({ ...transport, ...extra }, RID, BASE), /invalid_search_transport/);
});
test("AND prefixes include aliases and identifiers without publishing repeated search text", async () => {
  const records = [row(0, "Other Wind Farm"), { ...row(1, "Weisweiler"), terms: "RWE Kraftwerk Block G SEE972465299193" }, row(2, "Weisweiler Solar")];
  const fx = fixture(records), search = createGridStaticSearchClient({ fetch: fx.fetchData });
  assert.deepEqual((await search(fx.config, "rwe kraft")).map((value) => value.canonical_id), [records[1].canonical_id]);
  assert.equal((await search(fx.config, "SEE9724652"))[0].name, "Weisweiler");
  assert.deepEqual(await search(fx.config, "rwe solar"), []);
  assert.ok([...fx.files.values()].every((raw) => !raw.includes("search_text")));
  assert.ok(fx.requests.every(({ init }) => init?.credentials === "omit" && init.cache === "force-cache" && init.redirect === "error"));
  assert.ok(fx.requests.every(({ url }) => !url.includes("/search?")));
});
test("Block G uses an exact single-character word and canonical ID prefixes are removed", async () => {
  const records = [row(0, "Block G"), row(1, "Block Gas"), { ...row(2, "Block H"), terms: "abcd1234" }];
  const fx = fixture(records), search = createGridStaticSearchClient({ fetch: fx.fetchData });
  assert.deepEqual((await search(fx.config, "Block G")).map((value) => value.name), ["Block G"]);
  assert.equal((await search(fx.config, "grid:g_abcd1234"))[0].name, "Block H");
  assert.equal((await search(fx.config, "rg_abcd1234"))[0].name, "Block H");
  const before = fx.requests.length; assert.deepEqual(await search(fx.config, "g"), []); assert.equal(fx.requests.length, before);
});
test("source OR is intersected before record pages and cannot lose a later matching document", async () => {
  const records = Array.from({ length: 1030 }, (_, ordinal) => row(ordinal, "Wind Plant", ordinal === 1028 ? ["enexis"] : ordinal === 1029 ? ["liander"] : ["osm"]));
  const fx = fixture(records), search = createGridStaticSearchClient({ fetch: fx.fetchData });
  const results = await search(fx.config, "wind", { sourceIds: ["liander", "enexis"] });
  assert.deepEqual(results.map((value) => value.canonical_id).sort(), [records[1028].canonical_id, records[1029].canonical_id]);
  assert.equal(fx.requests.filter(({ url }) => url.includes("-records-")).length, 1);
  assert.ok(fx.requests.some(({ url }) => url.endsWith("records-000002.json")));
  assert.deepEqual(await search(fx.config, "wind", { sourceIds: ["constructor"] }), []);
});
test("successful immutable files are cached; failures do not poison a later request", async () => {
  const fx = fixture([row(0, "Nordex Wind")]); let fail = true;
  const search = createGridStaticSearchClient({ fetch: (async (input, init) => {
    if (fail && String(input).includes("-terms-")) { fail = false; return new Response("busy", { status: 503 }); } return fx.fetchData(input, init);
  }) as typeof fetch });
  await assert.rejects(search(fx.config, "nordex"), /http_503/);
  assert.equal((await search(fx.config, "nordex"))[0].name, "Nordex Wind");
  const requests = fx.requests.length; await search(fx.config, "nordex"); assert.equal(fx.requests.length, requests);
});
test("abort forwards to requests and a cancelled query leaves no failed cache entry", async () => {
  const fx = fixture([row(0, "Wind")]), controller = new AbortController();
  const search = createGridStaticSearchClient({ fetch: (async (input, init) => {
    if (init?.signal === controller.signal) { controller.abort(); init.signal.throwIfAborted(); } return fx.fetchData(input, init);
  }) as typeof fetch });
  await assert.rejects(search(fx.config, "wind", { signal: controller.signal }), { name: "AbortError" });
  assert.equal((await search(fx.config, "wind"))[0].name, "Wind");
});
test("corrupt bytes, wrong release, partial indexes and traversal fail before record selection", async () => {
  const fx = fixture([row(0, "Wind")]); fx.files.set("manifest.json", fx.files.get("manifest.json")!.replace('"version":1', '"version":2'));
  await assert.rejects(createGridStaticSearchClient({ fetch: fx.fetchData })(fx.config, "wind"), /hash_mismatch/);
  for (const change of [
    (index: Record<string, unknown>) => { index.release_id = "other"; },
    (index: Record<string, unknown>) => { index.partial = true; },
    (index: Record<string, unknown>) => { delete index.single_character_tokens; },
    (index: Record<string, unknown>) => { (index.records as Record<string, Proof>)["0"].file = "../records.json"; },
    (index: Record<string, unknown>) => { index.records = {}; },
  ]) {
    const bad = fixture([row(0, "Wind")], change);
    await assert.rejects(createGridStaticSearchClient({ fetch: bad.fetchData })(bad.config, "wind"), /grid_search_/); assert.equal(bad.requests.length, 1);
  }
  const wrong = fixture([row(0, "Wind")], (index, files) => rewriteFile(index, files, "terms", bucket("wind"), (value) => { value.release_id = "other"; }));
  await assert.rejects(createGridStaticSearchClient({ fetch: wrong.fetchData })(wrong.config, "wind"), /file_release_mismatch/);
});
test("an actual-sized 17,697,259-byte term shard is streamed and hash-verified under the finite twenty MiB term limit", async () => {
  const actualTermBytes = 17_697_259;
  const fx = fixture([row(0, "Wind")], (index, files) => {
    const term = (index.terms as Record<string, Proof>)[bucket("wind")];
    const original = files.get(term.file)!;
    const padded = original + " ".repeat(actualTermBytes - Buffer.byteLength(original));
    files.set(term.file, padded);
    term.bytes = Buffer.byteLength(padded); term.sha256 = sha(padded);
  });
  const results = await createGridStaticSearchClient({ fetch: fx.fetchData })(fx.config, "wind");
  assert.equal(results[0].name, "Wind");
  assert.equal(fx.requests.filter(({ url }) => url.includes("-terms-")).length, 1);
});
test("term proofs above twenty MiB and record or source proofs above sixteen MiB fail before shard requests", async () => {
  for (const [section, key, bytes] of [
    ["terms", bucket("wind"), 20 * 1024 * 1024 + 1],
    ["records", "0", 16 * 1024 * 1024 + 1],
    ["sources", "official", 16 * 1024 * 1024 + 1],
  ] as const) {
    const fx = fixture([row(0, "Wind")], (index) => {
      (index[section] as Record<string, Proof>)[key].bytes = bytes;
    });
    await assert.rejects(createGridStaticSearchClient({ fetch: fx.fetchData })(fx.config, "wind"), /invalid_file_proof/);
    assert.equal(fx.requests.length, 1);
  }
});
test("a twenty MiB term proof still cancels a streamed response that exceeds its pinned byte count", async () => {
  const bytes = 20 * 1024 * 1024;
  const fx = fixture([row(0, "Wind")], (index) => { (index.terms as Record<string, Proof>)[bucket("wind")].bytes = bytes; });
  let cancelled = false;
  const search = createGridStaticSearchClient({ fetch: (async (input, init) => {
    if (!String(input).includes("-terms-")) return fx.fetchData(input, init);
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(bytes)); controller.enqueue(new Uint8Array(1)); },
      cancel() { cancelled = true; },
    }));
  }) as typeof fetch });
  await assert.rejects(search(fx.config, "wind"), /file_size_mismatch/);
  assert.equal(cancelled, true);
});
test("postings are sorted, bounded and source metadata must agree with selected records", async () => {
  const malformed = fixture([row(0, "Wind")], (index, files) => rewriteFile(index, files, "terms", bucket("wind"), (value) => { value.terms = { wind: [0, 0] }; }));
  await assert.rejects(createGridStaticSearchClient({ fetch: malformed.fetchData })(malformed.config, "wind"), /invalid_postings/);
  const mismatch = fixture([row(0, "Wind")], (index, files) => rewriteFile(index, files, "records", "0", (value) => { (value.records as Row[])[0].source_ids = ["other"]; }));
  await assert.rejects(createGridStaticSearchClient({ fetch: mismatch.fetchData })(mismatch.config, "wind", { sourceIds: ["official"] }), /record_posting_mismatch/);
});
test("common searches bound record pages, return twenty hits and use an evictable byte cache", async () => {
  const records = Array.from({ length: 25 * 512 + 1 }, (_, ordinal) => row(ordinal, "Common Wind"));
  const fx = fixture(records), search = createGridStaticSearchClient({ fetch: fx.fetchData, maxCacheBytes: 1 });
  assert.equal((await search(fx.config, "common")).length, 20);
  assert.equal(fx.requests.filter(({ url }) => url.includes("-records-")).length, 24);
  assert.ok(!fx.requests.some(({ url }) => url.endsWith("records-000024.json")));
  const before = fx.requests.length; await search(fx.config, "common"); assert.equal(fx.requests.length, before * 2);
});


test("an exact primary name beyond twenty-four earlier candidate pages still ranks first", async () => {
  const records: Row[] = Array.from({ length: 25 * 512 + 1 }, (_, ordinal) => ({ ...row(ordinal, "Other Facility"), terms: "wind" }));
  records[25 * 512] = row(25 * 512, "Wind");
  records[24 * 512] = row(24 * 512, "Wind Alpha");
  const fx = fixture(records), search = createGridStaticSearchClient({ fetch: fx.fetchData });
  const results = await search(fx.config, "wind");
  assert.equal(results[0].name, "Wind");
  assert.equal(results[1].name, "Wind Alpha");
  assert.equal(fx.requests.filter(({ url }) => url.includes("-records-")).length, 24);
  assert.ok(fx.requests.some(({ url }) => url.endsWith("records-000025.json")));
});
