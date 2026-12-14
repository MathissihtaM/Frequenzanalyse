"""Independent checks of exported paired example datasets and their statistics."""
from projektpfade import ROOT
from datetime import datetime
import hashlib,json,math
import numpy as np

WEB=ROOT/'editor/web';LOCAL=WEB/'public/lokal';REPORT=ROOT/'daten/berichte/beispiele'
def load(p):return json.loads(p.read_text(encoding='utf-8'))
def epoch(s):return int(datetime.fromisoformat(s.replace('Z','+00:00')).timestamp())
def correlation(a,b):
 return None if np.std(a)<1e-10 or np.std(b)<1e-10 else float(np.corrcoef(a,b)[0,1])
def main():
 report=load(REPORT/'auswertung.json');catalog=load(WEB/'lib/zusatz-beispiele.json');templates=load(WEB/'lib/beispiele-vorlagen.json')
 assert len(templates)==report['templateCount']>=14
 assert len(catalog)==report['seriesCount'] and len({e['id'] for e in catalog})==len(catalog)
 info=load(WEB/'lib/beispiele-info.json')
 assert set(info)=={e['blobPath'] for e in catalog}
 assert (WEB/'public/beispiele-methodik.html').is_file()
 assert load(WEB/'public/beispiele-auswertung.json')==report
 assert not report['rejected']
 by_recipe={};total=0
 for entry in catalog:
  doc=load(WEB/'public'/entry['blobPath']);data=doc['data'];assert doc['derived'] and doc['resolutionSeconds']==3600
  assert doc['unit']==entry['unit'] and doc['sourceUrl']=='/beispiele-methodik.html'
  assert data and all(epoch(t)%3600==0 and math.isfinite(v) for t,v in data.items())
  for path in doc['inputSources']:assert (ROOT/path.split('#')[0]).is_file(),path
  periods=doc['analysisPeriods']
  for t in data:
   assert any(epoch(start)<=epoch(t) and epoch(t)+3600<=epoch(end) for id,label,start,end in periods)
  if doc['recipeId']=='be-h11':assert all('2026-11-' in t for t in data)
  by_recipe.setdefault(doc['recipeId'],{})[(doc['mode'],entry['id'][-1])]=data;total+=len(data)
 for key,recipe in report['recipes'].items():
  pairs=by_recipe[key];baseline=set(pairs[('raw','0')])
  assert all(set(data)==baseline for data in pairs.values()),key
  for row in recipe['statistics']:
   period=next(p for p in load(LOCAL/('ex-'+key+'-raw-0.json'))['analysisPeriods'] if p[0]==row['period'])
   ts=sorted(t for t in baseline if epoch(period[2])<=epoch(t)<epoch(period[3]));assert len(ts)==row['n']
   for mode,field in [('raw','r_raw'),('profile','r_profile'),('within_day','r_within_day'),('controls','r_extra_controls')]:
    if (mode,'0') not in pairs:continue
    a=np.array([pairs[(mode,'0')][t] for t in ts]);b=np.array([pairs[(mode,'1')][t] for t in ts]);actual=correlation(a,b)
    if actual is None:assert row[field] is None
    else:assert math.isclose(actual,row[field],abs_tol=1e-10),(key,mode,row['period'])
   interval=row['day_block_bootstrap_profile_95pct']
   if interval is not None:assert len(interval)==2 and -1.0000001<=interval[0]<=interval[1]<=1.0000001
 # Original values independently checked without importing the implementation.
 frequency={epoch(t):v for t,v in load(LOCAL/'freq.json')['data'].items()}
 nrv={epoch(t):v for t,v in load(LOCAL/'nrv-op.json')['data'].items()}
 x=by_recipe['nrv-delta'][('raw','0')];y=by_recipe['nrv-delta'][('raw','1')]
 checked=0
 for stamp in sorted(x)[::max(1,len(x)//75)]:
  t=epoch(stamp);before=[nrv.get(t-3600+i*900) for i in range(4)];current=[nrv.get(t+i*900) for i in range(4)]
  if None in before+current:continue
  assert math.isclose(x[stamp],float(np.mean(current)-np.mean(before)),abs_tol=1e-8)
  samples=[frequency.get(t+i*60) for i in range(60)];valid=[v for v in samples if v is not None]
  assert len(valid)>=57 and math.isclose(y[stamp],(float(np.mean(valid))-50)*1000,abs_tol=1e-8);checked+=1
 assert checked>=50
 manifest=load(REPORT/'eingangspruefsummen.json')['sha256']
 for path,checksum in manifest.items():assert hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==checksum,path
 print(f'{len(templates)} examples, {len(catalog)} derived series, {total:,} values; all paired statistics and {checked} original-value spot checks verified.')
if __name__=='__main__':main()
