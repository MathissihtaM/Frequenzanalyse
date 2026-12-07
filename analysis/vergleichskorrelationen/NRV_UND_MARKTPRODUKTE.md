# NRV-Zusammenhänge und Marktprodukte

Stand: 7. Dezember 2026. Explorative Auswertung, keine kausale Identifikation.

## Die beiden Zusammenhänge

Jeweils alle vier Monate, links vor und rechts nach Bereinigung:

![NRV-Änderung und Änderung der Frequenzsteigung](nrv_steigung_vor_nach.png)

![NRV-Änderung und Änderung der mittleren Frequenz](nrv_frequenz_vor_nach.png)

Jeder Punkt vergleicht zwei aufeinanderfolgende vollständige Viertelstunden. X ist stets NRV(t+15 min) − NRV(t), in MW. Y ist entweder die entsprechende Differenz der Frequenzsteigungen innerhalb der Blöcke (mHz/min) oder die Differenz der Frequenzmittelwerte (mHz). Die erste Beziehung verwendet also eine **Änderung der Steigung**, nicht nur die Steigung selbst.

Bereinigung: Für jeden Monat und jedes Quellenpaar wird der Mittelwert jeder der 96 lokalen Viertelstundenpositionen im Tag aus allen gültigen Paaren berechnet und von beiden Variablen abgezogen. Zeitzone Europe/Berlin; beide Vorkommen einer Uhrzeit bei der Zeitumstellung gehören derselben Position an. Das entfernt das wiederkehrende mittlere Tagesprofil einschließlich seiner Stunden-/Viertelstundenstruktur. Es entfernt nicht nachweislich alle variablen Rampeneffekte. Keine Glättung, Ausreißerentfernung, Zeitverschiebung oder Einschränkung auf PV-Stunden. Dieselben Punkte stehen vor und nach Bereinigung zur Verfügung.

| Monat | n | Δ NRV ↔ Δ Frequenzsteigung: roh → bereinigt | Δ NRV ↔ Δ Frequenzmittel: roh → bereinigt |
|---|---:|---:|---:|
| Juli 2025 | 2967 | 0,15521 → 0,19170 | −0,14729 → −0,18548 |
| Oktober 2025 | 2971 | 0,18995 → 0,21151 | −0,15833 → −0,19061 |
| Juli 2026 | 2875 | 0,20128 → 0,23625 | −0,12573 → −0,19294 |
| Oktober 2026, 1.–30. | 2879 | 0,22949 → 0,24596 | −0,19742 → −0,24422 |

Die Richtung ist über die vier Monate stabil; die Zusammenhänge sind eher schwach. Bereinigt erklärt eine einfache lineare Regression nur etwa 3,4401–6,0498 % der Streuung. Die Monate sind kein unabhängiger Bestätigungstest, weil sie bereits bei der Auswahl der Beziehungen verwendet wurden. Aufeinanderfolgende Differenzen sind zeitlich abhängig; naive Pearson-p-Werte wären hier irreführend.

Daten: betrieblicher NRV aus `editor/web/public/lokal/nrv-op.json`; Viertelstundenmittel und Blocksteigungen aus `freq.json`. Die drei Vergleichsmonate nutzen externe Frequenzdaten von Energy-Charts/Fraunhofer ISE; Oktober 2026 nutzt die eigene Mainz-Messung, 1.–30. Oktober. Unterschiedliche Messorte und Datenquellen bei der Interpretation beachten.

Reproduktion: `python analysis/vergleichskorrelationen/nrv_plots.py` (NumPy, Matplotlib, IANA-Zeitzonen verfügbar). Das Skript überprüft n und beide Pearson-r aller acht Monat/Quellenpaar-Kombinationen gegen die vorherige Suche mit numerischer Toleranz 1e-12. Ergebnisse: PNG/SVG, `nrv_vor_nach_kennzahlen.json`, vollständige Punktdaten `nrv_vor_nach_punkte.csv`. Rohdateien bewahren die Rechengenauigkeit; angezeigte Zahlen haben fünf signifikante Stellen.

## Was ist der NRV?

