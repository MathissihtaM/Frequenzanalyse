import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {defaultExplorationsForZone} from './lib/explorer-defaults';
import {runOperatorPipeline,type SeriesPoint} from './lib/operator-registry';
import {buildFormulaSeries} from './lib/series-formula';
import {measurementRuns} from './lib/measurement-runs';
import {ENTSOE_CATALOG} from './lib/entsoe-catalog';

const out='../../analysis/vergleichskorrelationen';mkdirSync(out,{recursive:true});
const periods=measurementRuns.filter(r=>['mainz','bonn'].includes(r.id)||r.id.startsWith('vergleich-'));
const cache=new Map<string,SeriesPoint[]>();
function raw(key:string):SeriesPoint[]{
 if(!cache.has(key)){const d=JSON.parse(readFileSync(`public/lokal/${key}.json`,'utf8'));cache.set(key,Object.entries(key==='freq'?(d.data15Minute??d.data):d.data).map(([t,v])=>({t:Date.parse(t),mw:v as number,slope15PerMinute:d.slope15PerMinute?.[t]})).sort((a,b)=>a.t-b.t));}return cache.get(key)!;
}
const localTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function slot(t:number){const p=localTime.formatToParts(t);return Number(p.find(x=>x.type==='hour')!.value)*4+Number(p.find(x=>x.type==='minute')!.value)/15;}
function pearson(a:number[],b:number[]){const n=a.length;if(n<4)return null;const ma=a.reduce((s,v)=>s+v,0)/n,mb=b.reduce((s,v)=>s+v,0)/n;let aa=0,bb=0,ab=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;aa+=x*x;bb+=y*y;ab+=x*y;}return aa*bb>0?ab/Math.sqrt(aa*bb):null;}
function compare(x:SeriesPoint[],y:SeriesPoint[],daytime:boolean){
 const ym=new Map(y.map(p=>[p.t,p.mw]));const p=x.filter(p=>p.mw!=null&&Number.isFinite(p.mw)&&ym.get(p.t)!=null&&Number.isFinite(ym.get(p.t))&&(!daytime||(slot(p.t)>=24&&slot(p.t)<80)));
 const a=p.map(p=>p.mw!),b=p.map(p=>ym.get(p.t)!);const groups=new Map<number,number[]>();p.forEach((v,i)=>{const s=slot(v.t);if(!groups.has(s))groups.set(s,[]);groups.get(s)!.push(i);});const ar:number[]=[],br:number[]=[];
 for(const indices of groups.values()){if(indices.length<2)continue;const ma=indices.reduce((s,i)=>s+a[i],0)/indices.length,mb=indices.reduce((s,i)=>s+b[i],0)/indices.length;for(const i of indices){ar.push(a[i]-ma);br.push(b[i]-mb);}}
 return {r:pearson(a,b),n:a.length,rWithoutDailyProfile:pearson(ar,br),nWithoutDailyProfile:ar.length};
}
function variable(series:any,run:typeof periods[number]){
 const slots:Record<string,SeriesPoint[]>={};for(const [i,src]of series.sources.entries()){const path=ENTSOE_CATALOG.find(x=>x.id===src.catalogId)!.blobPath;slots[`s${i}`]=runOperatorPipeline(raw(path.replace('lokal/','').replace('.json','')).filter(p=>p.t>=run.start&&p.t<run.end),src.pipeline);}
 const keys=Object.keys(slots);if(keys.length===1)return slots.s0;
 if(series.sourceFormula)return buildFormulaSeries(series.sourceFormula.replace(/\b([a-z])\b/g,(_:string,v:string)=>`s${v.charCodeAt(0)-97}`),slots,keys);
 const times=[...new Set(Object.values(slots).flatMap(ps=>ps.map(p=>p.t)))].sort((a,b)=>a-b);const maps=Object.values(slots).map(ps=>new Map(ps.map(p=>[p.t,p.mw])));return times.map(t=>{const vs=maps.map(m=>m.get(t)).filter((v):v is number=>v!=null&&Number.isFinite(v));return {t,mw:vs.length?vs.reduce((s,v)=>s+v,0):null};});
}
const templates=defaultExplorationsForZone('DE_LU').filter(x=>/^korrelation-.*-mainz$/.test(x.id)&&!x.id.includes('last-pv'));
const rows:any[]=[];
for(const template of templates)for(const run of periods){const [x,y]=template.config.series;const result=compare(variable(x,run),variable(y,run),false);
 if(['mainz','bonn'].includes(run.id)){const original=defaultExplorationsForZone('DE_LU').find(p=>p.id===template.id.replace(/mainz$/,run.id))!;const expected=Number(original.name.split('r = ')[1].replace(',','.'));if(result.r==null||Math.abs(result.r-expected)>0.000005)throw Error(`Baseline mismatch: ${original.id}`);}
 rows.push({kind:'GUI-Vorlage',pair:template.name.split(' · r')[0],period:run.id,daytime:x.sources.some(s=>s.pipeline.some(p=>p.operatorId==='recurring_time_filter')),...result});}

