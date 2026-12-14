"""Build local, provenance-carrying CE reporting aggregates from cached ENTSO-E data."""
from __future__ import annotations
import argparse, csv, gzip, json, math, re, urllib.request, xml.etree.ElementTree as ET
from functools import lru_cache
from datetime import datetime
from pathlib import Path
from kontinentaleuropa_abrufen import ROOT,CACHE,LOCAL,ZONES,MONTHS,GERMAN_CONTROLS,SCOPE_EXCLUSIONS,bounds,iso,dump

GROUP='Kontinentaleuropa · Meldedaten (Teilsumme)'
RESOLUTION_NOTE=' Originale Meldungen sind teilweise 30- oder 60-minütig; auf dem 15-Minuten-Raster bleiben Intervallmittel konstant. Für Gradienten sind dadurch entstehende Rasterstufen zu beachten.'
CATALOG=[];AUDIT={};DOCS={}
@lru_cache(maxsize=None)
def read(z,y,m,k):
    p=CACHE/f'{z}-{y}-{m:02}-{k}.json.gz'
    return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else dict(data={},notes=['Not downloaded'])
def combine(parts):
    """Strict complete-case addition; no missing observations become zero."""
    if not parts:return {}
    common=set(parts[0]).intersection(*(set(p) for p in parts[1:]))
    return {t:math.fsum(p[t] for p in parts) for t in sorted(common)}
def ratio(numerator,denominator):
    return {t:100*numerator[t]/denominator[t] for t in sorted(numerator.keys()&denominator.keys()) if denominator[t]>0}
def fx_rates():
    path=CACHE/'ecb-fx.xml'
    if not path.exists():return {}
    root=ET.fromstring(path.read_bytes());result={}
    for node in root.iter():
        date=node.get('time')
        if date:result[date]={c.get('currency'):float(c.get('rate')) for c in node if c.get('currency')}
    return result
FX=fx_rates()
EICS=json.loads((CACHE/'area-eic.json').read_text()) if (CACHE/'area-eic.json').exists() else {}
def euro(values,currencies):
    if currencies==['EUR']:return values
    if len(currencies)!=1:return {}
    currency=currencies[0];dates=sorted(FX);out={}
    from bisect import bisect_right
    for t,v in values.items():
        i=bisect_right(dates,t[:10])-1
        if i>=0:
            day=dates[i]
            if (datetime.fromisoformat(t[:10])-datetime.fromisoformat(day)).days<=7 and currency in FX[day]:out[t]=v/FX[day][currency]
    return out
def publish(key,label,unit,data,meta,description):
    if not data:return
    description='Auswertungsgebiet: Kontinentaleuropa ohne Türkei, Ukraine und Nordafrika. '+description
    title=f'CE · {label}'
    document=dict(title=title,unit=unit,data=dict(sorted(data.items())),aggregation=meta,description=description,
        source='ENTSO-E Transparency Platform',sourceUrl='https://transparency.entsoe.eu/',geographicCompleteness='partial',
        excludedRegions=SCOPE_EXCLUSIONS,warning='Teilsumme gemeldeter Gebiete innerhalb des festgelegten Auswertungsgebiets; verbleibende Meldelücken sind ausgewiesen.')
    dump(LOCAL/f'{key}.json',document)
    CATALOG.append(dict(id=key,label=title,shortLabel=title.replace(' · ',' '),unit=unit,zone='DE_LU',category='markt',group=GROUP,blobPath=f'lokal/{key}.json'))
    DOCS[key]=document
    AUDIT[key]=dict(label=title,unit=unit,n=len(data),**meta,description=description)
    print(key,len(data),flush=True)
def merge_kind(k,selector,zones=None):
    zones=zones or ZONES
    result={z:{} for z in zones};counts={z:[] for z in zones};res={z:set() for z in zones};notes={z:{} for z in zones}
    for z in zones:
        for y,m in MONTHS:
            doc=read(z,y,m,k);values=selector(doc)
            result[z].update(values);counts[z].append(len(values));res[z].update(doc.get('nativeResolutionSeconds',[]))
            if doc.get('notes'):notes[z][f'{y}-{m:02}']=doc['notes']
    eligible=[z for z in zones if all(n>0 for n in counts[z])]
    return result,eligible,dict(monthCounts=counts,nativeResolutionSeconds={z:sorted(v) for z,v in res.items()},notes=notes)
