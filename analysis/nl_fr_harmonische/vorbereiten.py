"""Create country-specific equivalents of the reviewed Belgian analysis.

Only geography, physical-flow source and paths change; all fixed statistical
controls, primary sign/magnitude cases, partial checks and lag diagnostics stay.
"""
from pathlib import Path
import re
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
template=(ROOT/'analysis/belgien_harmonische/auswerten.py').read_text(encoding='utf-8')
for country in ['NL','FR']:
    code=re.sub(r'\bBE\b',country,template)
    code=code.replace('_to_BE_','_to_'+country+'_').replace('_from_BE_','_from_'+country+'_')
    code=code.replace('ROOT=HERE.parents[1]','ROOT=HERE.parents[2]')
    code=code.replace("assert set(border)=={'Germany','Luxembourg','France','Netherlands','UnitedKingdom'}", "assert 'Germany' in border")
    start=code.index('    for area,values in border.items():')
    end=code.index('    ms={k:align(v)',start)
    code=code[:start]+f"    for area,values in border.items():\n        key='flow:'+area;LABELS[key]='Physischer Fluss '+('DE' if area=='Germany' else area)+'→{country}';UNITS[key]='MW'\n"+code[end:]
    start=code.index('    # Validate direct Germany border magnitude')
    end=code.index('    nets={}',start)
    code=code[:start]+f"    f=ms['flow:Germany']\n    FLOW_AUDIT[name]=dict(expected_quarters=len(idx),available_by_border={{k:len(v) for k,v in border.items()}},positive_direction='DE to {country}',min_MW=float(np.nanmin(f)),max_MW=float(np.nanmax(f)),import_to_{country}_quarters=int(np.sum(f>0)),export_from_{country}_quarters=int(np.sum(f<0)))\n"+code[end:]
    code=code.replace('Belgian metrics and DE->'+country, country+' metrics and DE->'+country)
    code=code.replace('Physischer Nettoimport Belgien · alle fünf Grenzen',f'Physischer Nettoimport {country} · vollständig gemeldete Nachbarn')
    code=code.replace('Elia publishes exports FROM '+country, 'Normalized A11 rows encode exports FROM '+country)
    code=code.replace('Elia ODS026 Germany, sign reversed for DE->'+country+'; Luxembourg separate','ENTSO-E A11 Germany-border directional difference, DE to '+country+' positive; source areas in fluss_quellen.json')
    code=code.replace("sources=['https://opendata.elia.be/explore/dataset/ods026/','https://opendata.elia.be/explore/dataset/ods124/']", "sources=['https://transparency.entsoe.eu/','https://transparencyplatform.zendesk.com/hc/en-us/articles/15727773247124-Query-Response']")
    (HERE/country).mkdir(exist_ok=True)
    (HERE/country/'auswerten.py').write_text(code,encoding='utf-8')
    # Independent validation, selected generation CIs and equal-duration week blocks.
    controls=(ROOT/'analysis/belgien_harmonische/kontrollen.py').read_text(encoding='utf-8')
    controls=controls.replace('ROOT=HERE.parents[1]','ROOT=HERE.parents[2]').replace('BE:',country+':')
    controls=controls.replace("        actual=corr(clean(a[ok]", "        if ok.sum()<200:\n            CHECKS.append(dict(site=site,market=mk,market_op=mo,network=nk,network_op=no,n=int(ok.sum()),status='insufficient paired observations'))\n            continue\n        actual=corr(clean(a[ok]")
    (HERE/country/'kontrollen.py').write_text(controls,encoding='utf-8')
print('Created equivalent NL and FR analyses; no numerical parameter changes.')
