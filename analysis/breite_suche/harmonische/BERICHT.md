# Harmonische und Marktdaten: DE, NL, BE, FR

104 Marktquellen × feste Operatoren gegen 12 vorselektierte Netzgrößen. 63.280 Kampagnenberechnungen und 20.580 in Mainz und Bonn auswertbare Paare.

## Methode und Bedeutung

Die Hn-Reihen sind signierte **Leistungsharmonische in Prozent**, keine Spannungsharmonischen. H1 besteht nur aus ±100 und wird ausgeschlossen. Konstante bzw. weniger als zehn unterschiedliche Werte werden ausgeschlossen. Kanäle mit weniger als 5 % nichtnull Werten in einer Kampagne werden als fragil markiert und nicht als robuste Kandidaten gerankt. THD heißt im Export „THD W L1N“; die Einheit „Exportwert“ wird nicht eigenmächtig in einen standardisierten Spannungs-THD-Prozentwert umgedeutet. L2-Norm und signierte Summe H3/H5/H7/H11/H13/H17/H19 sind ausdrücklich eigene Proxys, keine rekonstruierte normgerechte THD.

Marktquellen: nationale ENTSO-E Last, gemeldete Erzeugungsarten, Day-Ahead- und Ausgleichsenergiepreise, Bilanzsalden sowie feste Summen/Anteile. Nur DE/NL/BE/FR; keine CE-Summe. Deutschland zusätzlich betrieblicher/qualitätsgesicherter NRV. Alle Fremdwährungen geprüft: verwendete Preisreihen sind EUR. Fehlende Meldungen sind keine Nullen. Abgeleitete Größen summieren ausschließlich im Land gemeldete Erzeugungsarten; der Synchronanteil ist eine Näherung.

Operatoren: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, ein einziges fixes gleitendes Stundenmittel (vier vollständige Viertelstunden); bei Marktdaten zusätzlich Minimum und Maximum desselben festen Stundenfensters. Keine Steigungsoperatoren, keine Lag-, Fenster- oder Schwellenoptimierung. Jedes PV-haltige Paar inklusive Residuallast wird beidseitig auf 06:00 ≤ Ortszeit < 20:00 begrenzt. Minimale Hauptstichprobe 200, Halbkampagnenkontrollen mindestens 60 Werte.

Mainz Oktober und Bonn November bleiben getrennt. Roh-r, r nach Abzug mittlerer Tagesprofile und r nach zusätzlichem Abzug individueller Tagesmittel werden ausgewiesen. Die Zwei-Wege-Bereinigung berücksichtigt Lücken durch alternierende Projektion. Ranking: kleinstes |r| beider Kampagnen nach dieser strengsten Kontrolle bei gleichem Vorzeichen. Die Auswahl verlangt außerdem dasselbe Vorzeichen in beiden Hälften BEIDER Kampagnen. Das ist eine explorative Replikationskontrolle, keine unabhängige Bestätigung der nachträglich ausgewählten Paare.

## Führende vielfältige Kandidaten

