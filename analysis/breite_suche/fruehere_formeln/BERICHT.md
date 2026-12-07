# Prüfung früherer stark geglätteter Formeln

Drei vorab festgehaltene frühere Rezepte wurden separat für Mainz und Bonn geprüft. Es wurde kein neuer Parameter- oder Fensterlauf durchgeführt. Die Primärprüfung verwendet die archivierten ausgewählten Zeitreihen von 3. Dezember und weist eine unabhängige Rekonstruktion aus aktuellen lokalen Quelldateien gesondert aus.

Die dargestellten rückblickenden Zeitaufteilungen sind Sensitivitätsprüfungen. Nach der früheren breit angelegten Auswahl sind sie keine saubere unabhängige Validierung. Die Hauptzeile des direkten PV-Rezepts H3/PV verwendet ausschließlich 06–20 Uhr lokal auf BEIDEN Quellen; ein 24h-Blick bleibt eine separate Zusatzdiagnostik.

| Rezept / Kampagne | Original r | nur Tagesprofil entfernt | nur Tagesniveau entfernt | beide Kontrollen | n / lokale Tage |
|---|---:|---:|---:|---:|---|
| bonn_h7_last / mainz | +0,20839 | -0,22295 | +0,2391 | -0,2336 | 2879 / 30 |
| bonn_h7_last / bonn | +0,91617 | +0,67658 | +0,9234 | +0,58734 | 671 / 7 |
| bonn_h5_residuallast / mainz | +0,035957 | +0,035521 | +0,19589 | +0,19226 | 2880 / 30 |
| bonn_h5_residuallast / bonn | -0,81138 | -0,81075 | -0,45433 | -0,38248 | 672 / 7 |
| mainz_h3_pv / mainz | +0,71371 | +0,50943 | +0,74891 | +0,39865 | 1680 / 30 |
| mainz_h3_pv / bonn | — | — | — | — | 392 / 7 |

## Tageszeitkontrolle 06–20 Uhr

Das feste lokale Zeitfenster 06:00≤t<20:00 wurde auf beide zeitgleichen Diagrammausgaben angewandt. Die ursprünglichen gleitenden Fenster wurden beibehalten, einschließlich ihres nächtlichen Rückblicks. Auch Residuallast enthält PV, daher ist diese Zusatzprüfung für alle drei Rezepte vorhanden.

| Rezept / Kampagne | Original r tagsüber | beide Kontrollen tagsüber | n / lokale Tage |
|---|---:|---:|---|
| bonn_h7_last / mainz | +0,14892 | -0,014204 | 1680 / 30 |
| bonn_h7_last / bonn | +0,82432 | +0,59697 | 392 / 7 |
| bonn_h5_residuallast / mainz | +0,025386 | +0,1639 | 1680 / 30 |
| bonn_h5_residuallast / bonn | -0,8083 | -0,13762 | 392 / 7 |
| mainz_h3_pv / mainz | +0,71371 | +0,39865 | 1680 / 30 |
| mainz_h3_pv / bonn | — | — | 392 / 7 |

## Zeitaufteilungen

Abstand zur Trainingsgrenze beziehungsweise Halbgrenze sind pauschal mindestens 24h. Damit sind die 12/24h-Rückblickfenster vom vorangegangenen Teil getrennt. Bonn verbleiben nach der ersten 2/3-Auswahl und 24h-Abstand nur 128 Viertelstundenwerte. Tagesprofile und Tagesniveaus werden in jedem Teilstück neu angepasst.

| Rezept / Zielkampagne | erste Hälfte raw / bereinigt | zweite Hälfte nach24h raw / bereinigt | erste2/3 raw / bereinigt | letztes1/3 nach24h raw / bereinigt |
|---|---|---|---|---|
| bonn_h7_last / bonn | +0,94688 / +0,71609 (n=335) | +0,85512 / -0,15302 (n=240) | +0,94196 / +0,64538 (n=447) | +0,85393 / -0,039299 (n=128) |
| bonn_h5_residuallast / bonn | -0,70763 / -0,63771 (n=336) | -0,90806 / -0,76375 (n=240) | -0,95302 / -0,75919 (n=448) | -0,98355 / -0,24038 (n=128) |
| mainz_h3_pv / mainz | +0,70705 / +0,24183 (n=840) | +0,59339 / +0,1503 (n=784) | +0,69858 / +0,29033 (n=1120) | +0,70344 / +0,36304 (n=504) |

## Kurzer Bonner PV-Tageszeit-Test

