import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeBorderFlowDetailEntries } from "./fetch-border-flow-detail.ts";
import { blobPathPhysicalExport, blobPathPhysicalImport } from "./physical-flows-aggregate.ts";
import type { EntsoeBlobFetchEntry } from "./fetch-entsoe-blobs.ts";

const row = (path: string, data: Record<string, number>): EntsoeBlobFetchEntry => ({path, ok:true, status:200, json:{data}});
const time = "2026-09-17T00:00:00.000Z";
test("Ukraine detail uses Polish observations with export and import reversed", () => {
  const result = mergeBorderFlowDetailEntries("UA", "PL", [], [
    row(blobPathPhysicalExport("UA"), {[time]: 120}),
    row(blobPathPhysicalImport("UA"), {[time]: 400}),
  ]);
  assert.deepEqual(result.map((r) => [r.path, r.json.data]), [
    [blobPathPhysicalExport("PL"), {[time]: 400}],
    [blobPathPhysicalImport("PL"), {[time]: 120}],
  ]);
});
test("primary zero wins over mirrored observation; missing side stays missing", () => {
  const result = mergeBorderFlowDetailEntries("UA", "PL", [row(blobPathPhysicalExport("PL"), {[time]:0})], [row(blobPathPhysicalImport("UA"), {[time]:400})]);
  assert.equal(result[0]?.json.data?.[time], 0);
  assert.equal(result[1]?.ok, false);
  assert.deepEqual(result[1]?.json.data, {});
});
