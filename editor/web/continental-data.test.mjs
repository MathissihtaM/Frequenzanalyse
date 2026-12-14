import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalog = read("./lib/zusatz-kontinentaleuropa.json");
const info = read("./lib/kontinentaleuropa-info.json");
const series = new Map(catalog.map(entry => [entry.id, read(`./public/${entry.blobPath}`)]));

test("CE sources are selectable, nonempty, finite and explicitly partial", () => {
  assert.ok(catalog.length >= 25);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  for (const entry of catalog) {
    const doc = series.get(entry.id);
    assert.ok(Object.keys(doc.data).length > 100, entry.id);
    assert.equal(doc.geographicCompleteness, "partial");
    assert.ok(doc.aggregation.contributors.length > 0);
    assert.ok(info[entry.blobPath]?.description.includes("Meldende Gebiete"));
    assert.equal(entry.unit, doc.unit);
    for (const [t, value] of Object.entries(doc.data)) {
      assert.ok(Number.isFinite(value), `${entry.id}: ${t}`);
      assert.equal(Date.parse(t) % 900000, 0, `${entry.id}: quarter-hour alignment`);
    }
    for (const country of ["GB", "IE_SEM", "FI", "DK_2", "IT_SARD", "NO_1", "SE_1", "TR", "UA", "MA", "DZ", "TN"]) {
      assert.ok(!doc.aggregation.contributors.includes(country), `${entry.id}: wrong synchronous area`);
    }
  }
});

test("residual load and shares use the matching geographic load basis", () => {
  const load = series.get("ce-last-erzeugungsgebiete").data;
  const windpv = series.get("ce-wind-pv").data;
  const residual = series.get("ce-residuallast").data;
  const share = series.get("ce-wind-pv-lastanteil").data;
  const close = (a,b) => assert.ok(Math.abs(a-b) <= Math.max(1,Math.abs(b))*1e-12);
  for (const [t,value] of Object.entries(residual)) close(value+windpv[t],load[t]);
  for (const [t,value] of Object.entries(share)) close(value*load[t]/100,windpv[t]);
});

test("price indices and balance have distinct semantics and verified German sign", () => {
  assert.equal(series.get("ce-preis").aggregation.weighting, "Actual load");
  const balance=series.get("ce-bilanzsaldo");
  assert.ok(balance.aggregation.contributors.includes("DE_LU"));
  assert.equal(balance.aggregation.germanControlAreas.length,4);
  const audit=read("../../daten/berichte/continental-coverage-report.json");
  for (const country of ["TR", "UA", "MA", "DZ", "TN"]) {
    assert.ok(!audit.scope.includes(country));
    assert.ok(audit.scopeExclusions[country]);
    assert.ok(!series.get("ce-last").aggregation.excludedEuropeanAreas.includes(country));
  }
  assert.equal(audit.germanBalanceValidationAgainstOperationalNRV.length,5);
  for (const month of audit.germanBalanceValidationAgainstOperationalNRV) {
    assert.ok(month.n>500);
    assert.ok(month.r>.95,`${month.month}: A86/NRV sign or units inconsistent`);
  }
});
