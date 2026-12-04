import assert from "node:assert/strict";
import test from "node:test";
import {buildDiurnalAggregation} from "./explorer-diurnal";
import {plotlySeriesRows} from "./plotly-series-rows";

test("minute frequency and quarter-hour PV remain drawable together in daily profiles",()=>{
  const rows=Array.from({length:61},(_,minute)=>({t:new Date(2026,6,1,8,minute).getTime(),frequency:50+minute/10000,pv:minute%15===0?minute*10:null}));
  const profile=buildDiurnalAggregation(rows,{formulaMw:false,keys:["frequency","pv"],showMedian:true,centralPercents:[90]});
  const pv=plotlySeriesRows(profile,"pv"),freq=plotlySeriesRows(profile,"frequency");
  assert.equal(pv.length,5);assert.equal(freq.length,61);
  assert.ok(pv.every(row=>typeof row.pv==='number'&&row.pv_median===row.pv&&row.pv_ci90_lo===row.pv));
  assert.ok(pv.slice(1).every((row,i)=>row.t-pv[i]!.t===900000));
});

test("real missing quarter-hours still interrupt the curve",()=>{
  const rows=[0,15,30,60,75].map(minute=>({t:minute*60000,pv:minute}));
  const result=plotlySeriesRows(rows,"pv");
  assert.equal(result.length,6);assert.deepEqual(result[3],{t:45*60000,pv:null});
});