| Markt | Operator | Netzgröße | Operator | Mainz roh | Mainz bereinigt | Bonn roh | Bonn bereinigt | schwächste Hälfte |
|---|---|---|---|---:|---:|---:|---:|---:|
| DE · Last | Maximum 1h | THD W L1N | Mittel 1h | 0,35942 | 0,26901 | 0,54787 | 0,4609 | 0,0030407 |
| DE · Last | Minimum 1h | Leistungsharmonische H7 | Betrag | -0,12968 | 0,22949 | 0,80213 | 0,40652 | 0,082678 |
| NL · Gas | Wert | L2-Norm signierter Leistungsharmonischer H3–H19 | Mittel 1h | -0,27038 | -0,22932 | 0,23927 | -0,27066 | 0,15535 |
| DE · Last | Minimum 1h | Summe signierter Leistungsharmonischer H3–H19 | Betrag | 0,3602 | 0,19179 | 0,71372 | 0,45837 | 0,077769 |
| NL · Gas+Kohle+Biomasse | Wert | L2-Norm signierter Leistungsharmonischer H3–H19 | Mittel 1h | -0,18498 | -0,17389 | 0,24855 | -0,22222 | 0,078041 |
| NL · Last | Minimum 1h | Leistungsharmonische H7 | Betrag | -0,21371 | 0,1685 | 0,28319 | 0,18339 | 0,040398 |
| BE · PV/Last | Mittel 1h | Leistungsharmonische H7 | Betrag | -0,072 | -0,16515 | 0,11455 | -0,23426 | 0,021554 |
| NL · Synchron-Näherung/Last | Wert | L2-Norm signierter Leistungsharmonischer H3–H19 | Mittel 1h | -0,19093 | -0,16478 | 0,094277 | -0,27843 | 0,072277 |
| NL · Gas+Kohle+Biomasse/Last | Wert | L2-Norm signierter Leistungsharmonischer H3–H19 | Mittel 1h | -0,18871 | -0,16279 | 0,11116 | -0,26596 | 0,07008 |
| BE · Biomasse | Wert | Leistungsharmonische H7 | Betrag | 0,14843 | 0,16268 | 0,22637 | 0,17983 | 0,064878 |
| DE · Abfall | Minimum 1h | Leistungsharmonische H5 | Betrag | -0,054561 | -0,16045 | -0,36396 | -0,20817 | 0,087816 |
| FR · Biomasse | Mittel 1h | L2-Norm signierter Leistungsharmonischer H3–H19 | Mittel 1h | 0,039857 | -0,15745 | -0,23413 | -0,17118 | 0,044782 |
| DE · PV/Last | Wert | THD W L1N | Wert | 0,088044 | 0,15469 | -0,44393 | 0,16999 | 0,01172 |
| DE · Synchron-Näherung/Last | Wert | Leistungsharmonische H5 | Betrag | -0,2325 | -0,15338 | -0,52152 | -0,33332 | 0,01978 |
| BE · Synchron-Näherung/Last | Maximum 1h | Leistungsharmonische H7 | Mittel 1h | 0,40281 | 0,15325 | 0,55297 | 0,22982 | 0,12654 |
| FR · Onshore-Wind | Maximum 1h | Leistungsharmonische H5 | Mittel 1h | -0,10381 | 0,15058 | 0,66307 | 0,26829 | 0,096484 |

## Grenzen

Viele Operator-/Quellpaare sind fast identisch, und die Zeitreihen sind autokorreliert. Es werden keine iid-p-Werte behauptet. Nur zwei örtlich und zeitlich unterschiedliche Messkampagnen stehen für Harmonische zur Verfügung. Lokale Lasten und Geräte, Leistungsflussrichtung, Messbereich/Quantisierung und Spannungsniveau können Harmonische wesentlich prägen. Signierte Leistungsharmonische bzw. deren Differenzen sind nicht gleichbedeutend mit harmonischer Spannungsamplitude oder Netzdämpfung. Gleiche Vorzeichen über Länder sind kein Nachweis einer Fernwirkung dieses Marktgebietes; Marktreihen sind grenzüberschreitend gekoppelt.

Oktober wurde mit festem UTC+02 importiert; der Zeitbezug nach der Umstellung ist ungeklärt. Deshalb ist in allen Mainzer Ergebniszeilen zusätzlich die Kontrolle bis einschließlich 24. Oktober enthalten. BE-Erzeugung ist ursprünglich stündlich, auf Viertelstunden konstant wiederholt; diese erzeugen keine zusätzliche Information.

Reproduktion ab Projektwurzel: `.venv\Scripts\python.exe analysis\breite_suche\harmonische\suche.py`. Die ursprünglichen Offline-Caches liegen lokal unter `.comparison-cache/continental`; `marktdaten.json.gz` enthält die hier normiert verwendeten Marktwerte ohne API-Abfrageparameter/Schlüssel. Ohne Cache wird dieser mitgelieferte Snapshot automatisch verwendet; `--normalized-input` erzwingt ihn auch bei vorhandenem Cache. `alle_ergebnisse.csv.gz` enthält sämtliche Vergleiche, `ranking.json` das vollständige Ranking und `kanalqualitaet.json` die Kanaleignung.
