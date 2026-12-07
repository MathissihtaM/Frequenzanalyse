"""Check branch scope, correlation bounds, counts and current local inputs."""
from pathlib import Path
import json,gzip,csv,hashlib,math
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def read(path):return json.loads((HERE/path).read_text(encoding='utf-8'))
summary=read('zusammenfassung.json')
expected={'frequenz':169620,'laenderfrequenz':45244,'harmonische':63280}
checked={}
for branch,total in expected.items():
    n=0
    with gzip.open(HERE/branch/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig',newline='') as file:
        for r in csv.DictReader(file):
            n+=1
            if branch=='harmonische':
                assert r['country'] in ['DE_LU','NL','BE','FR']
                assert r['market'].split(':')[0]==r['country']
                assert r['network'] in ['spannung','thd','harmonic_l2','harmonic_sum'] or r['network'].startswith('h')
                assert r['network']!='h1'
                coefficients=['r_raw','r_clock_clean','r_within_day']
            else:
                assert 'steigung' not in r['frequency'].lower()
                coefficients=['r_raw','r_clean']
            for key in coefficients:
                value=float(r[key]);assert math.isfinite(value) and abs(value)<=1+1e-10
            assert int(r['n'])>=200
    assert n==total,(branch,n,total)
    checked[branch]=n
network=read('netz/ergebnisse.json')
for r in network:
    assert r['left']!=r['right']
    assert not (r['left'].startswith('Frequenz') and r['right'].startswith('Frequenz'))
    assert abs(r['r_clean'])<=1+1e-10
assert len(network)==1730
checked['netz']=len(network)
assert sum(checked.values())==summary['total']
fingerprints=0
for key,digest in read('frequenz/provenienz.json')['inputs_sha256'].items():
    assert hashlib.sha256((ROOT/'editor/web/public/lokal'/(key+'.json')).read_bytes()).hexdigest()==digest,key
    fingerprints+=1
for key,digest in read('laenderfrequenz/provenienz.json')['cache_sha256'].items():
    assert hashlib.sha256((ROOT/'.comparison-cache/continental'/key).read_bytes()).hexdigest()==digest,key
    fingerprints+=1
for key,digest in read('harmonische/provenienz.json')['input_hashes_sha256'].items():
    path=ROOT/'editor/web/public/lokal'/(key.removeprefix('local/')+'.json') if key.startswith('local/') else ROOT/'.comparison-cache/continental'/key
    assert hashlib.sha256(path.read_bytes()).hexdigest()==digest,key
    fingerprints+=1
assert read('netz/pruefung.json')['input_hashes_unchanged']
assert read('laenderfrequenz/kontrolle_nl.json')['independent_recalculation_agrees']
result=dict(rows_checked=checked,total=sum(checked.values()),input_fingerprints_checked=fingerprints,
    harmonic_market_countries=['DE','NL','BE','FR'],market_market_pairs_included=False,
    frequency_slope_features_included=False,source_fingerprints_unchanged=True,
    independent_controls=['NL against direct reconstructed minute means',
        '30 focused frequency/market recalculations',
        'selected harmonics paired reconstructions and day bootstrap',
        'network correlations via joint OLS clock/date controls'])
(HERE/'pruefung.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Scope, correlation bounds and',sum(checked.values()),'rows verified;',fingerprints,'input fingerprints match.')
