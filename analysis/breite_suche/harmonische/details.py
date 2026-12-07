"""Validate chosen harmonic-market pairs, plus strong single-campaign findings."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,csv,os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
snapshot=json.loads(gzip.decompress((HERE/'marktdaten.json.gz').read_bytes()))
labels=snapshot['labels']
labels={k:('Spannung L1–N' if k=='spannung' else v.replace('DE_LU','DE')) for k,v in labels.items()}
snapshot['labels']=labels
(HERE/'marktdaten.json.gz').write_bytes(gzip.compress(json.dumps(snapshot,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
provenance=json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'));provenance['labels']=labels
(HERE/'provenienz.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
report=(HERE/'BERICHT.md').read_text(encoding='utf-8').replace('DE_LU','DE').replace('Spannung L1â€“N','Spannung L1–N')
(HERE/'BERICHT.md').write_text(report,encoding='utf-8')
markets={k:{int(t):float(v) for t,v in d.items()} for k,d in snapshot['data'].items()}
net={}
for k in ['h3','h5','h7','h11','h13','h17','h19','thd','spannung']:
    net[k]={int(datetime.fromisoformat(t).timestamp()):v for t,v in json.loads((ROOT/'editor/web/public/lokal'/(k+'.json')).read_text())['data'].items()}
common=set.intersection(*(set(net[k]) for k in ['h3','h5','h7','h11','h13','h17','h19']))
net['harmonic_l2']={t:float(np.sqrt(sum(net[k][t]**2 for k in ['h3','h5','h7','h11','h13','h17','h19']))) for t in common}
net['harmonic_sum']={t:sum(net[k][t] for k in ['h3','h5','h7','h11','h13','h17','h19']) for t in common}
def transform(a,op):
    if op=='Wert':return a
    if op=='Betrag':return np.abs(a)
    if op in ['Differenz','Betrag Differenz']:
        d=np.r_[np.nan,np.diff(a)];return np.abs(d) if op=='Betrag Differenz' else d
    w=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]])
    return {'Mittel 1h':np.mean,'Minimum 1h':np.min,'Maximum 1h':np.max}[op](w,axis=0)
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def two(a,s,d):
    _,d=np.unique(d,return_inverse=True);x=a.copy()
    for _ in range(40):
        prev=x;x=res(res(x,s),d)
        if np.max(np.abs(x-prev))<1e-10:break
    return x
def corr(a,b):
    if len(a)<20 or np.std(a)<1e-12 or np.std(b)<1e-12:return None
    return float(np.corrcoef(a,b)[0,1])
def rank(a):
    _,i,c=np.unique(a,return_inverse=True,return_counts=True)
    av=np.cumsum(c)-(c-1)/2
    return av[i]
def fmt(v):return '–' if v is None else format(v,'.5g').replace('.',',')
periods={p:(a,b) for p,a,b in provenance['periods']}
PICKS=[('NL:gen:B04','Wert','harmonic_l2','Mittel 1h',['Mainz','Bonn']),
    ('DE_LU:load','Wert','h7','Betrag',['Mainz','Bonn']),
    ('BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h',['Bonn']),
    ('DE_LU:gen:B16','Maximum 1h','h3','Wert',['Mainz']),
    ('DE_LU:price','Wert','thd','Mittel 1h',['Bonn']),
    ('BE:load','Minimum 1h','thd','Mittel 1h',['Mainz'])]
with gzip.open(HERE/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as f:all_rows=list(csv.DictReader(f))
checked=[];datasets={}
for mk,mo,nk,no,ps in PICKS:
    for p in ps:
        lo,hi=[int(datetime.fromisoformat(v).timestamp()) for v in periods[p]];idx=np.arange(lo,hi,900)
        dates=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in idx]
        slots=np.array([v.hour*4+v.minute//15 for v in dates]);days=np.array([v.date().toordinal() for v in dates])
        a=transform(np.array([markets[mk].get(int(t),np.nan) for t in idx]),mo)
        b=transform(np.array([net[nk].get(int(t),np.nan) for t in idx]),no)
        good=np.isfinite(a)&np.isfinite(b)
        pv=any(k in mk for k in ['PV','B16','Residuallast'])
        if pv:good&=(slots>=24)&(slots<80)
        a,b,s,d,t=a[good],b[good],slots[good],days[good],idx[good]
        ac,bc=two(a,s,d),two(b,s,d);r=corr(ac,bc)
        ref=next(v for v in all_rows if (v['period'],v['market'],v['market_op'],v['network'],v['network_op'])==(p,mk,mo,nk,no))
        assert abs(r-float(ref['r_within_day']))<1e-10
        rng=np.random.default_rng(20261207);unique=np.unique(d);indices={day:np.where(d==day)[0] for day in unique}
        boots=[]
        for _ in range(500):
            take=np.concatenate([indices[day] for day in rng.choice(unique,len(unique),replace=True)])
            v=corr(two(a[take],s[take],d[take]),two(b[take],s[take],d[take]))
            if v is not None:boots.append(v)
        leave=[]
        for day in unique:
            m=d!=day;v=corr(two(a[m],s[m],d[m]),two(b[m],s[m],d[m]))
            leave.append(dict(omitted_day=datetime.fromordinal(int(day)).date().isoformat(),r=v))
        checked.append(dict(period=p,pair=[mk,mo,nk,no],n=len(a),r_raw=corr(a,b),r_clock_clean=corr(res(a,s),res(b,s)),
            r_within_day=r,spearman_of_residuals=corr(rank(ac),rank(bc)),
            day_bootstrap_95pct=np.quantile(boots,[.025,.975]).tolist(),bootstrap_replicates=500,
            leave_one_day_out=leave,r_first_half=float(ref['r_first_half']),r_second_half=float(ref['r_second_half']),
            r_before_dst=float(ref['r_before_dst']) if ref['r_before_dst'] else None))
        datasets[(p,mk,mo,nk,no)]=(a,b,ac,bc,s,d,t)
eligibility=json.loads((HERE/'kanalqualitaet.json').read_text(encoding='utf-8'))
eligible={(v['period'],v['key']) for v in eligibility if not v['fragile']}
single=[]
for p in ['Mainz','Bonn']:
    seen=set()
    for r in sorted((v for v in all_rows if v['period']==p and (p,v['network']) in eligible),key=lambda v:abs(float(v['r_within_day'])),reverse=True):
        k=(r['market'],r['network'])
        if k in seen:continue
        seen.add(k);single.append({k:(float(v) if k.startswith('r_') and v else int(v) if k=='n' else v) for k,v in r.items()})
        if len(seen)==20:break
(HERE/'kontrollen.json').write_text(json.dumps(dict(validation='Independent reconstruction of selected rows matches screening within 1e-10; day resampling refits both clock/date controls.',
    checked=checked,single_campaign_candidates=single),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
lines=['# Gezielte Kontrollen und Einzelkampagnen','',
    '500 Tages-Blockbootstrap-Wiederholungen je Kandidat, beide Zeitkontrollen in jeder Wiederholung neu angepasst. '
    'Zusätzlich Leave-one-day-out und Spearman-r der bereinigten Residuen. Diese Intervalle berücksichtigen Tagesabhängigkeit, '
    'aber keine Auswahlverzerrung nach breitem Screening und keine Abhängigkeit über mehrere Tage.','',
    '| Kampagne | Markt / Operator | Netz / Operator | Roh-r | Profil + Tagesniveau entfernt | Tagesbootstrap 95 % | Halbwerte |',
    '|---|---|---|---:|---:|---|---|']
for r in checked:
    mk,mo,nk,no=r['pair']
    lines.append('| '+' | '.join([r['period'],labels[mk]+' / '+mo,labels[nk]+' / '+no,fmt(r['r_raw']),fmt(r['r_within_day']),
        ' bis '.join(map(fmt,r['day_bootstrap_95pct'])),fmt(r['r_first_half'])+' / '+fmt(r['r_second_half'])])+' |')
lines+=['','## Einordnung','',
    'Die stärkste in beiden Kampagnen nach allen Kontrollen verbleibende Harmonischen-Amplitudenvariante ist NL-Gaserzeugung gegen geglättete L2-Norm. '
    'Sie ist mit ungefähr −0,23/−0,27 moderat. Dies ist kein Beleg, dass niederländische Gaskraftwerke lokale Oberwellen verursachen oder dämpfen.','',
    'Einzelne Bonner Paare sind erheblich höher: BE-Ausgleichsenergiepreis gegen H11 erreicht nach Profil- und Tagesniveaukontrolle ungefähr 0,59 und bleibt in beiden Hälften positiv. '
    'H11 ist in Mainz jedoch konstant null: Eine kampagnenübergreifende Bestätigung ist damit nicht möglich. '
    'Die BE-Preisrichtungen A04/A05 sind hier identisch und keine unabhängigen Bestätigungen. '
    'Der Zusammenhang besteht auch ohne Minimumoperator: direkte Werte beider Reihen ergeben nach beiden Kontrollen r = 0,43770, '
    'feste Stundenmittel beider Reihen r = 0,54455. Die zeitgleichen Differenzen beider Reihen korrelieren hingegen mit r = −0,0075577 praktisch nicht. '
    'Es handelt sich also vor allem um ein Muster der langsameren Pegel, nicht um gemeinsame Viertelstundenänderungen.','',
    'DE-Last gegen |H7| ist in Bonn roh ungefähr 0,81, in Mainz roh negativ. Nach Zeitkontrolle ist das Vorzeichen in beiden Kampagnen positiv, '
    'die Stärke sinkt in Mainz deutlich. Der Bonner Zusammenhang ist zwischen erster/zweiter Kampagnenhälfte sehr unterschiedlich.','',
    'H3 ist ausschließlich in Mainz variabel; H11/H13/H17/H19 ausschließlich in Bonn. '
    'Die scheinbar große Zahl verschiedener Harmonischen-Kandidaten ist daher keine Replikation über Messorte.','',
    'Die vollständigen 40 vielfältigen Einzelkampagnenkandidaten und sämtliche Tages-Auslasskontrollen stehen in `kontrollen.json`.']
(HERE/'KONTROLLEN.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
# Short labels, one clear comparison per physically distinct candidate.
plot_keys=[('NL:gen:B04','Wert','harmonic_l2','Mittel 1h'),('DE_LU:load','Wert','h7','Betrag'),
    ('BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h')]
short=['NL · Gaserzeugung ↔ L2 Leistungsharmonische (1 h)',
       'DE · Last ↔ Betrag H7',
       'BE · Ausgleichsenergiepreis (Minimum 1 h) ↔ H11 (1 h)']
fig,ax=plt.subplots(figsize=(11,4.7),layout='constrained')
matrix=np.full((3,6),np.nan)
for i,pair in enumerate(plot_keys):
    for j,p in enumerate(['Mainz','Bonn']):
        r=next((v for v in checked if v['period']==p and tuple(v['pair'])==pair),None)
        if r:matrix[i,j*3:j*3+3]=[r['r_raw'],r['r_clock_clean'],r['r_within_day']]
im=ax.imshow(np.ma.masked_invalid(matrix),cmap='RdBu_r',vmin=-.85,vmax=.85,aspect='auto')
ax.set_yticks(range(3),short,fontsize=9)
ax.set_xticks(range(6),['Mainz\nroh','Mainz\nohne Tagesprofil','Mainz\n+ Tagesniveau','Bonn\nroh','Bonn\nohne Tagesprofil','Bonn\n+ Tagesniveau'],fontsize=9)
for (i,j),v in np.ndenumerate(matrix):
    ax.text(j,i,fmt(float(v)) if np.isfinite(v) else 'konstant\nnull',ha='center',va='center',fontsize=9,color='white' if abs(v)>.55 else '#222')
ax.axvline(2.5,color='white',lw=3)
fig.colorbar(im,ax=ax,shrink=.8,label='Pearson-r',format=FuncFormatter(lambda x,p:fmt(x)))
fig.suptitle('Leistungsharmonische und Marktdaten · Zeitmuster und Replikation',x=.01,ha='left',fontsize=13)
fig.savefig(HERE/'vergleich.png',dpi=180);plt.close(fig)
# Four panels show raw and cleaned selected relationship at each measurement site.
for pair,name in [(plot_keys[0],'nl_gas_l2'),(plot_keys[2],'be_preis_h11')]:
    ps=[p for p in ['Mainz','Bonn'] if (p,*pair) in datasets]
    fig,axes=plt.subplots(len(ps),2,figsize=(10,3.8*len(ps)),layout='constrained',squeeze=False)
    for i,p in enumerate(ps):
        a,b,ac,bc,s,d,t=datasets[(p,*pair)]
        for j,(x,y) in enumerate([(a,b),(ac,bc)]):
            ax=axes[i,j];ax.hexbin(x,y,gridsize=30,mincnt=1,cmap='Blues',linewidths=0)
            m,c=np.polyfit(x,y,1);xx=np.array([x.min(),x.max()]);ax.plot(xx,m*xx+c,color='#a35b3f',lw=1.5)
            ax.set_title(p+' · '+('roh' if j==0 else 'Zeitkontrollen')+' · r = '+fmt(corr(x,y)),loc='left',fontsize=11)
            ax.set_xlabel(labels[pair[0]]+' ('+snapshot['units'][pair[0]]+')',fontsize=9)
            ax.set_ylabel(('L2-Leistungsharmonische' if pair[2]=='harmonic_l2' else 'H11')+' (%)',fontsize=9)
            ax.spines[['top','right']].set_visible(False)
            ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)));ax.yaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
    fig.suptitle(short[0] if name=='nl_gas_l2' else short[2],x=.01,ha='left',fontsize=13)
    fig.savefig(HERE/(name+'.png'),dpi=170);plt.close(fig)
print(json.dumps([dict(period=r['period'],pair=r['pair'],r=r['r_within_day'],CI=r['day_bootstrap_95pct'],leave_day_range=[min(v['r'] for v in r['leave_one_day_out']),max(v['r'] for v in r['leave_one_day_out'])]) for r in checked],ensure_ascii=True))
