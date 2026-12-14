"""Offline screening and reproducible, paired GUI examples; no API downloads."""
from __future__ import annotations
from projektpfade import ROOT
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from collections import defaultdict
import argparse, gzip, hashlib, json, math
import numpy as np

WEB = ROOT/'editor/web'
LOCAL = WEB/'public/lokal'
REPORT = ROOT/'daten/berichte/beispiele'
INPUT = ROOT/'daten/konfiguration/beispiel-eingaben.json.gz'
BERLIN = ZoneInfo('Europe/Berlin')
PERIODS = [
 ('vergleich-2025-07','Freiburg Juli 2025','2025-06-30T22:00Z','2025-07-31T22:00Z'),
 ('vergleich-2025-10','Freiburg Oktober 2025','2025-09-30T22:00Z','2025-10-31T23:00Z'),
 ('vergleich-2026-07','Freiburg Juli 2026','2026-06-30T22:00Z','2026-07-31T22:00Z'),
 ('mainz','Mainz vor Zeitumstellung','2026-09-30T22:00Z','2026-10-24T22:00Z'),
 ('bonn','Bonn November 2026','2026-11-08T23:00Z','2026-11-15T23:00Z'),
]
def epoch(s): return int(datetime.fromisoformat(s.replace('Z','+00:00')).timestamp())
def iso(t): return datetime.fromtimestamp(int(t),timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def load(p): return json.loads(p.read_text(encoding='utf-8'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps(d,ensure_ascii=False,allow_nan=False,indent=2)+'\n',encoding='utf-8')
def dump_gzip(p,d):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_bytes(gzip.compress(json.dumps(d,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode(),mtime=0))

def prepare_inputs():
 """One-time copy of documented, normalized existing offline evidence."""
 specs=[('de-a86',ROOT/'analysis/ohne_rampen/de_bilanzsaldo_input.json',None),
        ('nl-balance',ROOT/'analysis/breite_suche/laenderfrequenz/auswahl_eingangsdaten.json.gz','NL | Bilanzsaldo'),
        ('be-price',ROOT/'analysis/breite_suche/harmonische/marktdaten.json.gz','BE:balancing_price_A04')]
 result={}
 for key,path,field in specs:
  raw=path.read_bytes();doc=json.loads(gzip.decompress(raw) if raw[:2]==b'\x1f\x8b' else raw)
  values=doc['data'] if field is None else doc[field] if key=='nl-balance' else doc['data'][field]
  data={iso(int(t) if str(t).isdigit() else epoch(t)):float(v) for t,v in values.items() if v is not None and math.isfinite(float(v))}
  result[key]=dict(title={'de-a86':'Deutschland · A86/A19-Bilanzsaldo','nl-balance':'Niederlande · Bilanzsaldo','be-price':'Belgien · Ausgleichsenergiepreis A04'}[key],unit='EUR/MWh' if key=='be-price' else 'MW',data=data,source='ENTSO-E Transparency Platform; vorhandener normierter Offline-Eingang',sourceUrl='https://transparency.entsoe.eu/',originalFile=str(path.relative_to(ROOT)),originalSha256=sha(path),originalMetadata=doc.get('metadata',{}).get(field,{}),note='Keine neuen Abrufe. DE-A86 ist der tatsächliche deutsche Bestandteil der CE-Summe, kein NRV-Ersatz. A04/A05 sind im BE-Eingang identisch und keine unabhängigen Bestätigungen.')
 INPUT.parent.mkdir(parents=True,exist_ok=True)
 INPUT.write_bytes(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),mtime=0))

def values(doc):
 return {epoch(t):float(v) for t,v in doc['data'].items() if v is not None and isinstance(v,(int,float)) and math.isfinite(v)}

def hourly(data,step):
 """Native interval means, duration-weighted; never fill across missing points."""
 buckets=defaultdict(lambda:[0.,0])
 for t,v in data.items():
  for h in range(t//3600*3600,t+step,3600):
   covered=min(t+step,h+3600)-max(t,h)
   if covered>0: buckets[h][0]+=v*covered;buckets[h][1]+=covered
 if any(n>3600 for s,n in buckets.values()):raise ValueError('Overlapping native intervals')
 return {t:s/n for t,(s,n) in buckets.items() if n>=3420}

def frequency(data):
 buckets=defaultdict(list)
 for t,v in data.items():buckets[t//3600*3600].append((t,v))
 level={};unrest={}
 for h,points in buckets.items():
  if len(points)<57:continue
  x=np.array([(t-h)/60 for t,v in points]);y=(np.array([v for t,v in points])-50)*1000
  x-=x.mean();centered=y-y.mean()
  level[h]=float(y.mean());unrest[h]=float(np.sqrt(np.mean((centered-x*(x@centered)/(x@x))**2)))
 return {'level':level,'unrest':unrest}

def difference(data):return {t:v-data[t-3600] for t,v in data.items() if t-3600 in data}
def residual(a,g):
 _,groups=np.unique(g,return_inverse=True)
 return a-np.bincount(groups,weights=a)[groups]/np.bincount(groups)[groups]
def adjust(a,slots,days,mode):
 if mode=='raw':return a.copy()
 if mode=='profile':return residual(a,slots)
 a=a.copy()
 for _ in range(100):
  before=a.copy();a=residual(residual(a,slots),days)
  if np.max(np.abs(a-before))<1e-10:break
 return a
def corr(a,b):
 if len(a)<20 or np.std(a)<1e-10 or np.std(b)<1e-10:return None
 return float(np.corrcoef(a,b)[0,1])

def control_residuals(a,b,slots,days,covariates):
 ar=adjust(a,slots,days,'within_day');br=adjust(b,slots,days,'within_day')
 controls=np.column_stack([adjust(c,slots,days,'within_day') for c in covariates])
 scale=np.std(controls,axis=0);controls=controls[:,scale>1e-10]/scale[scale>1e-10]
 design=np.column_stack([np.ones(len(a)),controls])
 return ar-design@np.linalg.lstsq(design,ar,rcond=None)[0],br-design@np.linalg.lstsq(design,br,rcond=None)[0]

def paired(x,y,period,pv=False):
 lo,hi=map(epoch,period[2:]);times=sorted(t for t in x.keys()&y.keys() if lo<=t and t+3600<=hi)
 if pv:times=[t for t in times if 6<=datetime.fromtimestamp(t,BERLIN).hour<20]
 local=[datetime.fromtimestamp(t,BERLIN) for t in times]
 return (np.array(times,dtype=np.int64), np.array([x[t] for t in times]),np.array([y[t] for t in times]),np.array([d.hour for d in local]),np.array([d.date().toordinal() for d in local]))

def statistics(x,y,period,pv=False):
 ts,a,b,s,d=paired(x,y,period,pv)
 if len(a)<48 or len(set(d))<3:return None
 clean_a,clean_b=adjust(a,s,d,'profile'),adjust(b,s,d,'profile')
 ar,br=adjust(a,s,d,'within_day'),adjust(b,s,d,'within_day')
 if corr(a,b) is None and corr(clean_a,clean_b) is None:return None
 mid=(epoch(period[2])+epoch(period[3]))//2
 halves=[]
 for mask in [ts<mid,ts>=mid]:
  halves.append(corr(adjust(a[mask],s[mask],d[mask],'profile'),adjust(b[mask],s[mask],d[mask],'profile')) if mask.sum()>=24 else None)
 return dict(period=period[0],label=period[1],n=len(a),days=len(set(d)),r_raw=corr(a,b),r_profile=corr(clean_a,clean_b),r_within_day=corr(ar,br),r_halves=halves)

def read_sources():
 cache=ROOT/'.comparison-cache/beispiele-stunden.json.gz'
 if cache.exists():
  cached=json.loads(gzip.decompress(cache.read_bytes()))
  current={str(p.relative_to(ROOT)) for p in LOCAL.glob('*.json') if not p.stem.startswith('ex-')}|{str(INPUT.relative_to(ROOT))}
  if set(cached['manifest'])==current and all(sha(ROOT/p)==checksum for p,checksum in cached['manifest'].items()):
   for source in cached['sources'].values():source['hourly']={int(t):v for t,v in source['hourly'].items()}
   return cached['sources'],cached['notes'],cached['manifest']
 sources={};notes=[];manifest={}
 for p in sorted(LOCAL.glob('*.json')):
  if p.stem.startswith('ex-'):continue
  doc=load(p);unit=doc.get('unit','');data=values(doc)
  manifest[str(p.relative_to(ROOT))]=sha(p)
  if len(data)<2:continue
  times=np.array(sorted(data));step=int(doc.get('resolutionSeconds') or np.median(np.diff(times)))
  if step<=0 or step>3600 or unit in ['Hz','Status','Anzahl'] or doc.get('documentType')=='A53':
   notes.append(dict(source=p.stem,reason='Frequenzkontrolle, Status/Ereignis oder ungeeignete native Auflösung'));continue
  if unit=='MWh':
   # Derived MW files already expose these quantities; do not rank energies as power.
   notes.append(dict(source=p.stem,reason='Native Energie; separate MW-Darstellung verwenden'));continue
  h=hourly(data,step)
  if h:sources[p.stem]=dict(title=doc['title'],unit=unit,hourly=h,path=str(p.relative_to(ROOT)),nativeStep=step,description=doc.get('description',''))
 aux=json.loads(gzip.decompress(INPUT.read_bytes()))
 for key,doc in aux.items():sources[key]=dict(title=doc['title'],unit=doc['unit'],hourly=hourly(values(doc),900),path=str(INPUT.relative_to(ROOT))+'#'+key,nativeStep=900)
 manifest[str(INPUT.relative_to(ROOT))]=sha(INPUT)
 cache.write_bytes(gzip.compress(json.dumps(dict(sources=sources,notes=notes,manifest=manifest),ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),mtime=0))
 return sources,notes,manifest

def screen(sources,targets):
 records=[];seen={};duplicates={}
 all_times=sorted({t for p in PERIODS for t in range(epoch(p[2]),epoch(p[3]),3600)})
 for i,(key,source) in enumerate(sources.items()):
  data=source['hourly'];v=np.array([data.get(t,np.nan) for t in all_times])
  finite=np.isfinite(v)
  if finite.sum()<48 or np.nanstd(v)<1e-10:continue
  # Affine-equivalent input traces are not independent confirmations.
  standardized=np.where(finite,(v-np.nanmean(v))/np.nanstd(v),np.nan)
  fingerprint=hashlib.sha256(np.round(standardized,8).tobytes()).hexdigest()
  if fingerprint in seen:duplicates[key]=seen[fingerprint];continue
  seen[fingerprint]=key
  pv=any(part in key.lower() for part in ['solar','-pv','residu','wind-pv','umrichter'])
  for op in ['value','difference']:
   x=data if op=='value' else difference(data)
   for target,y in targets.items():
    rows=[row for period in PERIODS if (row:=statistics(x,y,period,pv))]
    if not rows:continue
    primary=[r for r in rows if r['period']!='bonn' and r['r_profile'] is not None and r['r_within_day'] is not None]
    consistent=len(primary)>=2 and len({int(np.sign(r[k])) for r in primary for k in ['r_profile','r_within_day']})==1
    score=min([min(abs(r['r_profile']),abs(r['r_within_day'])) for r in primary],default=0) if consistent else 0
    half_ok=all(all(v is not None and v*r['r_profile']>0 for v in r['r_halves']) for r in primary)
    records.append(dict(source=key,title=source['title'],unit=source['unit'],operator=op,target=target,pvDaytime=pv,primaryPeriods=len(primary),consistent=consistent,halvesConsistent=half_ok,score=score,periods=rows))
  if i%100==0:print('Screened',i,'of',len(sources),'sources',flush=True)
 records.sort(key=lambda r:(r['primaryPeriods']==4,r['halvesConsistent'],r['score']),reverse=True)
 REPORT.mkdir(parents=True,exist_ok=True)
 dump_gzip(REPORT/'screening.json.gz',records)
 dump(REPORT/'screening-ueberblick.json',dict(inputSources=len(sources),distinctSourceShapes=len(seen),duplicates=duplicates,testedRecipes=len(records),testedPeriodComparisons=sum(len(r['periods']) for r in records),method='Feste UTC-Stunden, >=57/60 Minuten abgedeckt. Kein Zeitversatz, keine Fensteroptimierung. Wert und lückenlose Stundenänderung gegen Frequenzniveau und RMS nach Entfernung der individuellen Stundengeraden. Paarweise gleiche Stichprobe, Tagesprofil- und zusätzliche Tagesmittelkontrolle. Mainz nur vor Zeitumstellung. Keine unabhängigen p-Werte, keine Kausal- oder Prognosebehauptung. Verschiedene Quellenformen sind keine statistisch unabhängigen Quellen.',topFullCoverage=[r for r in records if r['primaryPeriods']==4][:15],topPartialCoverage=[r for r in records if 2<=r['primaryPeriods']<4][:15]))
 return records

def bootstrap_profile(a,b,s,d,repetitions=1000):
 """Resample complete local days and refit the daily profile each time."""
 unique=np.unique(d);rng=np.random.default_rng(20261214);out=[]
 blocks=[np.where(d==day)[0] for day in unique]
 for _ in range(repetitions):
  ix=np.concatenate([blocks[i] for i in rng.integers(0,len(blocks),len(blocks))])
  r=corr(residual(a[ix],s[ix]),residual(b[ix],s[ix]))
  if r is not None:out.append(r)
 return np.quantile(out,[.025,.975]).tolist() if len(out)>=repetitions*.9 else None

def publish_examples(sources,targets,records):
 """Publish explicitly derived, paired data; the GUI needs no hidden operators."""
 recipes=[
  dict(id='nrv-delta',title='Δ NRV-Saldo und Frequenz',source='nrv-op',operator='difference',target='level',group='Frequenz und Bilanz',default='vergleich-2026-07',note='Beständiger Kandidat der bisherigen Suche; Kontrollrechnung auf festen Stunden. Regelantwort und Frequenz sind gekoppelt, keine einseitige Ursache.'),
  dict(id='ce-delta',title='Δ CE-Bilanzsaldo und Frequenz',source='ce-bilanzsaldo',operator='difference',target='level',group='Frequenz und Bilanz',default='vergleich-2026-07',note='CE ist eine feste Teilsumme meldender Gebiete. Mit CE ohne Deutschland vergleichen.'),
  dict(id='ce-ohne-de',title='Δ CE-Bilanzsaldo ohne Deutschland',source='ce-ohne-de',operator='difference',target='level',group='Frequenz und Bilanz',default='vergleich-2026-07',note='Der deutsche A86/A19-Bestandteil wird auf identischen verfügbaren Stunden subtrahiert; kein Ersatz durch NRV. Gebietsabdeckung bleibt unvollständig.'),
  dict(id='pv-kontrolle',title='PV-Änderung: Rohdaten und Tagesprofilkontrolle',source='solar',operator='difference',target='level',group='Tagesgang und Kontrollen',default='vergleich-2026-07',pv=True,note='Beide Seiten 06–20 Uhr Europe/Berlin. Zeigt den Unterschied zwischen gemeinsamem Tagesgang und zusätzlichen Schwankungen; Juli und Oktober getrennt vergleichen.'),
  dict(id='srl-soll',title='aFRR-Sollwert und Frequenz',source='rl-srl-soll-minute',operator='value',target='level',group='Regelenergie',default='vergleich-2026-07',note='Sollwert ist kein Nachweis tatsächlicher Erbringung. Stundenmittel der veröffentlichten Minutenwerte; die tatsächliche Abdeckung ist je Messzeitraum dokumentiert.'),
  dict(id='afrr-ist',title='Aktivierte aFRR netto und Frequenz',source='afrr-netto',operator='value',target='level',group='Regelenergie',default='vergleich-2026-07',note='Betriebliche aFRR: positive minus negative Aktivierung, nur auf gemeinsamen Stunden. Deutschlandwerte; keine Addition unterschiedlicher Regelrichtungen.'),
  dict(id='be-h11',title='Belgischer Preis und H11 in Bonn',source='be-price',operator='value',target='h11',group='Lokale Harmonik · explorativ',default='bonn',note='Nur sieben Tage Bonn; signierte Leistungsharmonische H11 in Prozent, keine nachgewiesene Spannungsharmonik. Zusätzlich Tagesmittel und DE-Last/lokale Spannung kontrollieren. Kein Herkunfts- oder Kausalnachweis.'),
  dict(id='nl-bilanz',title='Niederländischer Bilanzsaldo und Frequenz',source='nl-balance',operator='value',target='level',group='Frequenz und Bilanz',default='vergleich-2026-07',note='Auffälliger Kandidat der früheren Ländersuche; normierter Originaleingang mitgeliefert. Landesbilanz reagiert selbst auf Regelung. Keine niederländische Ursache identifiziert.'),
  dict(id='residuallast-unruhe',title='Residuallaständerung und Frequenzunruhe',source='ce-residuallast',operator='abs_difference',target='unrest',group='Tagesgang und Kontrollen',default='mainz',pv=True,note='Frequenzunruhe: RMS der Minutenmittel nach Entfernung der individuellen Stundengeraden. Zeitabhängiger Kandidat; Juli 2026 als Gegenprobe verwenden. Keine Unruhe unterhalb einer Minute messbar.'),
  dict(id='last-h7',title='Deutsche Last und Betrag von H7',source='last',operator='value',target='h7',group='Lokale Harmonik · explorativ',default='bonn',note='Betrag des festen H7-Stundenmittels. Mainz und Bonn getrennt betrachten; lokale Leistungsharmonische. Gemeinsame Tagesniveaus können hohe Rohbeziehungen erklären.'),
 ]
 # Strict sums/differences: never fabricate a missing component.
 def subtract(a,b):return {t:a[t]-b[t] for t in a.keys()&b.keys()}
 sources['ce-ohne-de']=dict(title='CE-Bilanzsaldo ohne Deutschland A86',unit='MW',hourly=subtract(sources['ce-bilanzsaldo']['hourly'],sources['de-a86']['hourly']),path='derived:ce-bilanzsaldo - de-a86',dependencies=[sources['ce-bilanzsaldo']['path'],sources['de-a86']['path']])
 sources['afrr-netto']=dict(title='Aktivierte deutsche aFRR netto',unit='MW',hourly=subtract(sources['rl-20-2-deutschland-positiv']['hourly'],sources['rl-20-2-deutschland-negativ']['hourly']),path='derived:positive - negative aFRR',dependencies=[sources['rl-20-2-deutschland-positiv']['path'],sources['rl-20-2-deutschland-negativ']['path']])
 targets=dict(targets,h11=sources['h11']['hourly'],h7={t:abs(v) for t,v in sources['h7']['hourly'].items()},**{'afrr-netto':sources['afrr-netto']['hourly']})
 # Add only a small, diverse set from this run after examining complete controls.
 selections=REPORT/'zusatzauswahl.json'
 if selections.exists():recipes+=load(selections)
 catalog=[];info={};templates=[];results={};rejected=[]
 for recipe in recipes:
  source=sources[recipe['source']];x=source['hourly'];op=recipe['operator'];target=recipe['target']
  if op in ['difference','abs_difference']:x=difference(x)
  if op=='abs_difference':x={t:abs(v) for t,v in x.items()}
  y=targets[target];covariates=[]
  control_keys=recipe.get('controls',['last','spannung'] if recipe['id']=='be-h11' else [])
  if control_keys:
   covariates=[sources[k]['hourly'] for k in control_keys]
   keep=x.keys()&y.keys()
   for covariate in covariates:keep&=covariate.keys()
   x={t:x[t] for t in keep};y={t:y[t] for t in keep}
  title_x=('Δh ' if op!='value' else '')+source['title']
  if op=='abs_difference':title_x='|'+title_x+'|'
  title_y={'level':'Mittlere Frequenzabweichung von 50 Hz','unrest':'Frequenzunruhe ohne individuelle Stundenrampe','h11':'Signierte Leistungsharmonische H11','h7':'Betrag des H7-Stundenmittels','afrr-netto':'Aktivierte deutsche aFRR netto'}[target]
  unit_y='mHz' if target in ['level','unrest'] else sources[target]['unit']
  modes=['raw','profile','within_day']+(['controls'] if covariates else [])
  output={mode:[{},{}] for mode in modes};stats=[]
  for period in PERIODS:
   if recipe['id']=='be-h11' and period[0]!='bonn':continue
   ts,a,b,s,d=paired(x,y,period,recipe.get('pv',False))
   if len(a)<48 or len(set(d))<3:continue
   row=statistics(x,y,period,recipe.get('pv',False))
   if row is None:continue
   row['day_block_bootstrap_profile_95pct']=bootstrap_profile(a,b,s,d)
   for mode in modes:
    ar=adjust(a,s,d,'within_day' if mode=='controls' else mode);br=adjust(b,s,d,'within_day' if mode=='controls' else mode)
    if mode=='controls':
     controls=[np.array([c[int(t)] for t in ts]) for c in covariates]
     ar,br=control_residuals(a,b,s,d,controls)
     row['r_extra_controls']=corr(ar,br)
     row['r_control_halves']=[]
     middle=(epoch(period[2])+epoch(period[3]))//2
     for mask in [ts<middle,ts>=middle]:
      row['r_control_halves'].append(corr(*control_residuals(a[mask],b[mask],s[mask],d[mask],[c[mask] for c in controls])) if mask.sum()>=24 else None)
     row['r_control_leave_day_out']=[corr(*control_residuals(a[d!=day],b[d!=day],s[d!=day],d[d!=day],[c[d!=day] for c in controls])) for day in np.unique(d)]
    output[mode][0].update({iso(t):float(v) for t,v in zip(ts,ar)})
    output[mode][1].update({iso(t):float(v) for t,v in zip(ts,br)})
   stats.append(row)
  if not stats:
   rejected.append(dict(id=recipe['id'],reason='Keine ausreichende gemeinsame Stichprobe'));continue
  valid_periods={r['period'] for r in stats}
  if recipe['default'] not in valid_periods:recipe=dict(recipe,default=stats[0]['period'])
  results[recipe['id']]=dict(recipe=recipe,statistics=stats)
  variables=[]
  mode_labels={'raw':'Rohwerte','profile':'Tagesprofil entfernt','within_day':'Tagesprofil und Tagesmittel entfernt','controls':'zusätzliche Kontrollgrößen entfernt'}
  for mode in modes:
   for side,label,unit in [(0,title_x,source['unit']),(1,title_y,unit_y)]:
    key='ex-'+recipe['id']+'-'+mode+'-'+str(side)
    title=label+' · '+mode_labels[mode]
    description=recipe['note']+' Feste UTC-Stunden; mindestens 57 von 60 Minuten zeitlich abgedeckt. X und Y verwenden dieselben Stunden je Zeitraum. Tagesprofile werden paarweise je Messzeitraum in Europe/Berlin geschätzt. Oktober 2026 nur vor der Zeitumstellung. Keine Interpolation. '+('Zusätzliche lineare Kontrollen nach Tagesprofil- und Tagesmittelabzug. ' if mode=='controls' else '')+'Modus: '+mode_labels[mode]+'. Die Berechnung erfolgt beim Offline-Import, nicht durch gleitende GUI-Operatoren. Gesamtbericht: daten/berichte/beispiele/auswertung.json. Explorative Auswahl, keine Korrektur für Mehrfachsuche; überlappende Quellen und Varianten sind keine unabhängigen Bestätigungen.'
    inputs=source.get('dependencies',[source['path']])+(['editor/web/public/lokal/freq.json'] if target in ['level','unrest'] else sources[target].get('dependencies',[sources[target]['path']]))
    if covariates:inputs+=[sources[k]['path'] for k in control_keys]
    dump(LOCAL/(key+'.json'),dict(title=title,unit=unit,data=dict(sorted(output[mode][side].items())),source='Berechnete Beispieldaten · dokumentierte Offline-Analyse',sourceUrl='/beispiele-methodik.html',description=description,resolutionSeconds=3600,derived=True,recipeId=recipe['id'],mode=mode,inputSources=inputs,analysisPeriods=PERIODS,statistics=stats))
    catalog.append(dict(id=key,label=title,shortLabel=title,unit=unit,zone='DE_LU',category='markt',group='Berechnete Beispieldaten · '+recipe['group'],blobPath='lokal/'+key+'.json'))
    info['lokal/'+key+'.json']=dict(description=description,source='Berechnete Beispieldaten; Quellen und Verfahren im Methodenbericht',sourceUrl='/beispiele-methodik.html')
    variables.append(dict(catalogId=key,key=('x' if side==0 else 'y')+'_'+mode,label=title))
  default_mode='controls' if covariates else 'profile'
  description=recipe['note']+' Ansicht startet mit '+mode_labels[default_mode]+'. Über die X-/Y-Auswahl auf Rohwerte oder die zusätzliche Tagesmittelkontrolle wechseln; Messzeiträume einzeln vergleichen. Feste Stunden statt gleitender Mittel.'
  templates.append(dict(id='beispiel-'+recipe['id'],name=recipe['title'],folder='Geprüfte Beispiele/'+recipe['group'],description=description,series=variables,axisX='x_'+default_mode,axisY='y_'+default_mode,defaultRun=recipe['default']))
 # Keep personal saved evaluations untouched; curated examples are built-ins.
 old=WEB/'lib/zusatz-beispiele.json'
 if old.exists():
  keep={e['blobPath'] for e in catalog}
  for entry in load(old):
   if entry['blobPath'].startswith('lokal/ex-') and entry['blobPath'] not in keep:(WEB/'public'/entry['blobPath']).unlink(missing_ok=True)
 dump(old,catalog);dump(WEB/'lib/beispiele-info.json',info);dump(WEB/'lib/beispiele-vorlagen.json',templates)
 dump(REPORT/'auswertung.json',dict(method='Feste Stunden; alle GUI-Varianten eines Beispiels auf identischen Punkten; Kontrollen pro Messzeitraum neu geschätzt. Tages-Blockbootstrap mit erneut geschätztem Tagesprofil, keine Mehrfachsuchkorrektur. Nur historische Vergleiche, keine Prognosevalidierung.',recipes=results,rejected=rejected,seriesCount=len(catalog),templateCount=len(templates)))
 print('Published',len(templates),'reviewed examples;',len(catalog),'derived source series',flush=True)

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--prepare-inputs',action='store_true');parser.add_argument('--screen-only',action='store_true');parser.add_argument('--publish-only',action='store_true');args=parser.parse_args()
 if args.prepare_inputs:prepare_inputs()
 sources,excluded,manifest=read_sources();targets=frequency(values(load(LOCAL/'freq.json')))
 targets.update(h7_abs={t:abs(v) for t,v in sources['h7']['hourly'].items()},h11=sources['h11']['hourly'])
 print('Loaded',len(sources),'numeric source series',flush=True)
 if args.publish_only and load(REPORT/'eingangspruefsummen.json')['sha256']!=manifest:
  raise RuntimeError('Screening inputs changed; run the full screening before publishing')
 records=json.loads(gzip.decompress((REPORT/'screening.json.gz').read_bytes())) if args.publish_only else screen(sources,targets)
 # Frequency-derived inputs are positive controls, not discoveries. Reconcile
 # cached screening metrics without changing any originally tested correlation.
 for record in records:
  record['diagnosticOnly']=record['source']=='abweichung' or record['source'].startswith(('rl-20-7-','rl-20-8-')) or (record['target'] in ['h7_abs','h11'] and (record['source'] in ['spannung','thd'] or record['source'].startswith('h')))
  primary=[r for r in record['periods'] if r['period']!='bonn' and r['r_profile'] is not None and r['r_within_day'] is not None]
  record['consistent']=len(primary)>=2 and len({int(np.sign(r[k])) for r in primary for k in ['r_profile','r_within_day']})==1
  record['score']=min([min(abs(r['r_profile']),abs(r['r_within_day'])) for r in primary],default=0) if record['consistent'] else 0
 records.sort(key=lambda r:(r['primaryPeriods']==4,r['halvesConsistent'],r['score']),reverse=True)
 dump_gzip(REPORT/'screening.json.gz',records)
 overview=load(REPORT/'screening-ueberblick.json')
 if 'independentSourceShapes' in overview:overview['distinctSourceShapes']=overview.pop('independentSourceShapes')
 local=[]
 for record in records:
  if record['target'] not in ['h7_abs','h11'] or record['diagnosticOnly']:continue
  row=next((r for r in record['periods'] if r['period']=='bonn'),None)
  if row and row['r_profile'] is not None and row['r_within_day'] is not None and row['r_profile']*row['r_within_day']>0 and all(v is not None and v*row['r_profile']>0 for v in row['r_halves']):
   local.append(dict(source=record['source'],title=record['title'],operator=record['operator'],target=record['target'],bonn=row,score=min(abs(row['r_profile']),abs(row['r_within_day']))))
 local.sort(key=lambda r:r['score'],reverse=True)
 overview.update(topFullCoverage=[r for r in records if r['primaryPeriods']==4 and not r['diagnosticOnly']][:15],topPartialCoverage=[r for r in records if 2<=r['primaryPeriods']<4 and not r['diagnosticOnly']][:15],topLocalHarmonics=local[:15],positiveControls=[r for r in records if r['diagnosticOnly']][:10],note='Verschiedene Quellenformen sind keine statistisch unabhängigen Quellen. k·Delta f und Frequenzabweichungskennzahlen werden ausdrücklich als positive Kontrollen geführt, nicht als neue Beziehungen. Harmonik-Zusatzsuche: H7-Betrag und H11 auf festen Stunden; Bonner Treffer sind keine unabhängige Replikation an mehreren Messorten.')
 dump(REPORT/'screening-ueberblick.json',overview)
 dump(REPORT/'eingangspruefsummen.json',dict(sha256=manifest,excluded=excluded,periods=PERIODS))
 if not args.screen_only: publish_examples(sources,targets,records)

if __name__=='__main__':main()
