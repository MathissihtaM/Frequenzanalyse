"""Fetch and append CE metrics for the drift window, using existing fixed footprints.

Original responses are cached separately from monthly requests. No credentials or
credential-bearing URLs are persisted. Existing observations outside the window
are preserved; all sums require complete cases for their declared contributors.
"""
from __future__ import annotations
from projektpfade import ROOT as PROJECT_ROOT
import argparse
import concurrent.futures
import gzip
import json
import math
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
import kontinentaleuropa_abrufen as api
from kontinentaleuropa_aufbereiten import combine, ratio, euro

ROOT = PROJECT_ROOT
LOCAL = ROOT/'editor/web/public/lokal'
WINDOW = json.loads((ROOT/'daten/konfiguration/driftzeitraum.json').read_text(encoding='utf-8'))
START, END = WINDOW['start'], WINDOW['endExclusive']
LO, HI = (api.epoch(t) for t in (START, END))
CACHE = api.CACHE/WINDOW['id']
CACHE.mkdir(exist_ok=True)
EXCLUDED = {'TR', 'UA', 'MA', 'DZ', 'TN', 'EG', 'LY', 'SD', 'EH'}
KINDS = ('generation', 'load', 'price', 'imbalance', 'balancing_price')


def requested_jobs():
    zones = [z for z in api.ZONES if z not in EXCLUDED]
    return ([(z, k) for z in zones for k in KINDS if not (z == 'DE_LU' and k == 'imbalance')]
            + [(z, 'imbalance') for z in api.GERMAN_CONTROLS])


@lru_cache(maxsize=None)
def read(zone, kind):
    path = CACHE/f'{zone}-{kind}.json.gz'
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {'data': {}, 'notes': ['Not downloaded']}


def fetch(zone, kind, areas, credential):
    path = CACHE/f'{zone}-{kind}.json.gz'
    if path.exists():
        cached = read(zone, kind)
        if cached.get('parserVersion') == 3 and cached.get('window') == [START, END]:
            return zone, kind, cached
    params = dict(documentType=dict(generation='A75', load='A65', price='A44', imbalance='A86', balancing_price='A85')[kind],
                  periodStart=datetime.fromtimestamp(LO, timezone.utc).strftime('%Y%m%d%H%M'),
                  periodEnd=datetime.fromtimestamp(HI, timezone.utc).strftime('%Y%m%d%H%M'))
    area = areas[zone]
    if kind == 'generation': params.update(processType='A16', in_Domain=area)
    elif kind == 'load': params.update(processType='A16', outBiddingZone_Domain=area)
    elif kind == 'price': params.update(in_Domain=area, out_Domain=area)
    else: params.update(controlArea_Domain=areas['DE'] if zone == 'DE_LU' else area)
    rawpath = CACHE/f'{zone}-{kind}.xml.gz'
    if rawpath.exists():
        raw = gzip.decompress(rawpath.read_bytes())
    else:
        for attempt in range(3):
            try:
                url = 'https://web-api.tp.entsoe.eu/api?'+urllib.parse.urlencode(dict(params, securityToken=credential))
                with urllib.request.urlopen(url, timeout=90) as response: raw = response.read()
                break
            except urllib.error.HTTPError as error:
                if error.code == 400:
                    raw = error.read()
                    break
                if attempt == 2: raise RuntimeError(f'{zone} {kind}: HTTP {error.code}') from None
            except (TimeoutError, urllib.error.URLError):
                if attempt == 2: raise RuntimeError(f'{zone} {kind}: network timeout/failure') from None
            time.sleep(3*(attempt+1))
        rawpath.write_bytes(gzip.compress(raw))
    try: result = api.parse(raw, kind, LO, HI)
    except Exception as error: result = dict(data={}, notes=[str(error)], nativeResolutionSeconds=[], currencies=[])
    result.update(query=params, provider='ENTSO-E Transparency Platform', parserVersion=3, window=[START, END])
    path.write_bytes(gzip.compress(json.dumps(result).encode()))
    return zone, kind, result


def download(workers=4):
    areas = api.mappings()
    jobs = requested_jobs()
    pending = [(z,k) for z,k in jobs if not (CACHE/f'{z}-{k}.json.gz').exists()]
    credential = api.token() if pending else ''
    failures = []
    with concurrent.futures.ThreadPoolExecutor(workers) as pool:
        futures = {pool.submit(fetch,z,k,areas,credential):(z,k) for z,k in jobs}
        for future in concurrent.futures.as_completed(futures):
            z,k = futures[future]
            try:
                _,_,doc = future.result()
                print(z,k,sum(len(v) for v in doc['data'].values()),'; '.join(doc.get('notes',[]))[:100],flush=True)
            except Exception as error:
                failures.append(dict(zone=z,kind=k,error=str(error)))
                print('FAILED',z,k,str(error),flush=True)
    api.dump(CACHE/'download-failures.json',failures)
    print('Download finished:',len(jobs),'jobs;',len(failures),'failures',flush=True)
    if failures: raise RuntimeError('Some download jobs failed; rerun to retry cached-independent failures')


