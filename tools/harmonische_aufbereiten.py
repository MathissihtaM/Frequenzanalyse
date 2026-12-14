"""Build H0–H50 on the same UTC quarter-hours as the local market series."""
from projektpfade import ROOT as PROJECT_ROOT
import json
from datetime import datetime, timedelta, timezone
from itertools import islice
from pathlib import Path
import numpy as np

def build():
    dest = (PROJECT_ROOT / 'editor/web/public/lokal')
    expected = json.loads((dest / "freq.json").read_text(encoding="utf-8"))["data"]
    channels = [{} for _ in range(51)]
    for meta in json.loads((PROJECT_ROOT / 'daten/arbeitsdaten/messdaten_inventar.json').read_text(encoding="utf-8")):
        if "Leistungsharmonische0 L1N Avg" not in meta["header"]:
            continue
        first = datetime.strptime(meta["first"], "%d.%m.%Y %H:%M:%S.%f")
        offset = 2 if first.month == 10 else 1
        zone = timezone(timedelta(hours=offset))
        step = int(next(iter(meta["intervals_ms"])))
        origin = round(first.replace(tzinfo=zone).timestamp()*1000) - step
        count = 0
        with (PROJECT_ROOT / meta["file"]).open(encoding="utf-16-le") as file:
            header = next(file).rstrip("\r\n").split("\t")
            indices = [header.index(f"Leistungsharmonische{n} L1N Avg") for n in range(51)]
            stride = indices[1]-indices[0]
            assert indices == list(range(indices[0], indices[-1]+1, stride))
            while count < meta["rows"]:
                start = origin + count*step
                block_size = (900000-start%900000)//step
                lines = list(islice(file,block_size))
                if not lines:
                    raise ValueError("Unvollständiger Export")
                count += len(lines)
                if start%900000 or len(lines)*step != 900000:
                    continue
                iso = datetime.fromtimestamp(start/1000,timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                if iso not in expected or iso in channels[0]:
                    raise ValueError(iso)
                cells = [" ".join(line.split("\t")[indices[0]:indices[-1]+1:stride]) for line in lines]
                matrix = np.fromstring(" ".join(cells).replace(",","."),sep=" ").reshape(len(lines),51)
                if not np.isfinite(matrix).all():
                    raise ValueError(f"Ungültiger Messwert in {iso}")
                for series, value in zip(channels,matrix.mean(axis=0)):
                    series[iso] = round(float(value),9)
            assert not file.readline()
        print((PROJECT_ROOT / meta["file"]).name,count,flush=True)
    for n, data in enumerate(channels):
        assert data.keys()==expected.keys()
        (dest / f"h{n}.json").write_text(json.dumps(dict(title=f"Leistungsharmonische H{n}",unit="%",data=data),separators=(",",":")),encoding="utf-8")

if __name__=="__main__":
    build()