Beim H5/Residuallast-Rezept erreicht das rückblickende letzte Drittel nach 24h-Abstand und Beschränkung auf 06–20 Uhr einen bereinigten Wert von r=−0,99370. Dahinter stehen nur 72 Viertelstundenwerte aus zwei angeschnittenen Tagen. Der gemeinsame Tagesprofil-/Tagesniveau-Ansatz hat Rang 57 und lediglich 15 lineare Residualfreiheitsgrade. Nur 16 Viertelstundenpositionen von 16:00 bis 19:45 sind an beiden Tagen vertreten. Die 40 nur am zweiten Tag beobachteten Uhrzeitpositionen haben nach Slotbereinigung praktisch keine Residuen. Der Wert vergleicht somit hauptsächlich 16 stark geglättete Tagesdifferenz-Kontraste. Er ist keine unabhängige Bestätigung aus 72 unabhängigen Beobachtungen und wurde nach der ursprünglichen breiten Auswahl betrachtet. Ohne Tageszeitfilter fällt im selben kurzen Bonner Test der bereinigte Wert auf −0,24038.

## Glättung und Informationsgehalt

Das ursprüngliche gleitende12h-Mittel enthält49 Viertelstundenwerte, das24h-Mittel97, jeweils einschließlich beider Grenzen. Für vollständig besetzte Fenster gilt exakt ΔMittel12h(z)t=(zt−zt−49)/49. Der H7/Last-Treffer vergleicht somit im Wesentlichen12h15m-Endpunktänderungen beider Quellen. Das ist eine langsamere Änderungsgröße und liefert keine671 unabhängigen Messungen. Die Identität wird numerisch geprüft.

Die Bonner Prüfung des letzten Drittels nach24h-Abstand reicht vom 14. November 16:00 bis 15. November 23:45 lokal, also 128 Viertelstunden, 32 Stunden Rasterabdeckung und nur zwei angeschnittene Kalendertage. Nach Schätzung von Tagesprofil und Tagesniveau verbleiben 31 lineare Residualfreiheitsgrade; diese sind wegen zeitlicher Abhängigkeit keine 31 unabhängigen Messungen. Der Mainzer PV-Test umfasst 22.–30. Oktober, 06–20 Uhr lokal, 504 gepaarte Viertelstunden über neun Tage.

Mainz hat 30 lokale Kalendertage, Bonn 7. Durch die 12/24h-Glättung können selbst diese Tagesblöcke abhängig sein. Eine belastbare genaue Zahl unabhängiger Tage lässt sich daraus nicht bestimmen. Die nachgelagerten Tagesbootstrap-Intervalle in kontrollen.json berücksichtigen ganze Tagesblöcke, aber keine Auswahlverzerrung oder mehrtägige Abhängigkeit.

Mess- und Marktseite besitzen keine gemeinsame rechnerische Quellkomponente. Daher besteht hier keine unmittelbare Teil-Ganzes-Identität zwischen X undY. Die Glättung kann jedoch gemeinsame langsame Pegel, Tageszyklen und Kampagnentrends stark hervorheben. H3 ist in Bonn konstant und dort nicht auswertbar. H1 wird in keinem Rezept verwendet.

Die signierten Hn sind Leistungsharmonische laut Fluke-Export. Es wird keine Kausalwirkung eines Marktes auf lokale Harmonische behauptet. Oktober-DST verwendet für Kontrollen Europe/Berlin, bei bestehender Unsicherheit der ursprünglich fest mitUTC+2 importierten Gerätezeit.

## Reproduzierbarkeit

audit.py verwendet bevorzugt den mitgelieferten ausgewaehlte_arrays.npz-Snapshot; die alten vollständigen Suchartefakte sind damit entbehrlich. Sind lokale JSON-Quellen vorhanden, werden die ursprünglichen Operatorrezepte zusätzlich daraus rekonstruiert. Ohne diese optionalen Quelldateien bleiben die Snapshot-Kontrollen vollständig ausführbar. audit.py erzeugt kontrollen.json, kennzahlen.csv, ausgewählte Originalrezept-Arrays und kontrollen.png. Die JSON-Datei dokumentiert SHA256 des ausgewählten Input-Snapshots und verfügbarer aktueller Inputs, Rekonstruktionsdifferenzen, Teilstücke, Tages-Auslasskontrollen und 500 Tagesbootstrap-Wiederholungen. Originaldateien und ältere Ergebnisse wurden nicht verändert.
