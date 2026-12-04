from pathlib import Path
import json, collections
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

ROOT=Path(__file__).resolve().parent
rows=json.loads((ROOT/'ergebnisse.json').read_text(encoding='utf-8'))
names=['Δ PV','Δ Wind + PV','Δ Biomasse','Δ Erdgas','Δ Day-Ahead-Preis','Δ Residuallast']
periods=['mainz','bonn','vergleich-2025-07','vergleich-2025-10','vergleich-2026-07']
titles=['Mainz · Okt. 2026','Bonn · Nov. 2026','Juli 2025','Oktober 2025','Juli 2026']
main=[r for r in rows if r['kind']=='GUI-Vorlage']
matrix=np.array([[next(r['r'] for r in main if r['pair'].startswith(n+' und') and r['period']==p) for p in periods] for n in names])
clean=np.array([[next(r['rWithoutDailyProfile'] for r in main if r['pair'].startswith(n+' und') and r['period']==p) for p in periods] for n in names])
fig,axes=plt.subplots(1,2,figsize=(14,4.8),layout='constrained')
for ax,values,title in zip(axes,[matrix,clean],['Pearson r','Pearson r nach Abzug des Tagesprofils']):
    im=ax.imshow(values,cmap='BrBG',vmin=-1,vmax=1,aspect='auto')
    ax.set_xticks(range(len(titles)),titles,rotation=35,ha='right',fontsize=9)
    ax.set_yticks(range(len(names)),names,fontsize=10)
    ax.set_title(title,loc='left',fontsize=12,pad=12)
    ax.tick_params(length=0,pad=7)
    for spine in ax.spines.values():spine.set_visible(False)
    for i in range(len(names)):
        for j in range(len(periods)):ax.text(j,i,f'{values[i,j]:#.5g}',ha='center',va='center',fontsize=9,color='white' if abs(values[i,j])>.62 else '#202929')
fig.suptitle('Marktänderungen und Frequenzsteigung · Vergleich der Monate',x=.01,ha='left',fontsize=15)
fig.colorbar(im,ax=axes,shrink=.8,label='r',format='%.4f')
fig.savefig(ROOT/'korrelationsvergleich.png',dpi=180)
fig.savefig(ROOT/'korrelationsvergleich.svg')
lines=['# Vergleich der bisherigen Korrelationen','','Alle Werte sind Pearson-r. Zielgröße der sechs GUI-Vorlagen ist die OLS-Frequenzsteigung in festen Viertelstunden, anschließend rückwärts gleitendes Stundenmittel (einschließlich beider Fenstergrenzen). Die Marktgröße wird rückwärts differenziert. Für PV, Wind+PV und Residuallast werden **beide** Quellen abschließend auf 06:00 ≤ Ortszeit < 20:00 in Europe/Berlin eingeschränkt. Keine Variation der Fensterlängen, keine Optimierung anhand der neuen Monate.','','| Marktgröße | '+' | '.join(titles)+' |','|---|'+'---:|'*len(titles)]
for name,values in zip(names,matrix):lines.append('| '+name+' | '+' | '.join(f'{v:.5g}' for v in values)+' |')
lines+=['','## Tagesprofil-Kontrolle','','Für jedes Paar und jeden Monat wird aus den zeitgleich gültigen Werten das mittlere Profil pro lokaler Viertelstunde bestimmt und von beiden Quellen abgezogen. Dadurch werden gemeinsame tägliche Muster entfernt; dies ist eine ergänzende Robustheitsprüfung, kein Kausalitätsnachweis.','','| Marktgröße | '+' | '.join(titles)+' |','|---|'+'---:|'*len(titles)]
for name,values in zip(names,clean):lines.append('| '+name+' | '+' | '.join(f'{v:.5g}' for v in values)+' |')
groups=collections.defaultdict(list)
for row in rows:
    if row['kind']!='GUI-Vorlage':groups[row['reference']].append(row)
stable=[v for v in groups.values() if all(x['r'] is not None and abs(x['r'])>=.3 for x in v if x['period'].startswith('vergleich')) and len({x['r']>0 for x in v})==1]
strong=[v for v in stable if all(abs(x['r'])>=.5 for x in v if x['period'].startswith('vergleich'))]
robust=[v for v in stable if all(abs(x['rWithoutDailyProfile'] or 0)>=.3 for x in v if x['period'].startswith('vergleich'))]
lines+=['','## Umfang und Ergebnis','','- Sechs unterschiedliche GUI-Vorlagen in fünf Zeiträumen: 30 Auswertungen. Die neu berechneten Mainz-/Bonn-Werte reproduzieren die bisherigen Vorlagenwerte bis auf Rundung.','- Zusätzlich 42 früher ausgewählte starke Operator-/Quellvarianten aus dem ursprünglichen Ranking (|r| ≥ 0,3 in Mainz und Bonn, gleiches Vorzeichen), jeweils in den fünf Zeiträumen: 210 Auswertungen.',f'- Von diesen 42 Varianten erreichen {len(stable)} in allen drei neuen Monaten |r| ≥ 0,3 mit konsistentem Vorzeichen; {len(strong)} erreichen dort jeweils |r| ≥ 0,5.',f'- Nach Tagesprofilabzug erreicht keine dieser Varianten in allen drei neuen Monaten |r| ≥ 0,3 ({len(robust)} Fälle).','- Die 42 Varianten sind eng verwandt und keine 42 unabhängigen Befunde. Für ihre PV-haltigen Paare gilt jetzt durchgehend 6–20 Uhr, auch wenn das alte Ranking teilweise ganztägig war.','','## Grenzen und Reproduktion','','Keine p-Werte aus unabhängig angenommenen Viertelstunden: Rollfenster und Zeitreihen sind zeitlich abhängig. Juli 2026 enthält Frequenzlücken; nur zeitgleiche gültige Paare gehen ein. Ein Stundenmittel darf nur über tatsächlich vorhandene Punkte laufen, entsprechend der GUI. Die Quellen aus Freiburg unterscheiden sich vom eigenen Messgerät. Day-Ahead-Preise liegen im Juli 2025 stündlich, ab Oktober 2025 viertelstündlich vor; der Preisvergleich ist deshalb in seiner zeitlichen Auflösung eingeschränkt.','','Die Hauptvorlagen verwenden direkt den Operatorcode und die Quellkonfigurationen der GUI. Für die zusätzlichen alten Varianten wird deren damalige Transformation auf die zusammengesetzte Marktzeitreihe angewendet; der Vorwärtsgradient nutzt den nächsten nativen Zeitpunkt (bei stündlichen Preisen eine Stunde). Die CSV enthält Vorzeichen, n, Filter und r vor/nach Tagesprofilabzug für jeden einzelnen Lauf.','','Aus dem Verzeichnis `editor/web`: `node node_modules/tsx/dist/cli.mjs validate-comparison-correlations.ts`. Danach optional `python analysis/vergleichskorrelationen/bericht_erstellen.py` vom Projektverzeichnis aus. Die Rohreferenzen des früheren Rankings sind zur Reproduktion hier enthalten.']
(ROOT/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print(f'42 Varianten: {len(stable)} stabil >= 0.3; {len(strong)} stabil >= 0.5; {len(robust)} nach Tagesprofil >= 0.3')
