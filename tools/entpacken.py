from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path, PurePosixPath
import subprocess, json, shutil, re
root=(PROJECT_ROOT / 'Messwerte Langzeitmessungen')
out=root/'Entpackt'
out.mkdir(exist_ok=True)
items=[]
for p in sorted(root.rglob('*.7z')):
    listing=subprocess.check_output(['tar','-tvf',str(p)],text=True,encoding='utf-8',errors='replace')
    names=subprocess.check_output(['tar','-tf',str(p)],text=True,encoding='utf-8',errors='strict').splitlines()
    for name in names:
        q=PurePosixPath(name.replace('\\','/'))
        if q.is_absolute() or '..' in q.parts or ':' in name: raise ValueError(name)
    files=[line for line in listing.splitlines() if line.startswith('-')]
    size=sum(int(line.split()[4]) for line in files)
    dest=out/p.relative_to(root).with_suffix('')
    items.append(dict(archive=str(p),destination=str(dest),files=len(files),bytes=size))
    print(p.name,len(files),round(size/1e9,3),'GB',flush=True)
(out/'archive_inventory.json').write_text(json.dumps(items,indent=2),encoding='utf-8')
print('TOTAL GB',sum(x['bytes'] for x in items)/1e9,flush=True)
if sum(x['bytes'] for x in items)>shutil.disk_usage(out).free-2_000_000_000: raise RuntimeError('Insufficient disk space')
for item in items:
    dest=(PROJECT_ROOT / item['destination']); dest.mkdir(parents=True,exist_ok=True)
    print('EXTRACT',item['archive'],flush=True)
    subprocess.run(['tar','-xkf',item['archive'],'-C',str(dest)],check=True)
    actual=[f for f in dest.rglob('*') if f.is_file()]
    if len(actual)!=item['files'] or sum(f.stat().st_size for f in actual)!=item['bytes']: raise RuntimeError('Inventory mismatch')
    item['verified']=True
    (out/'archive_inventory.json').write_text(json.dumps(items,indent=2),encoding='utf-8')
print('ALL VERIFIED',flush=True)
