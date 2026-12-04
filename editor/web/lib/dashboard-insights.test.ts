import assert from "node:assert/strict";
import test from "node:test";
import { generationChanges, negativePrices, pumping, renewableComparison, strongestBorders } from "./dashboard-insights";
import { OVERVIEW_PRICE_PATH, OVERVIEW_SOLAR_FORECAST_PATH, OVERVIEW_STORAGE_PATH, overviewGenerationPath, PRICE_SLOT_MS as q } from "./dashboard-overview";

const points = (values: number[], step = q) => values.map((v, i) => ({ t: i * step, v }));
test("three-hour changes compare matched endpoints and rank individual fuels", () => {
  const series = new Map([
    [overviewGenerationPath("B04"), points([10, 12, 14, 18], 4*q)],
    [overviewGenerationPath("B16"), points([15, 13, 9, 2], 4*q)],
  ]);
  assert.deepEqual(generationChanges(series, 12*q), { t: 12*q, up: {code:"B04",mw:8}, down:{code:"B16",mw:-13} });
  assert.equal(generationChanges(series, 2*q), null);
});
test("forecast comparison matches hourly forecasts to a complete actual hour", () => {
  const series = new Map([
    [overviewGenerationPath("B16"), points([10, 20, 30, 40, 100])],
    [OVERVIEW_SOLAR_FORECAST_PATH, points([20, 30], 4*q)],
  ]);
  assert.deepEqual(renewableComparison(series, 4*q, false), {t:0, actual:25, forecast:20});
});
test("border directions are netted per neighbour and missing charging stays missing", () => {
  const s = new Map([["international/physical_flows/import_from_FR.json", points([45])],
    ["international/physical_flows/export_to_FR.json", points([20])],
    ["international/physical_flows/import_from_NL.json", points([12])],
    ["international/physical_flows/export_to_NL.json", points([16])]]);
  assert.deepEqual(strongestBorders(s,0,["FR","NL"]), {t:0,incoming:{zone:"FR",mw:25},outgoing:{zone:"NL",mw:-4}});
  s.set(overviewGenerationPath("B10"), points([15]));
  assert.equal(pumping(s,0),null);
  s.set(OVERVIEW_STORAGE_PATH,points([22]));
  assert.deepEqual(pumping(s,0),{t:0,production:15,charging:22,net:-7});
});
test("negative windows can span midnight; unavailable slots keep the end unknown", () => {
  const bounds = {todayStart:0,tomorrowStart:4*q,tomorrowEnd:8*q};
  const s = new Map([[OVERVIEW_PRICE_PATH,points([2,-1,2,-1,-2,0])]]);
  assert.deepEqual(negativePrices(s,3*q,bounds),{hours:0.5,start:3*q,active:true,end:5*q});
  s.set(OVERVIEW_PRICE_PATH,points([2,-1]));
  assert.deepEqual(negativePrices(s,q,bounds),{hours:null,start:q,active:true,end:null});
});
