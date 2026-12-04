import assert from "node:assert/strict";
import test from "node:test";
import { electricityBalancePaths, electricityBalanceRows } from "./electricity-balance-series";
import type { EntsoeBlobFetchEntry } from "./fetch-entsoe-blobs";

const start = Date.UTC(2026, 11, 1);
const q = 900_000;
function fixture(): EntsoeBlobFetchEntry[] {
  return electricityBalancePaths("DE_LU").map(path => ({
    path, ok: true, status: 200, json: { unit: "MW", data: Object.fromEntries([0, 1, 2, 3].map(i => [new Date(start + i * q).toISOString(),
      path === "generation/actual/total.json" ? 60_000 : path === "load/actual_total_load.json" ? 68_000 :
      path === "generation/consumption/hydro_pumped_storage.json" ? 2_000 : path.endsWith("import_from_FR.json") ? 10_000 : 0])) },
  }));
}

test("balance detail computes same-time physical imports and pumping in GW", () => {
  const rows = electricityBalanceRows(fixture(), "DE_LU", start + 2 * q);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], { t: start + q, generation: 60, load: 68, netImport: 10, storage: 2, difference: 0 });
});

test("a missing border quarter creates a visible gap rather than a zero import", () => {
  const entries = fixture();
  delete entries.find(e => e.path.endsWith("import_from_FR.json"))!.json.data![new Date(start + q).toISOString()];
  const rows = electricityBalanceRows(entries, "DE_LU", start + 2 * q);
  assert.deepEqual(rows[1], { t: start + q });
  assert.equal(rows[2].load, 68);
});

test("missing pumping data prevents an invented complete balance", () => {
  const entries = fixture().filter(e => !e.path.includes("/consumption/"));
  assert.deepEqual(electricityBalanceRows(entries, "DE_LU", start + 2 * q), []);
});

test("exports remain negative net imports and reported discrepancies remain independent", () => {
  const entries = fixture();
  const imports = entries.find(e => e.path.endsWith("import_from_FR.json"))!.json.data!;
  for (const key of Object.keys(imports)) imports[key] = 0;
  const exports = entries.find(e => e.path.endsWith("export_to_FR.json"))!.json.data!;
  for (const key of Object.keys(exports)) exports[key] = 5_000;
  const row = electricityBalanceRows(entries, "DE_LU", start + 2 * q)[0];
  assert.equal(row.netImport, -5);
  assert.equal(row.difference, 15);
});
