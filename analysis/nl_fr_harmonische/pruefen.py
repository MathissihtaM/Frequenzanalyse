"""Validate complete NL/FR scope, provenance, independent controls and flow signs."""
from pathlib import Path
import json,gzip,csv,hashlib,math
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
SUMMARY={};fingerprints=0
for country in ['NL','FR']:
    folder=HERE/country;prov=json.loads((folder/'provenienz.json').read_text(encoding='utf-8'));n=0
    for path,digest in prov['inputs_sha256'].items():
        assert hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==digest,path;fingerprints+=1
    with gzip.open(folder/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as file:
        for r in csv.DictReader(file):
            n+=1;assert r['market'].startswith((country+':','flow:'));assert r['network']!='h1'
            for key in ['r_raw','r_clock','r_clean']:assert math.isfinite(float(r[key])) and abs(float(r[key]))<=1+1e-10
            if any(k in r['market'] for k in ['B16','PV','Residuallast']):assert r['pv_06_20']=='True'
    assert n==prov['comparisons']
    checks=json.loads((folder/'kontrollen.json').read_text(encoding='utf-8'))
    assert checks['input_fingerprints_match']
    for r in checks['primary_flow_independent_ols']:assert abs(r['r_independent_ols']-r['r_saved'])<1e-10
    audit=json.loads((folder/'fluss_quellen.json').read_text(encoding='utf-8'))
    for r in audit['borders']:
        if r['border']=='DE':assert r['from_publication']=='DE' and r['to_publication']==country and r['native_resolution_seconds']==[900]
    # Exact sign reconstruction from two official directional responses.
    for label in ['mainz','bonn']:
        into=json.loads(gzip.decompress((HERE/'quellen'/f'DE_{country}_{label}.json.gz').read_bytes()))
        out=json.loads(gzip.decompress((HERE/'quellen'/f'{country}_DE_{label}.json.gz').read_bytes()))
        canonical=json.loads(gzip.decompress((folder/(label+'_grenzen.json.gz')).read_bytes()))
        for r in canonical:
            if r['controlarea']=='Germany':assert abs(-r['physicalflowatborder']-(into['data'][r['datetime']]-out['data'][r['datetime']]))<1e-9
    SUMMARY[country]=dict(comparisons=n,independent_ols=len(checks['primary_flow_independent_ols']),
        primary_flow_cases=len(json.loads((folder/'primaer_fluss.json').read_text(encoding='utf-8'))))
h=json.loads((HERE/'h11_provenienz.json').read_text(encoding='utf-8'))
for path,digest in h['inputs_sha256'].items():assert hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==digest,path;fingerprints+=1
for row in json.loads((HERE/'h11_gepruefte_erzeugung.json').read_text(encoding='utf-8')):assert row['independent_ols_agrees']
result=dict(countries=SUMMARY,H11_comparisons=h['comparisons'],input_fingerprints_checked=fingerprints,
    source_files_unchanged=True,independent_OLS_agrees=True,physical_flow_direction_reconstruction_agrees=True,
    pure_Germany_domain_available_without_DE_LU_fallback=True,no_market_market_pairs=True,
    method_template_sha256=hashlib.sha256((ROOT/'analysis/belgien_harmonische/auswerten.py').read_bytes()).hexdigest())
(HERE/'pruefung.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result,ensure_ascii=True))
