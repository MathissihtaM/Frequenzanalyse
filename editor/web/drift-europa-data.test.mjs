import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const report = read("../../daten/berichte/drift-europa-report.json");
const catalog = read("./lib/zusatz-kontinentaleuropa.json");
const docs = new Map(catalog.map(e => [e.id, read(`./public/${e.blobPath}`)]));
const { start, endExclusive, id } = report.window;
const inWindow = t => start <= t && t < endExclusive;

test("September CE window preserves each reference footprint and explicit gaps", () => {
  assert.equal(Date.parse(endExclusive)-Date.parse(start),17*3600000);
  assert.equal(Object.keys(report.series).length,catalog.length);
  for (const [key,doc] of docs) {
    const audit=report.series[key];
    assert.deepEqual(audit.contributors,doc.aggregation.contributors,key);
    assert.deepEqual(doc.aggregation.analysisWindows[id].contributors,audit.contributors,key);
    for (const z of ["TR","UA","MA","DZ","TN","EG","LY","SD","EH"]) assert.ok(!audit.contributors.includes(z),key);
    const values=Object.entries(doc.data).filter(([t])=>inWindow(t));
    assert.equal(values.length,audit.points,key);
    assert.ok(audit.points>0,`${key}: new window must contain observations`);
    assert.equal(audit.points+audit.missingTimestamps.length,68,key);
    for (const t of audit.missingTimestamps) assert.equal(doc.data[t],undefined,key);
    for (const [t,v] of values) {
      assert.equal(Date.parse(t)%900000,0,key);
      assert.ok(Number.isFinite(v),key);
    }
  }
});

test("September residual load, fuel sums and shares remain internally consistent", () => {
  const data = key => docs.get(key).data;
  const close=(a,b)=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-12);
  const load=data("ce-last-erzeugungsgebiete");
  for (const [t,v] of Object.entries(data("ce-wind-pv"))) if (inWindow(t)) close(v,data("ce-solar")[t]+data("ce-offshore")[t]+data("ce-onshore")[t]);
  for (const [t,v] of Object.entries(data("ce-residuallast"))) if (inWindow(t)) close(v,load[t]-data("ce-wind-pv")[t]);
  for (const [t,v] of Object.entries(data("ce-wind-pv-lastanteil"))) if (inWindow(t)) close(v,100*data("ce-wind-pv")[t]/load[t]);
  for (const [t,v] of Object.entries(data("ce-thermisch-anteil"))) if (inWindow(t)) close(v,100*(data("ce-biomasse")[t]+data("ce-braunkohle")[t]+data("ce-erdgas")[t]+data("ce-steinkohle")[t])/load[t]);
});
