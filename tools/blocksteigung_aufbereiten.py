"""OLS slopes per complete clock quarter-hour, in channel units per minute."""
from projektpfade import ROOT as PROJECT_ROOT
from datetime import datetime, timezone, timedelta
from pathlib import Path
from itertools import islice
from operator import itemgetter
import json
import numpy as np

def build():
    dest = (PROJECT_ROOT / 'editor/web/public/lokal')
    expected = json.loads((dest/'freq.json').read_text())['data']
    fields = {'freq': 'Frequenz Avg', 'spannung': 'Vrms ph-n L1N Avg', 'thd': 'THD W L1N Avg'}
    fields.update({f'h{i}': f'Leistungsharmonische{i} L1N Avg' for i in range(51)})
    slopes = {name:{} for name in fields}
    for meta in json.loads((PROJECT_ROOT / 'daten/arbeitsdaten/messdaten_inventar.json').read_text(encoding='utf-8')):
        if fields['h0'] not in meta['header']: continue
        first = datetime.strptime(meta['first'],'%d.%m.%Y %H:%M:%S.%f')
        step = int(next(iter(meta['intervals_ms'])))
        first = first.replace(tzinfo=timezone(timedelta(hours=2 if first.month==10 else 1)))
        start = round(first.timestamp()*1000)-step
        n = 900000//step
        minutes = (np.arange(n)-(n-1)/2)*step/60000
        denominator = minutes @ minutes
        with (PROJECT_ROOT / meta['file']).open(encoding='utf-16-le') as src:
            header = next(src).split('\t')
            extract = itemgetter(*(header.index(h) for h in fields.values()))
            while lines := list(islice(src,(900000-start%900000)//step)):
                if start%900000==0 and len(lines)==n:
                    iso=datetime.fromtimestamp(start/1000,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                    assert iso in expected and iso not in slopes['freq']
                    cells=' '.join(' '.join(extract(line.split('\t'))) for line in lines).replace(',','.')
                    matrix=np.fromstring(cells,sep=' ').reshape(n,len(fields))
                    fit=np.einsum('i,ij->j',minutes,matrix-matrix[0])/denominator
                    assert np.isfinite(fit).all()
                    for name,v in zip(fields,fit): slopes[name][iso]=float(v)
                start+=len(lines)*step
        print(meta['first'],len(slopes['freq']),flush=True)
    for name,data in slopes.items():
        assert data.keys()==expected.keys()
        path=dest/f'{name}.json'
        doc=json.loads(path.read_text(encoding='utf-8'))
        doc['slope15PerMinute']=data
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
        tmp.replace(path)
if __name__=='__main__': build()