NRV bedeutet **Netzregelverbund**. Der NRV-Saldo ist die Summe der Regelzonensalden der vier deutschen Übertragungsnetzbetreiber und beschreibt den saldierten Ausgleichsbedarf. Positiv bedeutet Unterdeckung, negativ Überdeckung. Viertelstundenwerte werden als mittlere Leistung in MW angegeben: +1000 MW über eine Viertelstunde entsprechen 250 MWh Unterdeckung. Er ist eine deutsche Bilanzgröße; die Netzfrequenz gehört dagegen zum synchronen Verbundgebiet. Der Saldo ist weder eine Frequenzmessung noch die Summe aller positiven und negativen Regelenergieaktivierungen ohne Verrechnung. Hier wird die betriebliche Veröffentlichung verwendet, nicht die später qualitätsgesicherte Abrechnungsreihe.

Quellen: [ÜNB: NRV-Saldo viertelstündlich](https://www.netztransparenz.de/de-de/Regelenergie/NRV-und-RZ-Saldo/NRV-Saldo-viertelst%C3%BCndlich), [ÜNB: NRV-Ampel und Vorzeichen](https://www.netztransparenz.de/Regelenergie/NRV-und-RZ-Saldo/NRV-Saldo-Ampel).

## Lieferdauer und Handelsschluss

Ein 60-Minuten-Produkt liefert beispielsweise 12:00–13:00; 30-Minuten-Produkte 12:00–12:30 und 12:30–13:00; 15-Minuten-Produkte entsprechend vier Teilintervalle. 1 MW für eine Viertelstunde entspricht 0,25 MWh. Blockorders können mehrere Lieferintervalle zusammenfassen. Die Produktdauer sagt nichts darüber aus, wie lange vor Lieferung der Handel endet.

Im kontinuierlichen Intradayhandel wird ein Geschäft beim Zusammentreffen passender Orders abgeschlossen, ohne gemeinsamen täglichen Clearingzeitpunkt. Gate Closure ist der letzte mögliche Handelszeitpunkt. Finanzielles Clearing/Settlement ist ein weiterer, davon verschiedener Prozess.

Die folgende Übersicht nennt ausdrücklich **Nord-Pool-Produkte und lokale Handelsschlüsse**, nicht pauschal sämtliche Börsen und grenzüberschreitenden Verbindungen. Gemäß den Spezifikationen WCE vom 3. November 2026 und Nordic/Baltic vom 28. Mai 2026:

| Gebiet | Kontinuierliche Lieferdauern | Lokaler Handelsschluss vor Lieferbeginn |
|---|---|---:|
| Deutschland | 15, 30, 60 min | 5 min |
| Belgien, Frankreich, Niederlande | 15, 30, 60 min | 0 min |
| Österreich | 15, 60 min | 0 min |
| Polen | 15, 60 min | 60 min |
| Norwegen, Schweden, Dänemark | 15, 60 min | 60 min |
| Finnland | 15, 60 min | 0 min |
| Estland, Lettland, Litauen | 15, 60 min | 30 min |

Zusätzlich sind in diesen Gebieten Blockorders vorgesehen. Quellen: [Nord Pool WCE, Abschnitte 3 und 4](https://www.nordpoolgroup.com/4ada0b/globalassets/download-center/rules-and-regulations/b.3.2-product-specifications-wce.pdf), [Nord Pool Nordic/Baltic, Abschnitt 3](https://www.nordpoolgroup.com/49bf28/globalassets/download-center/rules-and-regulations/b.3.1-product-specifications-nordic-and-baltic-valid-from-28.05.2026.pdf).

Beispiel Deutschland: Das Stundenprodukt 12:00–13:00 ist lokal bis 11:55 handelbar, das Viertelstundenprodukt 12:45–13:00 bis 12:40. Ein 15-Minuten-Produkt wird nicht automatisch erst 15 Minuten vor Lieferung gehandelt.

Grenzüberschreitend kann der Handel früher enden. Der Übergang von 60 auf 30 Minuten wird schrittweise je Gebietsgrenze umgesetzt. Deutschland–Niederlande wechselte erst am **16. November 2026**, also nach unseren vier Vergleichsmonaten. Der lokale deutsche 5-Minuten-Schluss ist damit nicht gleichzusetzen. Quellen: [TSO-Mitteilung Januar 2026](https://eepublicdownloads.blob.core.windows.net/public-cdn-container/clean-documents/Network%20codes%20documents/NC%20CACM/SDAC%202025/Intraday_Market_Moves_Closer_to_Real_Time_with_30-Minute_IDCZGCT.pdf), [TSO-Mitteilung zum Übergang Deutschland–Niederlande](https://eepublicdownloads.blob.core.windows.net/public-cdn-container/clean-documents/Network%20codes%20documents/NC%20CACM/SDAC%202026/30_Min_IDCZGCT_-_Go-Live_NL-DE_Border.pdf).

## Auktionen

Für die gekoppelten Intradayauktionen sind die Lieferintervalle 15 Minuten. Uhrzeiten in mitteleuropäischer Börsenzeit einschließlich der vorgesehenen Zeitumstellung, D ist der Liefertag:

| Auktion | Orderannahmeschluss | Planmäßiges Auktionsende | Lieferfenster |
|---|---|---|---|
| IDA1 | D−1, 15:00 | D−1, 15:20 | D, 00:00–24:00 |
| IDA2 | D−1, 22:00 | D−1, 22:20 | D, 00:00–24:00 |
| IDA3 | D, 10:00 | D, 10:20 | D, 12:00–24:00 |

Die Vorlaufzeit hängt vom konkreten Lieferintervall ab: IDA3 schließt beispielsweise zwei Stunden vor dem ersten, aber mehr als 13 Stunden vor dem letzten Viertelstundenprodukt. Day-Ahead schließt regulär D−1 um 12:00. Die gekoppelte Day-Ahead-MTU wechselte zum Liefertag 1. Oktober 2025 von 60 auf 15 Minuten; gröbere Orderauflösungen und Blockorders können daneben existieren. Juli 2025 liegt somit vor diesem Wechsel, die übrigen drei Vergleichsmonate danach.

Quellen: [Nord Pool WCE, Abschnitte 2 und 4](https://www.nordpoolgroup.com/4ada0b/globalassets/download-center/rules-and-regulations/b.3.2-product-specifications-wce.pdf), [EPEX-Jahresbericht 2025, S. 1](https://www.epexspot.com/sites/default/files/download_center_files/2026-01-19_EPEX%20SPOT_Annual%20Power%20Trading%20Results%202025_final_0.pdf).

## Handelsvolumen

EPEX SPOT berichtet für das vollständige Jahr 2025 folgende einseitig gezählte Volumina. Dies sind Börsenvolumina, nicht der gesamte europäische Stromhandel oder physischer Stromverbrauch.

| Marktsegment | Alle EPEX-Gebiete, TWh | Deutschland, TWh |
|---|---:|---:|
| Day-Ahead | 676,29 | 291,41 |
| Intraday gesamt | 241,24 | 106,01 |
| davon kontinuierlich | siehe Länderbericht | 94,354 |
| davon Intradayauktionen | siehe Länderbericht | 11,652 |

Deutschland Day-Ahead bezieht sich auf das deutsche Gebotsgebiet einschließlich Luxemburg. Die öffentlich zugänglichen Tabellen geben keine verlässliche vollständige Aufteilung der aktuellen kontinuierlichen Umsätze nach **15/30/60-Minuten-Kontrakten**. Dafür wären entsprechend klassifizierte Handelsdaten nötig. Aus stündlich aggregierten Umsätzen lässt sich der Anteil von Stundenprodukten nicht ableiten: Auch vier Viertelstundenprodukte werden derselben Stunde zugerechnet. Eine aktuelle Prozentaufteilung nach Lieferdauer wird deshalb hier nicht behauptet.

Quelle: [EPEX Annual Trading Results 2025, S. 1 und 8–9](https://www.epexspot.com/sites/default/files/download_center_files/2026-01-19_EPEX%20SPOT_Annual%20Power%20Trading%20Results%202025_final_0.pdf).

Für die Frequenzanalyse ist die Existenz eines Stundenprodukts allein kein Beleg für eine stündliche Frequenzrampe. Relevant sind die resultierenden physischen Fahrpläne, Rampen und Ungleichgewichte. Die verbleibenden NRV-Korrelationen sind nach Kontrolle des mittleren Tagesprofils sichtbar, aber damit noch nicht ursächlich von allen solchen Effekten getrennt.
