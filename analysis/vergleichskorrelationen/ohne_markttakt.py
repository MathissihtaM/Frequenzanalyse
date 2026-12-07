"""Market-frequency screening after removing clock profiles; no parameter tuning."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json,csv
import numpy as np

HERE=Path(__file__).resolve().parent
DATA=HERE.parents[1]/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Juli 2025','2025-06-30T22:00:00Z','2025-07-31T22:00:00Z'),('Oktober 2025','2025-09-30T22:00:00Z','2025-10-31T23:00:00Z'),('Juli 2026','2026-06-30T22:00:00Z','2026-07-31T22:00:00Z'),('Oktober 2026','2026-09-30T22:00:00Z','2026-10-30T22:00:00Z')]
def load(key):return json.loads((DATA/(key+'.json')).read_text(encoding='utf-8'))
def stamps(data):return {int(datetime.fromisoformat(t).timestamp()):v for t,v in data.items() if isinstance(v,(int,float))}
F=load('freq');fq=stamps(F.get('data15Minute',F['data']));fm=stamps(F['data']);sl=stamps(F['slope15PerMinute']);mx=stamps(load('abweichung')['data'])
SOURCES=['last','solar','onshore','offshore','preis','erdgas','kohle','biomasse','pumpspeicher','synchron-anteil','thermisch-anteil','umrichter-anteil','batterie-stichprobe','rebap','rebap-over','nrv-op','nrv-qs','mainz-pv','bonn-pv','mainz-wind','bonn-wind','mainz-kraftwerke','bonn-kraftwerke']
DOCS={key:load(key) for key in SOURCES};RAW={key:stamps(doc['data']) for key,doc in DOCS.items()}
def corr(a,b):
    if len(a)<100:return None
    a=a-a.mean();b=b-b.mean();den=np.linalg.norm(a)*np.linalg.norm(b)
    return float(a@b/den) if den>1e-14 else None
def residual(a,group):
    count=np.bincount(group);sums=np.bincount(group,weights=a)
    return a-sums[group]/count[group]
def variants(a):
    prev=np.r_[np.nan,a[:-1]];nxt=np.r_[a[1:],np.nan]
    result={'Wert':a,'Betrag':np.abs(a),'Δ vorwärts':nxt-a,'Betrag Δ vorwärts':np.abs(nxt-a)}
    windows=np.stack([np.r_[np.full(i,np.nan),a[:len(a)-i]] if i else a for i in range(5)])
    count=np.isfinite(windows).sum(axis=0)
    total=np.nansum(windows,axis=0);mean=np.divide(total,count,out=np.full(len(a),np.nan),where=count>0)
    result['Mittel 1 h']=np.where(np.isfinite(a),mean,np.nan)
    return result

rows=[]
for period,start,end in PERIODS:
    lo=int(datetime.fromisoformat(start).timestamp());hi=int(datetime.fromisoformat(end).timestamp());idx=np.arange(lo,hi,900)
    local=[datetime.fromtimestamp(int(t),TZ) for t in idx];slot=np.array([d.hour*4+d.minute//15 for d in local]);quarter=np.array([d.minute//15 for d in local]);daytime=(slot>=24)&(slot<80)
    def aligned(raw):return np.array([raw.get(int(t),np.nan) for t in idx],float)
    market={DOCS[k]['title']:aligned(RAW[k]) for k in SOURCES}
    pv=aligned(RAW['solar']);wind=aligned(RAW['onshore'])+aligned(RAW['offshore']);loadv=aligned(RAW['last'])
    market.update({'Wind gesamt':wind,'Wind + PV':wind+pv,'PV / Last':100*pv/loadv,'Wind + PV / Last':100*(wind+pv)/loadv,'Residuallast':loadv-wind-pv,'reBAP minus Day-Ahead':aligned(RAW['rebap'])-aligned(RAW['preis'])})
    f=aligned(fq)-50
    noise=np.full(len(idx),np.nan)
    for i,t in enumerate(idx):
        vs=np.array([fm.get(int(t+j*60),np.nan) for j in range(15)]);ok=np.isfinite(vs)
        if ok.sum()<14:continue
        x=np.arange(15)[ok];v=vs[ok];dx=x-x.mean();slope=dx@(v-v.mean())/(dx@dx)
        noise[i]=np.sqrt(np.mean((v-v.mean()-slope*dx)**2))*1000
    frequency={'f − 50 Hz':f*1000,'|f − 50 Hz|':np.abs(f)*1000,'Max. |f − 50 Hz|':aligned(mx),'Blocksteigung':aligned(sl)*1000,'Frequenzunruhe ohne lineare Blockrampe':noise}
    markets={};freqs={}
    for name,a in market.items():
        is_pv=any(k in name.lower() for k in ['pv','solar','residuallast','umrichter','wind, pv'])
        for op,b in variants(a).items():markets[(name,op)]=(b,is_pv)
    for name,a in frequency.items():
        for op,b in variants(a).items():freqs[(name,op)]=b
    for (name,op),(a,is_pv) in markets.items():
        for (fn,fo),b in freqs.items():
            valid=np.isfinite(a)&np.isfinite(b)&(daytime if is_pv else True)
            if valid.sum()<200:continue
            av,bv=a[valid],b[valid];raw=corr(av,bv)
            if raw is None:continue
            # At quarter-hour resolution minute-of-hour is the four clock quarter positions.
            rq=corr(residual(av,quarter[valid]),residual(bv,quarter[valid]))
            rd=corr(residual(av,slot[valid]),residual(bv,slot[valid]))
            rows.append(dict(period=period,market=name,market_operator=op,frequency=fn,frequency_operator=fo,pv_06_20=is_pv,n=int(valid.sum()),r=raw,r_without_hour_pattern=rq,r_without_daily_profile=rd))
    print(period,'finished',len(rows),flush=True)

groups=defaultdict(list)
for r in rows:groups[(r['market'],r['market_operator'],r['frequency'],r['frequency_operator'])].append(r)
ranking=[]
for pair,rs in groups.items():
    if len(rs)!=4 or any(r['r_without_daily_profile'] is None for r in rs):continue
    vals=[r['r_without_daily_profile'] for r in rs]
    same=all(v>0 for v in vals) or all(v<0 for v in vals)
    ranking.append(dict(pair=pair,score=min(map(abs,vals)) if same else 0,same_sign=same,periods=rs))
ranking.sort(key=lambda r:r['score'],reverse=True)
(HERE/'ohne_markttakt_ergebnisse.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(HERE/'ohne_markttakt_ranking.json').write_text(json.dumps(ranking,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
with (HERE/'ohne_markttakt_ergebnisse.csv').open('w',encoding='utf-8-sig',newline='') as file:
    w=csv.DictWriter(file,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
for r in ranking[:20]:print(json.dumps({'pair':r['pair'],'score':r['score'],'rs':[p['r_without_daily_profile'] for p in r['periods']]},ensure_ascii=True),flush=True)
