"""Validate saved screening results and reproducibility against committed GUI inputs."""
from pathlib import Path
from datetime import datetime
import json,hashlib,subprocess
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
provenance=json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'))
windows=[(datetime.fromisoformat(a).timestamp(),datetime.fromisoformat(b).timestamp()) for _,a,b in provenance['periods']]
def selected(d):
    out={}
    for t,v in d['data'].items():
        stamp=datetime.fromisoformat(t).timestamp()
        if any(lo<=stamp<hi for lo,hi in windows):out[t]=v
    return out
scoped_hashes={}
previous=json.loads((HERE/'pruefung.json').read_text(encoding='utf-8')) if (HERE/'pruefung.json').exists() else None
outside_window_changes=[]
for key,expected in provenance['inputs_sha256'].items():
    relative=f'editor/web/public/lokal/{key}.json'
    content=(ROOT/relative).read_bytes()
    if hashlib.sha256(content).hexdigest()!=expected:outside_window_changes.append(key)
    working=selected(json.loads(content))
    committed=selected(json.loads(subprocess.check_output(['git','show','HEAD:'+relative],cwd=ROOT)))
    assert working==committed, f'Analyzed input values are not in Git: {key}'
    scoped_hashes[key]=hashlib.sha256(json.dumps(working,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    if previous:assert scoped_hashes[key]==previous['input_analyzed_period_sha256'][key], f'Analyzed input values changed: {key}'
rows=json.loads((HERE/'ergebnisse.json').read_text(encoding='utf-8'))
ranking=json.loads((HERE/'ranking.json').read_text(encoding='utf-8'))
assert len(rows)==len({(r['period'],r['key'],r['operator'],r['frequency']) for r in rows})
for row in rows:
    assert row['n']>=200
    assert all(-1<=row[k]<=1 for k in ['r_raw','r_clean','r_within_day','r_no_hour_pattern'])
    assert 'steigung' not in row['frequency'].lower()
    if any(s in row['key'] for s in ['solar','pv','residuallast','umrichter']):assert row['pv_06_20']
for row in ranking:
    months=[r for r in row['periods'] if not r['period'].startswith('Bonn')]
    assert len(months)==4
    values=np.array([r['r_clean'] for r in months])
    score=min(abs(values)) if np.all(values>0) or np.all(values<0) else 0
    assert np.isclose(score,row['score'])
independent=json.loads((HERE/'ce_ohne_de.json').read_text(encoding='utf-8'))['rows']
for row in independent:
    if row['balance']!='CE inklusive DE':continue
    # Stricter independent check requires complete hours; compare same target.
    reference=next(r for r in rows if r['period']==row['period'] and r['key']=='ce-bilanzsaldo'
        and r['operator']=='Differenz' and r['frequency']=='Niveau ohne Stundenrampe')
    assert row['n']==reference['n']
    assert abs(row['r_clean_no_hour_ramp']-reference['r_clean'])<1e-12
validation=dict(input_period_values_equal_committed_gui_data=True,
    input_analyzed_period_sha256=scoped_hashes,rows=len(rows),four_month_pairs=len(ranking),
    consistent_abs_r_at_least_0_3=sum(r['score']>=.3 for r in ranking),
    independent_ce_recalculation_agrees=True,
    full_file_changes_outside_analysis_windows=outside_window_changes,
    note='Full-file hashes can differ on other checkouts due to additional dates outside these analysis windows; analyzed values equal HEAD at validation time.')
(HERE/'pruefung.json').write_text(json.dumps(validation,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Validated',len(rows),'calculations;',len(ranking),'four-month pairs; committed period values match; independent CE calculation agrees.')
