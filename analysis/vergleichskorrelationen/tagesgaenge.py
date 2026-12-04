"""Daily profiles of levels, signed changes and magnitudes, paired 06–20 Berlin time."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,csv
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent
DATA=HERE.parents[1]/'editor/web/public/lokal'
PV=json.loads((DATA/'solar.json').read_text(encoding='utf-8'))['data']
F=json.loads((DATA/'freq.json').read_text(encoding='utf-8'))
F['data']=F.get('data15Minute',F['data'])
TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Juli 2025','2025-06-30T22:00:00Z','2025-07-31T22:00:00Z','Freiburg'),('Oktober 2025','2025-09-30T22:00:00Z','2025-10-31T23:00:00Z','Freiburg'),('Juli 2026','2026-06-30T22:00:00Z','2026-07-31T22:00:00Z','Freiburg'),('Oktober 2026 · 1.–30.','2026-09-30T22:00:00Z','2026-10-30T22:00:00Z','Mainz-Finthen')]
COLORS=('#bd7d24','#246579')
fmt=FuncFormatter(lambda v,p:format(v,'#.5g').rstrip('.').replace('.',','))
allrows=[];summary=[];profiles=[]
for label,start,end,site in PERIODS:
    native=sorted((t,v) for t,v in PV.items() if start<=t<end)
    following={t:(native[i+1] if i+1<len(native) else None) for i,(t,v) in enumerate(native)}
    valid=[]
    for t,pv in native:
        local=datetime.fromisoformat(t).astimezone(TZ);hour=local.hour+local.minute/60
        nxt=following[t];f=F['data'].get(t);slope=F['slope15PerMinute'].get(t)
        if not(6<=hour<20) or nxt is None or f is None or slope is None:continue
        assert datetime.fromisoformat(t).minute%15==0
        if (datetime.fromisoformat(nxt[0])-datetime.fromisoformat(t)).total_seconds()!=900:continue
        valid.append((hour,pv,f,nxt[1]-pv,slope*1000))
    a=np.array(valid);profile=[]
    for hour in np.arange(6,20,.25):
        rows=a[a[:,0]==hour]
        p={'period':label,'hour':float(hour),'n':len(rows),'pv_MW':float(rows[:,1].mean()),'frequency_Hz':float(rows[:,2].mean()),'pv_delta_MW_per_15min':float(rows[:,3].mean()),'frequency_slope_mHz_per_min':float(rows[:,4].mean()),'frequency_delta_mHz_per_15min':float(rows[:,4].mean()*15),'mean_abs_pv_delta_MW_per_15min':float(np.abs(rows[:,3]).mean()),'mean_abs_frequency_slope_mHz_per_min':float(np.abs(rows[:,4]).mean())}
        profile.append(p);allrows.append(p)
    profiles.append((label,site,profile))
    residual=a[:,3:5].copy()
    for hour in np.unique(a[:,0]):
        mask=a[:,0]==hour;residual[mask]-=residual[mask].mean(axis=0)
    summary.append({'period':label,'n':len(a),'r_levels':float(np.corrcoef(a[:,1],a[:,2])[0,1]),'r_changes_without_hourly_smoothing':float(np.corrcoef(a[:,3],a[:,4])[0,1]),'r_magnitudes':float(np.corrcoef(np.abs(a[:,3]),np.abs(a[:,4]))[0,1]),'r_changes_without_daily_profile':float(np.corrcoef(residual[:,0],residual[:,1])[0,1]),'r_mean_daily_profiles':float(np.corrcoef([p['pv_delta_MW_per_15min'] for p in profile],[p['frequency_delta_mHz_per_15min'] for p in profile])[0,1])})

def figure(kind,left,right,title,leftlabel,rightlabel):
    fig,axes=plt.subplots(2,2,figsize=(12,7.8),layout='constrained',sharex=True)
    all_y=np.array([p[left] for _,_,profile in profiles for p in profile]);all_z=np.array([p[right] for _,_,profile in profiles for p in profile])
    for ax,(label,site,profile) in zip(axes.flat,profiles):
        twin=ax.twinx();x=np.array([p['hour'] for p in profile]);y=np.array([p[left] for p in profile]);z=np.array([p[right] for p in profile])
        ax.plot(x,y,color=COLORS[0],lw=1.8,label=leftlabel);twin.plot(x,z,color=COLORS[1],lw=1.8,label=rightlabel)
        ax.set_title(label+'  ·  Frequenz: '+site,loc='left',fontsize=11,pad=12)
        ax.set_xlim(6,20);ax.set_xticks(np.arange(6,21,2),[f'{h:02}:00' for h in range(6,21,2)])
        ax.tick_params(axis='y',colors=COLORS[0],labelsize=8);twin.tick_params(axis='y',colors=COLORS[1],labelsize=8)
        ax.tick_params(axis='x',labelbottom=True)
        ax.yaxis.set_major_formatter(fmt);twin.yaxis.set_major_formatter(fmt)
        ax.set_ylabel(leftlabel,color=COLORS[0],fontsize=9);twin.set_ylabel(rightlabel,color=COLORS[1],fontsize=9)
        ax.grid(axis='y',color='#dfe3e1',lw=.6);ax.set_axisbelow(True)
        ax.spines[['top','right']].set_visible(False);twin.spines[['top','left']].set_visible(False)
        ax.spines['left'].set_color('#c3cbc6');twin.spines['right'].set_color('#c3cbc6')
        if kind=='aenderungen':
            ay=max(abs(all_y.min()),abs(all_y.max()))*1.12;az=max(abs(all_z.min()),abs(all_z.max()))*1.12
            ax.set_ylim(-ay,ay);twin.set_ylim(-az,az);ax.axhline(0,color='#87968f',lw=.7)
        elif kind=='betraege':ax.set_ylim(0,all_y.max()*1.1);twin.set_ylim(0,all_z.max()*1.1)
        else:
            ax.set_ylim(0,all_y.max()*1.1);pad=(all_z.max()-all_z.min())*.1;twin.set_ylim(all_z.min()-pad,all_z.max()+pad)
    for ax in axes.flat:ax.set_xlabel('Uhrzeit · Europe/Berlin')
    fig.suptitle(title,x=.01,ha='left',fontsize=15)
    fig.savefig(HERE/f'tagesgang_{kind}.png',dpi=180)
    fig.savefig(HERE/f'tagesgang_{kind}.svg')
    plt.close(fig)

figure('aenderungen','pv_delta_MW_per_15min','frequency_slope_mHz_per_min','Mittlerer Tagesgang der Änderungen · 15-Minuten-Raster','PV-Änderung (MW / 15 min)','Frequenzsteigung (mHz / min)')
figure('betraege','mean_abs_pv_delta_MW_per_15min','mean_abs_frequency_slope_mHz_per_min','Mittlerer Tagesgang der Änderungsbeträge · 15-Minuten-Raster','Mittlerer Betrag Δ PV (MW / 15 min)','Mittlerer Betrag Frequenzsteigung (mHz / min)')
figure('niveaus','pv_MW','frequency_Hz','Mittlerer Tagesgang von PV-Leistung und Netzfrequenz','PV-Leistung (MW)','Netzfrequenz (Hz)')

def separate_figure(filename,field,title,unit,color):
    fig,axes=plt.subplots(2,2,figsize=(11,7.3),layout='constrained',sharex=True,sharey=True)
    magnitude=max(abs(p[field]) for _,_,profile in profiles for p in profile)*1.12
    for ax,(label,site,profile) in zip(axes.flat,profiles):
        ax.plot([p['hour'] for p in profile],[p[field] for p in profile],color=color,lw=1.8)
        ax.axhline(0,color='#87968f',lw=.8)
        ax.set_title(label+(f' · {site}' if 'frequenz' in filename else ''),loc='left',fontsize=11,pad=10)
        ax.set_xlim(6,20);ax.set_ylim(-magnitude,magnitude)
        ax.set_xticks(np.arange(6,21,2),[f'{h:02}:00' for h in range(6,21,2)])
        ax.set_xlabel('Blockbeginn · Europe/Berlin');ax.set_ylabel(unit)
        ax.tick_params(labelbottom=True,labelleft=True,labelsize=9)
        ax.yaxis.set_major_formatter(fmt);ax.grid(axis='y',color='#dfe3e1',lw=.6)
        ax.spines[['top','right']].set_visible(False)
        ax.spines[['left','bottom']].set_color('#c3cbc6')
    fig.suptitle(title,x=.01,ha='left',fontsize=15)
    fig.savefig(HERE/(filename+'.png'),dpi=180);fig.savefig(HERE/(filename+'.svg'))
    plt.close(fig)

separate_figure('tagesgang_pv_gleiche_bloecke','pv_delta_MW_per_15min','PV-Änderung · mittlerer Tagesgang der festen Viertelstunden','PV-Änderung (MW / 15 min)',COLORS[0])
separate_figure('tagesgang_frequenz_gleiche_bloecke','frequency_delta_mHz_per_15min','Frequenzänderung · mittlerer Tagesgang je Viertelstunde','Frequenzänderung (mHz / 15 min)',COLORS[1])
with (HERE/'tagesgaenge.csv').open('w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=allrows[0]);writer.writeheader();writer.writerows(allrows)
(HERE/'tagesgaenge_korrelationen.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(HERE/'TAGESGAENGE.md').write_text('''# Tagesgänge der vier Vergleichsmonate

Je Zeitreihe werden ausschließlich zeitgleiche gültige Paare zwischen 06:00 und 20:00 deutscher Ortszeit berücksichtigt. Jeder Punkt ist das arithmetische Mittel der Werte dieser Viertelstunde über die verfügbaren Tage. Es erfolgt keine zusätzliche Glättung. Die jeweils letzte dargestellte Uhrzeit ist 19:45.

- Änderungen: Beide Größen werden dem gleichen Block [t, t+15 min) zugeordnet. PV: P(t+15 min) minus P(t), nur bei unmittelbar benachbarten Zeitstempeln. Frequenz: OLS-Steigung durch die hoch aufgelösten Frequenzpunkte desselben Blocks. Für die separate Frequenzfigur wird die Steigung mit 15 min multipliziert und als Änderung in mHz/15 min gezeigt. Kein gleitendes Stundenmittel. Die Zeitachse bezeichnet den Blockbeginn; 19:45 meint 19:45–20:00.
- Die PV-Werte sind Viertelstundenaggregate; die Differenz zwischen benachbarten Aggregaten ist eine Rampennäherung. Sie ersetzt keine hoch aufgelöste Messung innerhalb des PV-Blocks. Die alte rückwärts verschobene Zuordnung ist hier korrigiert, die vorhandenen GUI-Vorlagen behalten ihre eingestellten Operatoren.
- Beträge: Erst Betrag jeder einzelnen Änderung, danach mittlerer Tagesgang. Das ist nicht der Betrag der gemittelten Kurve.
- Niveaus: Mittlere PV-Leistung in MW und mittlere Frequenz in Hz, ohne Differenzoperator. Die zugehörigen Pearson-r-Werte stehen in tagesgaenge_korrelationen.json; sie beziehen sich auf sämtliche Einzelpaare, nicht auf die 56 Tagesprofilpunkte.

Oktober 2026 umfasst die vorhandene Mainz-Messreihe vom 1.–30. Oktober. Die drei anderen Frequenzmonate stammen von Energy-Charts / Fraunhofer ISE Freiburg. Im Juli 2026 fehlen Frequenzblöcke; dieselben Zeitpunkte werden auch für PV ausgelassen. n je Uhrzeit steht in tagesgaenge.csv. Die beiden separaten Figuren besitzen je eine einheitliche Y-Skala über alle Monate. Die ältere kombinierte Figur nutzt zwei Y-Achsen mit unterschiedlichen Einheiten. Die ausgewiesenen Monatskorrelationen basieren auf den einzelnen synchronisierten Viertelstundenpaaren; Korrelationen der nur 56 Tagesprofilpunkte sind separat als r_mean_daily_profiles gespeichert.
''',encoding='utf-8')
for r in summary:print(json.dumps(r,ensure_ascii=True))
with (HERE/'TAGESGAENGE.md').open('a',encoding='utf-8') as f:
    f.write('\n## Korrelation mit gleicher Blockzuordnung\n\n| Monat | Pearson r | n |\n|---|---:|---:|\n')
    for r in summary:f.write(f"| {r['period']} | {r['r_changes_without_hourly_smoothing']:#.5g} | {r['n']} |\n")
