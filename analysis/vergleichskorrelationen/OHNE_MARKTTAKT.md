# Korrelationen ohne wiederkehrenden Markttakt

## Vorgehen

Untersucht wurden ausschließlich Markt-/Netzdaten gegen Frequenzparameter, jeweils in Juli/Oktober 2025 und Juli 2026 sowie der eigenen Messreihe vom 1.–30. Oktober 2026. Insgesamt 14.000 Monatsberechnungen und 3.425 in allen vier Monaten auswertbare Quell-/Operatorpaare. Die Kandidaten sind vielfach verwandt; dies sind keine unabhängigen Versuche.

Die Markt-/Frequenzreihen werden auf ein festes UTC-Viertelstundenraster gelegt. Fehlende Werte werden nicht interpoliert. Änderungen sind vorwärts und beziehen sich auf dieselbe Viertelstunde. Bei stündlichen Preiswerten wird keine künstliche Viertelstundenänderung gebildet. Je Quelle wurden Wert, Betrag, vorwärts gerichtete Differenz, Betrag dieser Differenz und ein festes gleitendes Stundenmittel geprüft. Keine Suche nach unterschiedlichen Fensterlängen, Schwellen oder Zeitverzögerungen.

Es gibt zwei Kontrollstufen: (1) je Monat und gültigem Paar den Mittelwert pro Position innerhalb der Stunde (00/15/30/45) von beiden Größen abziehen; (2) zusätzlich das gesamte mittlere Tagesprofil pro deutscher lokaler Viertelstunde abziehen. Die Rangfolge verwendet die zweite, strengere Kontrolle und bewertet das kleinste |r| der vier Monate bei gleichem Vorzeichen. Alle PV-haltigen Paare einschließlich Residuallast und PV-Anteilen werden auf beiden Seiten auf 06:00 ≤ Ortszeit < 20:00 begrenzt.

Zusätzlich wurde eine Frequenzunruhe berechnet: RMS der verbleibenden Minutenmittel nach Abzug der individuell angepassten Geraden innerhalb jedes festen 15-Minuten-Blocks, bei mindestens 14 von 15 Minutenwerten. Auch diese Kennzahl wird anschließend um ihr mittleres Tagesprofil bereinigt. Lineare 15-Minuten-Rampen und der lokal lineare Anteil einer Stundenrampe sind darin entfernt. Die Minutenmittel enthalten keine Frequenzschwankungen unterhalb einer Minute. Das ist keine perfekte Rekonstruktion des fahrplanbedingten Netzanteils: Nichtlineare und von Tag zu Tag wechselnde Rampen lassen sich damit nicht vollständig ausschließen.

## Verbleibende Kandidaten

| Paar | Juli 2025 | Oktober 2025 | Juli 2026 | Oktober 2026 |
|---|---:|---:|---:|---:|
| Δ NRV-Saldo ↔ Δ Frequenzsteigung | 0.19170 | 0.21151 | 0.23625 | 0.24596 |
| Δ NRV-Saldo ↔ Δ mittlere Frequenz | -0.18548 | -0.19061 | -0.19294 | -0.24422 |
| Δ (PV / Last) ↔ Frequenzsteigung · 1 h | 0.27236 | 0.40486 | 0.13954 | 0.34159 |
| Δ PV ↔ Frequenzsteigung · 1 h | 0.23817 | 0.42299 | 0.10681 | 0.38992 |

Kein getestetes Paar erreicht nach der strengeren Kontrolle in allen vier Monaten |r| ≥ 0,3. Änderungen des NRV-Saldos sind die beständigsten verbleibenden Kandidaten; die betriebliche und qualitätsgesicherte NRV-Reihe bestätigen das Muster, sind aber keine unabhängigen Belege. Ein Zusammenhang zwischen NRV und Frequenz ist wegen der gemeinsamen Regelung physikalisch plausibel, jedoch aus dieser Analyse nicht kausal zuzuordnen.

PV und PV-/Last-Anteile liefern nach Tagesprofilabzug einzelne höhere Monatswerte, fallen aber im Juli 2026 deutlich zurück. Sie werden deshalb nicht als durchgehend stark eingeordnet. Für die neu berechnete Unruhe nach Entfernung der linearen Blockrampe ist sogar der beste über vier Monate konsistente Kandidat sehr schwach: kleinstes |r| = 0.056063.

Die hohe Rohkorrelation von Δ PV beziehungsweise Δ Biomasse mit geglätteten Frequenzsteigungen wird nicht mehr als eigenständiger starker Befund verwendet. Ihre hohen Werte können durch gemeinsame systematische Tages- und Fahrplanmuster getragen werden. Der Abzug eines Tagesprofils kann auch physikalisch echte täglich wiederkehrende Effekte entfernen; die konservative Auswahl beantwortet gezielt die Frage nach zusätzlichen Zusammenhängen jenseits dieser Muster.

## Grenzen

Dies ist ein exploratives Screening, keine Signifikanz- oder Kausalitätsprüfung. Zeitreihen und gleitende Fenster sind autokorreliert. Die Tabelle enthält punktuelle Pearson-r, keine unter Unabhängigkeit der Viertelstunden behaupteten p-Werte. Die Frequenzmessorte und Geräte unterscheiden sich; regionalen Modellen fehlen historische Anlagen möglicherweise. Datenlücken werden paarweise ausgeschlossen. Negative Werte können ebenso relevant sein wie positive.

## Stundenprodukte im Intraday

60-Minuten-Lieferprodukte existieren weiterhin, auch im deutschen kontinuierlichen Intraday-Handel neben 15- und 30-Minuten-Produkten. Das ist zu unterscheiden von 15-Minuten-MTU/Abrechnungsperioden und der Vorlaufzeit bis zum Handelsschluss. Quellen (geprüft 7. Dezember 2026):

- EPEX SPOT, Description of Market Indices, Juli 2026, Deutschland, Seite 26: https://www.epexspot.com/sites/default/files/download_center_files/EPEX%20SPOT%20Indices%202019-05_final.pdf
- Nord Pool, Intraday trading: https://www.nordpoolgroup.com/en/trading/Intraday-trading/

Reproduktion: `python analysis/vergleichskorrelationen/ohne_markttakt.py` und anschließend `python analysis/vergleichskorrelationen/ohne_markttakt_bericht.py`. Einzelwerte, Stichprobengrößen und beide Kontrollstufen sind in `ohne_markttakt_ergebnisse.csv` enthalten.
