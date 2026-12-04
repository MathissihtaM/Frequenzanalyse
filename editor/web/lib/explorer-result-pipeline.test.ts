import assert from 'node:assert/strict';
import test from 'node:test';
import {applyResultPipeline} from './explorer-result-pipeline';
import {buildFormulaSeries} from './series-formula';
import {decodeExplorationConfig,encodeExplorationConfig} from './explorer-share-link';
import {defaultExplorationsForZone} from './explorer-defaults';

test('absolute value is applied after subtraction, not to the individual sources',()=>{
 const a=[{t:0,mw:-3},{t:60000,mw:4}],b=[{t:0,mw:2},{t:60000,mw:6}];
 const computed=buildFormulaSeries('s0-s1',{s0:a,s1:b},['s0','s1']);
 assert.deepEqual(applyResultPipeline(computed,[{operatorId:'abs',params:{}}],[{start:0,end:120000}]).map(p=>p.mw),[5,2]);
});
test('result operations never span distinct campaigns',()=>{
 const points=[{t:0,mw:1},{t:60000,mw:3},{t:86400000,mw:100},{t:86460000,mw:103}];
 assert.deepEqual(applyResultPipeline(points,[{operatorId:'diff',params:{}}],[{start:0,end:120000},{start:86400000,end:86520000}]).map(p=>p.mw),[null,2,null,3]);
});
test('computed result slopes cannot reuse original raw frequency slope caches',()=>{
 const points=[{t:0,mw:2,slope15PerMinute:999},{t:900000,mw:32,slope15PerMinute:999}];
 assert.equal(applyResultPipeline(points,[{operatorId:'quarter_hour_slope',params:{}}],[{start:0,end:1800000}])[0]!.mw,2);
});
test('result pipeline survives saving and decoding the complete configuration',()=>{
 const config=structuredClone(defaultExplorationsForZone('DE_LU')[0]!.config);
 config.series[0]!.resultPipeline=[{operatorId:'abs',params:{}},{operatorId:'rolling_mean',params:{hours:1}}];
 const local=JSON.parse(JSON.stringify(config));
 assert.deepEqual(decodeExplorationConfig(encodeExplorationConfig(local))?.series[0]?.resultPipeline,config.series[0]!.resultPipeline);
});
