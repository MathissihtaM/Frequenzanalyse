from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
import json, collections, math, hashlib, subprocess, io
from datetime import datetime
root=(PROJECT_ROOT / 'Messwerte Langzeitmessungen/Entpackt')
results=[]
for archive in sorted(root.parent.glob('*.7z')):
    p=root/archive.stem/(archive.stem+'.txt')
    proc=subprocess.Popen(['tar','-xOf',str(archive)],stdout=subprocess.PIPE)
    print('ANALYSE',p.name,flush=True)
    with io.TextIOWrapper(proc.stdout,encoding='utf-16-le',newline='') as f:
        header=f.readline().rstrip('\r\n').split('\t')
        selected=[(i,h) for i,h in enumerate(header) if h in ['Frequenz Min','Frequenz Avg','Frequenz Max','Frequenz 10s Avg','Vrms ph-n L1N Avg','THD W L1N Avg','K-Faktor W L1N Avg']]
        stats={h:dict(n=0,missing=0,invalid=0,min=math.inf,max=-math.inf,total=0.0) for i,h in selected}
        status_idx=[i for i,h in enumerate(header) if h.endswith(' Status')]
        flags=collections.Counter(); deltas=collections.Counter(); dates={}; previous=None; first=None; last=None; malformed=0; count=0; digest=hashlib.sha256(); examples=[]
        fi=header.index('Frequenz Avg') if 'Frequenz Avg' in header else None
        for line in f:
            row=line.rstrip('\r\n').split('\t'); count+=1
            if len(row)!=len(header): malformed+=1; continue
            date,time=row[:2]
            if date not in dates: dates[date]=datetime.strptime(date,'%d.%m.%Y').toordinal()*86400000
            h,m,s=time.split(':'); seconds,_,frac=s.partition('.')
            stamp=dates[date]+int(h)*3600000+int(m)*60000+int(seconds)*1000+int(frac.ljust(3,'0'))
            label=date+' '+time
            if first is None: first=label
            last=label
            if previous is not None:
                delta=stamp-previous; deltas[delta]+=1
                if delta<=0 and len(examples)<10: examples.append(label)
            previous=stamp
            if fi is not None: digest.update(('\t'.join([date,time,row[fi]])+'\n').encode())
            for i,h in selected:
                v=row[i].strip(); st=stats[h]
                if not v: st['missing']+=1; continue
                try: x=float(v.replace(',','.'))
                except ValueError: st['invalid']+=1; continue
                if not math.isfinite(x): st['invalid']+=1; continue
                st['n']+=1; st['total']+=x; st['min']=min(st['min'],x); st['max']=max(st['max'],x)
            for i in status_idx:
                if row[i].strip(): flags[header[i]+'='+row[i]]+=1
    if proc.wait()!=0: raise RuntimeError(str(archive))
    for st in stats.values():
        st['mean']=st.pop('total')/st['n'] if st['n'] else None
        if not st['n']: st['min']=st['max']=None
    result=dict(file=str(p),archive=str(archive),rows=count,columns=len(header),named_columns=sum(bool(h) for h in header),first=first,last=last,intervals_ms=dict(deltas),malformed_rows=malformed,status_flags=dict(flags),nonpositive_examples=examples,stats=stats,header=header,frequency_timestamp_sha256=digest.hexdigest())
    results.append(result)
    (PROJECT_ROOT / 'daten/arbeitsdaten/messdaten_inventar.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:v for k,v in result.items() if k not in ['header','status_flags']},ensure_ascii=False),flush=True)
