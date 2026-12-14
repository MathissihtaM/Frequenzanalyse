"""Merge the September drift's frequency window without touching European series.

No network access. Source: locally saved Energy-Charts seconds. Reusable from
frequenz_aufbereiten.py so a later frequency rebuild retains this analysis window.
"""
from __future__ import annotations
from projektpfade import ROOT as PROJECT_ROOT
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
import json
import math
import shutil
import numpy as np

ROOT = PROJECT_ROOT
LOCAL = ROOT / 'editor/web/public/lokal'


def iso(stamp):
    return datetime.fromtimestamp(stamp, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def import_frequency(*, sync=True, minutes=1):
    window = json.loads((ROOT/'daten/konfiguration/driftzeitraum.json').read_text(encoding='utf-8'))
    raw = json.loads((ROOT/window['frequencyInput']).read_text(encoding='utf-8'))
    lo, hi = (int(datetime.fromisoformat(window[k]).timestamp()) for k in ('start', 'endExclusive'))
    points = sorted((int(datetime.fromisoformat(t).timestamp()), float(v))
                    for t, v in raw['data'].items()
                    if window['start'] <= t < window['endExclusive']
                    and isinstance(v, (int, float)) and math.isfinite(v))
    if not points:
        raise ValueError('Keine Sekundenwerte im Driftfenster')
    display, quarters = defaultdict(list), defaultdict(list)
    for t, v in points:
        display[t//(minutes*60)*(minutes*60)].append((t, v))
        quarters[t//900*900].append((t, v))

    def mean_values(groups, minimum):
        return {iso(t): float(np.mean([v for _, v in rows]))
                for t, rows in groups.items() if len(rows) >= minimum}

    means = mean_values(display, math.ceil(minutes*60*.95))
    baseline = mean_values(quarters, 855)
    slopes, deviations = {}, {}
    for t, rows in quarters.items():
        if len(rows) < 855:
            continue
        x = np.array([(s-t)/60 for s, _ in rows])
        y = np.array([v for _, v in rows])
        dx = x-x.mean()
        slopes[iso(t)] = float(dx@(y-y.mean())/(dx@dx))
        deviations[iso(t)] = float(np.max(np.abs(y-50))*1000)
    source = dict(provider='Energy-Charts.info / Fraunhofer ISE', location='Freiburg',
                  inputResolutionSeconds=1, license='CC BY 4.0', start=iso(lo),
                  endExclusive=iso(hi), minimumSamplesPerQuarterHour=855)
    for name, additions in [('freq', dict(data=means, data15Minute=baseline, slope15PerMinute=slopes)),
                            ('abweichung', dict(data=deviations))]:
        path = LOCAL/f'{name}.json'
        doc = json.loads(path.read_text(encoding='utf-8'))
        for field, values in additions.items():
            existing = doc.setdefault(field, {})
            # Replace only this window; remove stale values in its data gaps.
            doc[field] = dict(sorted({**{t:v for t,v in existing.items()
                                        if not iso(lo) <= t < iso(hi)}, **values}.items()))
        doc.setdefault('comparisonSources', {})[window['id']] = source
        path.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':'), allow_nan=False), encoding='utf-8')
        if sync:
            shutil.copyfile(path, ROOT/'editor/web/out/lokal'/path.name)
    report = dict(window=window, inputPoints=len(points), expectedInputPoints=hi-lo,
                  missingInputPoints=hi-lo-len(points), displayResolutionSeconds=minutes*60,
                  displayBlocks=len(means), expectedDisplayBlocks=(hi-lo)//(minutes*60),
                  quarterHourBlocks=len(baseline), expectedQuarterHourBlocks=(hi-lo)//900,
                  omittedDisplayBlocks=[iso(t) for t in range(lo, hi, minutes*60) if iso(t) not in means],
                  omittedQuarterHourBlocks=[iso(t) for t in range(lo, hi, 900) if iso(t) not in baseline])
    (ROOT/'daten/berichte/driftzeitraum-import-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    return report


if __name__ == '__main__':
    print(json.dumps(import_frequency(), ensure_ascii=False, indent=2))