def balance(doc):
    data=doc['data'];pos=data.get('imbalance_A01',{});neg=data.get('imbalance_A02',{});net=data.get('imbalance_A03',{})
    out={t:-v for t,v in data.get('imbalance_None',{}).items()}
    out.update({t:-v for t,v in net.items()});out.update({t:-v for t,v in pos.items()});out.update(neg)
    for t in pos.keys() & neg.keys(): out[t]=neg[t]-pos[t]
    return out


def build():
    missing=[f'{z}/{k}' for z,k in requested_jobs() if not (CACHE/f'{z}-{k}.json.gz').exists()]
    if missing: raise RuntimeError('Drift cache incomplete; run --download first: '+', '.join(missing))
    catalog=json.loads((ROOT/'editor/web/lib/zusatz-kontinentaleuropa.json').read_text(encoding='utf-8'))
    docs={e['id']:json.loads((LOCAL/Path(e['blobPath']).name).read_text(encoding='utf-8')) for e in catalog}
    output={};audits={};grids=[api.iso(t) for t in range(LO,HI,900)]

    def contributors(key):
        zones=docs[key]['aggregation']['contributors']
        if EXCLUDED.intersection(zones): raise ValueError(f'{key}: excluded country in reference footprint')
        return zones

    def load(zone):return read(zone,'load')['data'].get('load',{})
    def psr(zone,code):return read(zone,'generation')['data'].get(code,{})
    def add(key,values,extra=None):
        values={t:v for t,v in values.items() if START<=t<END and math.isfinite(v)}
        output[key]=values
        zones=contributors(key)
        audits[key]=dict(contributors=zones,expectedPoints=len(grids),points=len(values),
                        missingTimestamps=[t for t in grids if t not in values],**(extra or {}))

    for key in ('ce-last','ce-last-erzeugungsgebiete'):
        add(key,combine([load(z) for z in contributors(key)]))
    types=docs['ce-erzeugung']['aggregation']['includedPSRTypes']
    add('ce-erzeugung',combine([combine([psr(z,c) for c in types[z]]) for z in contributors('ce-erzeugung')]),dict(includedPSRTypes=types))
    by_psr={}
    for key,doc in docs.items():
        code=doc['aggregation'].get('psrType')
        if code:
            values=combine([psr(z,code) for z in contributors(key)])
            by_psr[code]=values;add(key,values)
    for key,doc in docs.items():
        codes=doc['aggregation'].get('components')
        if not codes: continue
        values=combine([by_psr[c] for c in codes]);demand=output['ce-last-erzeugungsgebiete']
        if key=='ce-residuallast': values={t:demand[t]-values[t] for t in demand.keys()&values.keys()}
        elif doc['unit']=='%': values=ratio(values,demand)
        add(key,values)
    count={t:sum(t in load(z) for z in contributors('ce-last-meldende-gebiete')) for t in grids}
    add('ce-last-meldende-gebiete',count)
    for key,kind,field in [('ce-preis','price','price'),('ce-aep-ueberdeckung','balancing_price','balancing_price_A04'),('ce-aep-unterdeckung','balancing_price','balancing_price_A05')]:
        zs=contributors(key);prices={z:euro(read(z,kind)['data'].get(field,{}),read(z,kind).get('currencies',[])) for z in zs}
        numerator=combine([{t:v*load(z)[t] for t,v in prices[z].items() if t in load(z)} for z in zs]);denominator=combine([load(z) for z in zs])
        add(key,{t:numerator[t]/denominator[t] for t in numerator.keys()&denominator.keys() if denominator[t]>0})
    balances={z:balance(read(z,'imbalance')) for z in contributors('ce-bilanzsaldo') if z!='DE_LU'}
    if 'DE_LU' in contributors('ce-bilanzsaldo'):balances['DE_LU']=combine([balance(read(z,'imbalance')) for z in api.GERMAN_CONTROLS])
    add('ce-bilanzsaldo',combine(list(balances.values())))
    if set(output)!=set(docs):raise ValueError('Unprocessed CE metric: '+str(set(docs)-set(output)))
    # Stage all documents before publishing any to avoid partial changes on validation failure.
    staged={}
    for key,doc in docs.items():
        outside={t:v for t,v in doc['data'].items() if not START<=t<END}
        doc['data']=dict(sorted({**outside,**output[key]}.items()))
        doc['aggregation'].setdefault('analysisWindows',{})[WINDOW['id']]=dict(start=START,endExclusive=END,
            contributorPolicy='Same fixed contributors and generation types as reference months; complete cases only.',
            excludedCountries=['TR','UA'],excludedRegion='North Africa',**audits[key])
        staged[key]=json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    for key,text in staged.items():
        path=LOCAL/f'{key}.json';path.write_text(text,encoding='utf-8')
    raw_audit={}
    for z in [z for z in api.ZONES if z not in EXCLUDED]+api.GERMAN_CONTROLS:
        raw_audit[z]={k:dict(points={f:len(v) for f,v in read(z,k)['data'].items()},
                            nativeResolutionSeconds=read(z,k).get('nativeResolutionSeconds',[]),
                            notes=read(z,k).get('notes',[])) for k in KINDS if (CACHE/f'{z}-{k}.json.gz').exists()}
    report=dict(window=WINDOW,excludedCountries=['TR','UA'],excludedRegion='North Africa',
                contributorPolicy='Reference-month footprint retained for every metric. Missing values are never replaced with zero.',
                series=audits,rawInputs=raw_audit)
    api.dump(ROOT/'daten/berichte/drift-europa-report.json',report)
    # Extend the main audit while retaining its reference-month validation and coverage.
    auditpath=ROOT/'daten/berichte/continental-coverage-report.json';audit=json.loads(auditpath.read_text(encoding='utf-8'))
    audit.setdefault('analysisWindows',{})[WINDOW['id']]=report
    for key in docs:audit['series'][key]['n']=len(docs[key]['data'])
    api.dump(auditpath,audit)
    info_path=ROOT/'editor/web/lib/kontinentaleuropa-info.json'
    info=json.loads(info_path.read_text(encoding='utf-8'))
    marker=' Zusätzliches September-Driftfenster:'
    for key in docs:
        entry=info[f'lokal/{key}.json']
        entry['description']=entry['description'].split(marker)[0]+marker+' 15.09.2026 19:00 bis 16.09.2026 12:00 MESZ; gleicher Kreis meldender Gebiete wie in den Vergleichsmonaten. '+str(audits[key]['points'])+' von 68 Viertelstunden verfügbar.'
    api.dump(info_path,info)
    documentation=ROOT/'docs/KONTINENTALEUROPA.md'
    text=documentation.read_text(encoding='utf-8').split('\n## September-Driftfenster')[0]
    text+='\n## September-Driftfenster\n\n15.09.2026 19:00 bis 16.09.2026 12:00 MESZ, jeweils fünf Stunden vor/nach dem Drift 00–07 Uhr. Die UTC-Grenzen stehen in `daten/konfiguration/driftzeitraum.json`. Türkei, Ukraine und Nordafrika sind ausgeschlossen.\n\nDie Reihen verwenden hier denselben festen Kreis meldender Gebiete und dieselben Erzeugungsarten wie in den fünf Referenzmonaten. Fehlende Meldungen erzeugen Lücken; der Gebietsumfang wird nicht von Viertelstunde zu Viertelstunde verändert. Originalauflösungen, einzelne fehlende Zeitpunkte und API-Abrufhinweise stehen in `daten/berichte/drift-europa-report.json` sowie unter `analysisWindows` im allgemeinen Gebietsbericht.\n\n| Metrik | Viertelstunden im Driftfenster |\n|---|---:|\n'
    for key,a in audits.items():text+=f"| {docs[key]['title']} | {a['points']} / 68 |\n"
    text+='\nReproduktion: `python tools/drift_europa.py --download --workers 4` lädt ausschließlich dieses Fenster und ergänzt alle vorhandenen CE-Metriken. Ohne `--download` werden die getrennt gespeicherten Rohantworten aus `.comparison-cache/continental/'+WINDOW['id']+'/` verwendet. Nach einem regulären Monatsneuaufbau wird dieses Fenster automatisch wieder ergänzt, sobald sein Importbericht vorhanden ist. Anschließend den lokalen GUI-Build aktualisieren.\n'
    documentation.write_text(text,encoding='utf-8')
    for key,a in audits.items():print(key,a['points'],'/',a['expectedPoints'],flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--download',action='store_true');parser.add_argument('--workers',type=int,default=4)
    args=parser.parse_args()
    if args.download:download(args.workers)
    build()