def metadata(contributors,extra=None):
    return dict(contributors=contributors,excludedEuropeanAreas=[z for z in ZONES if z not in contributors],
        contributorPolicy='Fixed set with available data in every requested month; complete cases only at every timestamp.',
        timeAlignment='Original interval means repeated within their declared 15/30/60-minute validity interval; no interpolation across gaps.',**(extra or {}))
def build():
    old_catalog_path=ROOT/'editor/web/lib/zusatz-kontinentaleuropa.json'
    previous=json.loads(old_catalog_path.read_text(encoding='utf-8')) if old_catalog_path.exists() else []
    load,load_z,load_audit=merge_kind('load',lambda d:d['data'].get('load',{}))
    # Sparse minor fuel types must not silently erase all load/PV observations.
    stable_types={}
    for z in ZONES:
        codes=set().union(*(read(z,y,m,'generation')['data'].keys() for y,m in MONTHS))
        stable_types[z]=[c for c in sorted(codes) if all(len(read(z,y,m,'generation')['data'].get(c,{})) >= .95*((bounds(y,m)[1]-bounds(y,m)[0])//900) for y,m in MONTHS)]
    def generation_total(d):
        # Find zone from the verified EIC in the cache query.
        area=d.get('query',{}).get('in_Domain')
        zone=next((z for z in ZONES if EICS.get(z)==area),None)
        return combine([d['data'][c] for c in stable_types.get(zone,[]) if c in d['data']])
    gen,gen_z,gen_audit=merge_kind('generation',generation_total)
    gen_audit['includedStablePSRTypes']=stable_types
    # One common geographic footprint for power, load and derived ratios.
    core=[z for z in ZONES if z in load_z and z in gen_z]
    if not core:raise RuntimeError('No common reporting footprint across all five months')
    meta=metadata(core)
    demand=combine([load[z] for z in core]);total=combine([gen[z] for z in core])
    desc='Summe der gemeldeten Gebiete mit festem Gebietsumfang über alle fünf Monate. Fehlende Zeitpunkte erzeugen Lücken. Nicht meldende Gebiete innerhalb des Auswertungsgebiets sind im Gebietsbericht ausgewiesen.'
    publish('ce-last','Last · alle meldenden Gebiete','MW',combine([load[z] for z in load_z]),metadata(load_z),desc)
    publish('ce-last-erzeugungsgebiete','Last · gleiche Gebiete wie Erzeugungsmix','MW',demand,meta,desc+' Diese Lastbasis wird für die abgeleiteten Anteile und die Residuallast verwendet.')
    publish('ce-erzeugung','Erzeugung · stabil gemeldeter Mix','MW',total,dict(**meta,includedPSRTypes=stable_types),desc+' Je Gebiet fester Satz von Erzeugungsarten mit mindestens 95 % Zeitabdeckung in jedem Monat. Selten gemeldete Typen bleiben unberücksichtigt; dies ist keine vollständige Bruttoerzeugung.')
    by_psr={}
    for code,label,key in [('B01','Biomasse einschließlich Biogas','biomasse'),('B02','Braunkohle','braunkohle'),('B03','Kohlegas','kohlegas'),('B04','Erdgas','erdgas'),('B05','Steinkohle','steinkohle'),('B06','Öl','oel'),('B07','Ölschiefer','oelschiefer'),('B08','Torf','torf'),('B09','Geothermie','geothermie'),('B10','Pumpspeicher · Erzeugung','pumpspeicher'),('B11','Laufwasser','laufwasser'),('B12','Speicherwasser','speicherwasser'),('B14','Kernenergie','kernenergie'),('B16','PV','solar'),('B17','Abfall','abfall'),('B18','Wind auf See','offshore'),('B19','Wind an Land','onshore'),('B25','Energiespeicher B25','speicher-b25')]:
        parts,eligible,audit=merge_kind('generation',lambda d,c=code:d['data'].get(c,{}))
        contributors=[z for z in core if z in eligible and all(n>=.95*((bounds(y,m)[1]-bounds(y,m)[0])//900) for n,(y,m) in zip(audit['monthCounts'][z],MONTHS))]
        if not contributors:continue
        values=combine([parts[z] for z in contributors]);by_psr[code]=values
        publish('ce-'+key,label+' · gemeldet','MW',values,metadata(contributors,dict(psrType=code,baseFootprint=core,minimumMonthlyTimeCoverage=.95)),
            desc+' Nur Gebiete, die diese Erzeugungsart in jedem Monat mit mindestens 95 % Zeitabdeckung explizit melden. Fehlende Erzeugungsarten werden nicht als null ergänzt. Die Typensumme kann daher verschiedene Gebietsabdeckung haben.')
    def derived(key,label,codes,share=False,subtract=False):
        if not all(c in by_psr for c in codes):return
        power=combine([by_psr[c] for c in codes])
        if subtract:power={t:demand[t]-power[t] for t in sorted(demand.keys()&power.keys())}
        values=ratio(power,demand) if share else power
        publish('ce-'+key,label,'%' if share else 'MW',values,dict(**meta,components=codes),
            desc+' Komponenten sind veröffentlichte Teilsummen; Anteile werden als Quotient der summierten Leistungen berechnet, nicht als Mittelwert nationaler Prozentsätze. Unvollständige Erzeugungsmeldungen können Anteile unterschätzen.')
    derived('kohle','Kohle · gemeldet',['B02','B05'])
    derived('wind','Wind gesamt · gemeldet',['B18','B19'])
    derived('wind-pv','Wind und PV · gemeldet',['B16','B18','B19'])
    derived('residuallast','Residuallast · Meldedaten',['B16','B18','B19'],subtract=True)
    derived('wind-pv-lastanteil','Wind und PV / Last · Meldedaten',['B16','B18','B19'],share=True)
    derived('thermisch-anteil','Gas, Kohle und Biomasse / Last · Meldedaten',['B01','B02','B04','B05'],share=True)
    derived('synchron-anteil','Synchronmaschinen / Last · Näherung',[c for c in ['B01','B02','B03','B04','B05','B06','B07','B08','B09','B10','B11','B12','B14','B17'] if c in by_psr],share=True)
    derived('umrichter-anteil','Wind und PV / Last · Umrichter-Näherung',['B16','B18','B19'],share=True)
    # Publish explicit geographic coverage, never present it as actual load coverage.
    count={t:sum(t in load[z] for z in core) for t in sorted(set().union(*(load[z] for z in core)))}
    publish('ce-last-meldende-gebiete','Lastbasis Erzeugungsmix · meldende Gebiete','Anzahl',count,meta,'Anzahl verfügbarer Gebiete des festen Last-/Erzeugungsgebiets, keine prozentuale Abdeckung des physischen Synchrongebiets.')
    for kind,key,field,label in [('price','ce-preis','price','Day-Ahead · lastgewichteter Preisindex'),
            ('balancing_price','ce-aep-ueberdeckung','balancing_price_A04','Ausgleichsenergie · Preisindex Überschuss'),
            ('balancing_price','ce-aep-unterdeckung','balancing_price_A05','Ausgleichsenergie · Preisindex Defizit')]:
        prices,pz,pa=merge_kind(kind,lambda d,f=field:euro(d['data'].get(f,{}),d.get('currencies',[])))
        eligible=[z for z in load_z if z in pz]
        weighted={z:{t:prices[z][t]*load[z][t] for t in prices[z].keys()&load[z].keys()} for z in eligible}
        numerator=combine(list(weighted.values()));denominator=combine([load[z] for z in eligible])
        values={t:numerator[t]/denominator[t] for t in numerator.keys()&denominator.keys() if denominator[t]>0}
        publish(key,label,'€/MWh',values,metadata(eligible,dict(weighting='Actual load',currencyConversion='ECB daily reference rate, previous available publication not older than seven days')),
            'Lastgewichteter Analyseindex der verfügbaren Gebiete, kein gemeinsamer Börsenpreis und kein europäischer reBAP. Nationale Preisregime unterscheiden sich. Preise werden nicht addiert. Fremdwährungen werden vor der Gewichtung in EUR umgerechnet.')
    # D > 0 means surplus in the ENTSO-E definition; expose NRV-like deficit-positive sign.
    def balance(doc):
        data=doc['data'];pos=data.get('imbalance_A01',{});neg=data.get('imbalance_A02',{});net=data.get('imbalance_A03',{})
        signed=data.get('imbalance_None',{})
        # A direction not present is not inferred as zero at missing timestamps.
        out={t:-v for t,v in signed.items()};out.update({t:-v for t,v in net.items()})
        out.update({t:-v for t,v in pos.items()});out.update({t:v for t,v in neg.items()})
        for t in pos.keys()&neg.keys():out[t]=neg[t]-pos[t]
        return out
    balances,bz,ba=merge_kind('imbalance',balance)
    german,german_z,german_audit=merge_kind('imbalance',balance,GERMAN_CONTROLS)
    if set(german_z)==set(GERMAN_CONTROLS):
        balances['DE_LU']=combine([german[z] for z in GERMAN_CONTROLS]);bz.append('DE_LU')
    validation=[]
    if 'DE_LU' in bz:
        reference=json.loads((LOCAL/'nrv-op.json').read_text(encoding='utf-8'))['data']
        for y,m in MONTHS:
            lo,hi=bounds(y,m);keys=[t for t in balances['DE_LU'].keys()&reference.keys() if iso(lo)<=t<iso(hi)]
            a=[balances['DE_LU'][t] for t in keys];b=[reference[t] for t in keys]
            if len(keys)<3:continue
            ma=math.fsum(a)/len(a);mb=math.fsum(b)/len(b)
            cross=math.fsum((x-ma)*(v-mb) for x,v in zip(a,b));den=math.sqrt(math.fsum((x-ma)**2 for x in a)*math.fsum((v-mb)**2 for v in b))
            validation.append(dict(month=f'{y}-{m:02}',n=len(keys),r=cross/den,meanAbsoluteDifferenceMW=math.fsum(abs(x-v) for x,v in zip(a,b))/len(keys)))
    eligible=[z for z in ZONES if z in bz]
    publish('ce-bilanzsaldo','Bilanzsaldo · gemeldete Gebiete','MW',combine([balances[z] for z in eligible]),metadata(eligible,dict(sign='Deficit positive; surplus negative',documentType='A86',businessType='A19',germanControlAreas=GERMAN_CONTROLS,luxembourgSeparateImbalanceIncluded=False)),
        'Summe national veröffentlichter Total Imbalance Volumes (Open-loop Area Control Error), kein vollständiger CE-NRV. MWh je Originalintervall werden in mittlere MW umgerechnet; positive Werte zeigen Unterdeckung. Deutschland wird aus den vier ÜNB-Gebieten einmal zusammengesetzt; ein gesonderter Luxemburger Saldo fehlt. Gebietsabdeckung und Definition unterscheiden sich vom betrieblichen deutschen NRV.')
    full_audit=dict(scope=ZONES,scopeExclusions=SCOPE_EXCLUSIONS,commonPowerFootprint=core,load=load_audit,generation=gen_audit,series=AUDIT,germanBalanceValidationAgainstOperationalNRV=validation,
        unsupported={'biogas':'ENTSO-E B01 fasst Biomasse einschließlich Biogas zusammen; deutscher Jahresanteil wird nicht auf Europa übertragen.',
            'batteries':'Keine harmonisierte vollständige Batteriezeitreihe. Pumpspeicher werden separat geführt und nicht als Batterien oder reine Umrichter behandelt.',
            'local_generation':'Die Regionalmodelle Mainz/Bonn sind lokale Größen und werden nicht auf Kontinentaleuropa hochskaliert.',
            'nrv':'Kein gemeinsamer CE-NRV oder gemeinsamer reBAP; Bilanzsaldo und Preisindizes sind separat bezeichnete Näherungen.'})
    dump(ROOT/'daten/berichte/continental-coverage-report.json',full_audit)
    dump(ROOT/'editor/web/lib/zusatz-kontinentaleuropa.json',CATALOG)
    current={c['blobPath'] for c in CATALOG}
    for entry in previous:
        path=entry.get('blobPath','')
        if path not in current and re.fullmatch(r'lokal/ce-[a-z0-9-]+\.json',path):
            target=LOCAL/Path(path).name
            if target.resolve().parent!=LOCAL.resolve():raise ValueError('Unsafe generated data path')
            target.unlink(missing_ok=True)
    dump(ROOT/'editor/web/lib/kontinentaleuropa-info.json',{f'lokal/{k}.json':dict(description=v['description']+' Meldende Gebiete: '+', '.join(z.replace('DE_LU','Deutschland/Luxemburg').replace('_','-') for z in v['aggregation']['contributors'])+'.'+(RESOLUTION_NOTE if v['unit']!='Anzahl' else ''),source=v['source'],sourceUrl=v['sourceUrl']) for k,v in DOCS.items()})
    write_report(full_audit)
def write_report(audit):
    text='''# Kontinentaleuropäische Marktdaten

Die Quellen stehen neben den unveränderten deutschen Daten in Analytics unter **Kontinentaleuropa · Meldedaten (Teilsumme)**. Das festgelegte Auswertungsgebiet schließt Türkei, Ukraine und Nordafrika vollständig aus. Verbleibende Meldelücken beziehen sich ausschließlich auf das so eingegrenzte Gebiet.

## Räumlicher Umfang

Die Gebietsmenge enthält die europäischen synchron verbundenen Gebiete einschließlich DK1, Moldau und der seit Februar 2025 synchronisierten baltischen Staaten. Türkei, Ukraine und Nordafrika (einschließlich Marokko, Algerien und Tunesien) gehören auf Nutzerwunsch nicht zum Auswertungsgebiet und werden auch künftig nicht abgerufen. Sie werden nicht als fehlende Meldungen gezählt. Moldau bleibt enthalten. Deutschland/Luxemburg wird einmal gezählt. Italien wird aus den Zonen ohne Sardinien zusammengesetzt. Nordische Synchrongebiete, DK2, Großbritannien und Irland werden ausgeschlossen. Temporäre Netzauftrennungen werden nicht dynamisch nachgebildet. Nationale Meldegrenzen können vom physischen Netz abweichen.

Quellen zur Abgrenzung: [ENTSO-E, CE-Gebiete und Ukraine/Moldau](https://www.entsoe.eu/news/2022/03/16/continental-europe-successful-synchronisation-with-ukraine-and-moldova-power-systems/), [Baltische Synchronisierung](https://www.entsoe.eu/news/2025/02/09/entso-e-confirms-successful-synchronization-of-the-continental-european-electricity-system-with-the-systems-of-the-baltic-countries/), [IEA, synchron angeschlossene Maghreb-Gebiete](https://iea.blob.core.windows.net/assets/44b98b46-8ae4-4fcf-bdcc-f66447e0ca13/Interconnection.pdf), [Terna, Gleichstromverbindung Sardinien/Korsika/Festland](https://www.terna.it/en/projects/projects-common-interest/sardinia-corsica-mainland-italy-electrical-interconnection).

## Zeiträume und Datenqualität

Abgerufen werden Juli/Oktober 2025 sowie Juli/Oktober/November 2026, jeweils volle lokale Monate Europe/Berlin mit korrekten UTC-Grenzen. Sie decken die Vergleichsmonate und die ursprünglichen Messungen ab. API-Token werden ausschließlich im Arbeitsspeicher verwendet; weder Schlüssel noch URLs mit Token werden gespeichert oder veröffentlicht.

Jede Reihe hat einen festen Gebietsumfang über alle fünf Monate. An jedem Zeitpunkt wird nur bei vollständiger Datenlage dieser Gebiete ein Summenwert erzeugt. Fehlende Länder und Zeitpunkte werden nicht als null gesetzt. Für Erzeugungsarten werden nur Gebiete mit mindestens 95 % Zeitabdeckung in jedem Monat verwendet. Nicht separat oder nur sporadisch gemeldete Erzeugungsarten fehlen in der gemeldeten Erzeugung; damit sind auch Anteile Näherungen. Die Gebietsmenge einer einzelnen Erzeugungsart kann von der Last-/Gesamterzeugungsmenge abweichen und steht in den Quelleninformationen.

Originale 30-/60-Minuten-Intervallmittel gelten konstant innerhalb des jeweiligen Intervalls; sie werden auf das Viertelstundenraster übertragen, nicht zwischen fehlenden Intervallen interpoliert. Daraus entstehen keine zusätzlichen unabhängigen Messungen. Für Gradientenanalysen ist diese gröbere Originalauflösung zu beachten. `nativeResolutionSeconds` und Zahlenwerte je Monat stehen im maschinenlesbaren Bericht.

Die Lastbasis für Erzeugungsanteile und Residuallast sowie der stabil gemeldete Erzeugungsmix verwenden gemeinsam diese Gebiete: '''+', '.join(audit['commonPowerFootprint'])+'.\n\nDie zusätzliche Lastreihe „alle meldenden Gebiete“ nutzt darüber hinaus alle durchgängig verfügbaren Lastgebiete, unabhängig von der Erzeugungsmeldung.\n\n'
    text+='| Quelle | Einheit | Werte | Meldende Gebiete |\n|---|---|---:|---|\n'
    for key,v in AUDIT.items():text+=f"| {v['label']} | {v['unit']} | {v['n']} | {', '.join(v['contributors'])} |\n"
    text+='''
## Rechenregeln und Grenzen

- Leistungen werden addiert; Residuallast = Last − PV − Wind an Land − Wind auf See.
- Anteile = Summe der zugehörigen Leistungen / Summe der Last, kein Mittel nationaler Anteile. Die Synchronmaschinen-Näherung enthält insbesondere Kernenergie und Wasserkraft; die Zuordnung nach Brennstoff ist keine Messung der tatsächlich synchron angeschlossenen Leistung oder Trägheit. Wind/PV bilden einen Umrichter-Proxy ohne vollständige Batterien und ohne Unterscheidung einzelner Generatorbauarten.
- Preise werden nicht addiert. Preisindizes sind lastgewichtete EUR/MWh-Mittel verfügbarer Gebiete; sie sind keine handelbaren einheitlichen Marktprodukte. Wechselkurse: offizielle EZB-Referenzkurse, jeweils letzter verfügbarer Tag, maximal sieben Tage alt.
- Der Bilanzsaldo ist die Summe verfügbarer ENTSO-E-Veröffentlichungen A86/A19 in mittleren MW, Unterdeckung positiv. Deutschland wird aus den vier deutschen ÜNB-Gebieten zusammengesetzt und einmal addiert; ein gesonderter Luxemburger Saldo fehlt. Der Vergleich mit dem bisherigen deutschen betrieblichen NRV bestätigt Einheiten und Vorzeichen; Kennzahlen je Monat stehen unter `germanBalanceValidationAgainstOperationalNRV` im Gebietsbericht. Er ist kein vollständiger europäischer NRV. [ENTSO-E: Definition Total Imbalance Volume und Preise](https://transparencyplatform.zendesk.com/hc/en-us/articles/12824886606996-Imbalance-Prices-Total-Imbalance-Volumes-17-1-G-17-1-H).
- Biogas ist international nicht getrennt von Biomasse verfügbar; die deutsche Biogas-Schätzung wird nicht übertragen. Für vollständige Batterien und lokale Erzeugungsmodelle existiert hier kein seriöser CE-Summenwert.
- Energiespeicher B25 werden separat als gemeldete Teilmenge angeboten. Der Typ ist keine verifizierte vollständige Batterie- oder Umrichterreihe und wird nicht ungeprüft zum Umrichteranteil addiert.
- Erzeugung/Last-Verhältnisse dürfen bei Nettoexporten größer als 100 % sein und werden nicht geklemmt.

## Reproduktion

`python kontinentaleuropa_abrufen.py --workers 8` lädt Erzeugung, Last und Day-Ahead-Preise. `python kontinentaleuropa_abrufen.py --balancing --workers 4` lädt veröffentlichte Bilanzsalden und Ausgleichsenergiepreise. Token aus `ENTSOE_API_TOKEN` oder derselben GCP-Secret-Quelle wie PowerMonitor.

`python tools/kontinentaleuropa_aufbereiten.py --download-fx` lädt die EZB-Kurse und erstellt lokale Reihen, Katalog und Bericht. Ohne Flag erfolgt die Aufbereitung vollständig aus dem Cache. GUI und Server benötigen danach weder Python noch API-Zugang.

Alle von der GUI verwendeten Summen liegen unter `editor/web/public/lokal/ce-*.json`. Quelleninformationen sind in `editor/web/lib/kontinentaleuropa-info.json` hinterlegt, Gebietsabdeckung und Abrufhinweise in `daten/berichte/continental-coverage-report.json`. Rohantworten liegen ausschließlich im ignorierten `.comparison-cache/continental/`.
'''
    (ROOT/'docs/KONTINENTALEUROPA.md').write_text(text,encoding='utf-8')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--download-fx',action='store_true');args=p.parse_args()
    if args.download_fx:
        with urllib.request.urlopen('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml',timeout=60) as response:(CACHE/'ecb-fx.xml').write_bytes(response.read())
        FX=fx_rates()
    EICS=json.loads((CACHE/'area-eic.json').read_text())
    build()
    # Preserve the separately requested September window after a monthly rebuild.
    if (ROOT/'daten/berichte/drift-europa-report.json').exists():
        from drift_europa import build as append_drift_window
        append_drift_window()