const sourceMap:Record<string,string[]>={'Biomasse (einschl. Biogas)':['biomasse'],'Solarerzeugung':['solar'],'Erdgas':['erdgas'],'Day-Ahead-Preis':['preis'],'Wind und PV':['solar','onshore','offshore'],'Pumpspeicher · Erzeugung':['pumpspeicher'],'Residuallast':['last','solar','onshore','offshore']};
const refs=JSON.parse(readFileSync(`${out}/fruehere_starke_varianten.json`,'utf8'));
function transform(ps:SeriesPoint[],op:string){
 if(op==='Gradient vorwärts')return ps.map((p,i)=>{const next=ps[i+1];return {t:p.t,mw:next&&p.mw!=null&&next.mw!=null?(next.mw-p.mw)/((next.t-p.t)/60000):null};});
 const ops:Record<string,any[]>={'Wert':[],'Δ rückwärts':[{operatorId:'diff',params:{}}],'|Δ rückwärts|':[{operatorId:'diff',params:{}},{operatorId:'abs',params:{}}],'Mittel 1 h':[{operatorId:'rolling_mean',params:{hours:1}}],'Maximum 1 h':[{operatorId:'rolling_max',params:{hours:1}}],'Minimum 1 h':[{operatorId:'rolling_min',params:{hours:1}}]};if(!ops[op])throw Error(op);return runOperatorPipeline(ps,ops[op]);
}
for(const [index,ref]of refs.entries())for(const run of periods){const keys=sourceMap[ref.Markt];if(!keys)throw Error(ref.Markt);const maps=keys.map(k=>new Map(raw(k).filter(p=>p.t>=run.start&&p.t<run.end).map(p=>[p.t,p.mw])));const times=[...maps[0].keys()];let x=times.map(t=>{const vs=maps.map(m=>m.get(t));return {t,mw:vs.every(v=>v!=null)?vs.reduce((s,v,i)=>s+v!*(ref.Markt==='Residuallast'&&i>0?-1:1),0 as number):null};});
 const freq=raw(ref.Frequenz==='Fluke-Blocksteigung'?'freq':'abweichung').filter(p=>p.t>=run.start&&p.t<run.end);const y=ref.Frequenz==='Fluke-Blocksteigung'?freq.map(p=>({t:p.t,mw:p.slope15PerMinute??null})):freq;
 rows.push({kind:'Frühere starke Variante',reference:index,pair:`${ref.Markt} | ${ref['Operator Markt']} → ${ref.Frequenz} | ${ref['Operator Frequenz']}`,period:run.id,daytime:keys.includes('solar'),...compare(transform(x,ref['Operator Markt']),transform(y,ref['Operator Frequenz']),keys.includes('solar'))});
}
writeFileSync(`${out}/ergebnisse.json`,JSON.stringify(rows,null,2)+'\n');
const columns=['kind','reference','pair','period','daytime','r','n','rWithoutDailyProfile','nWithoutDailyProfile'];const quote=(v:any)=>'"'+String(v??'').replaceAll('"','""')+'"';writeFileSync(`${out}/ergebnisse.csv`,'\ufeff'+columns.join(',')+'\n'+rows.map(r=>columns.map(c=>quote(r[c])).join(',')).join('\n'));
console.log(JSON.stringify(rows.filter(r=>r.kind==='GUI-Vorlage'),null,2));
console.log('Rows',rows.length);
