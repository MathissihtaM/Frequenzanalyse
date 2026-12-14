# Kontinentaleuropäische Marktdaten

Die Quellen stehen neben den unveränderten deutschen Daten in Analytics unter **Kontinentaleuropa · Meldedaten (Teilsumme)**. Das festgelegte Auswertungsgebiet schließt Türkei, Ukraine und Nordafrika vollständig aus. Verbleibende Meldelücken beziehen sich ausschließlich auf das so eingegrenzte Gebiet.

## Räumlicher Umfang

Die Gebietsmenge enthält die europäischen synchron verbundenen Gebiete einschließlich DK1, Moldau und der seit Februar 2025 synchronisierten baltischen Staaten. Türkei, Ukraine und Nordafrika (einschließlich Marokko, Algerien und Tunesien) gehören auf Nutzerwunsch nicht zum Auswertungsgebiet und werden auch künftig nicht abgerufen. Sie werden nicht als fehlende Meldungen gezählt. Moldau bleibt enthalten. Deutschland/Luxemburg wird einmal gezählt. Italien wird aus den Zonen ohne Sardinien zusammengesetzt. Nordische Synchrongebiete, DK2, Großbritannien und Irland werden ausgeschlossen. Temporäre Netzauftrennungen werden nicht dynamisch nachgebildet. Nationale Meldegrenzen können vom physischen Netz abweichen.

Quellen zur Abgrenzung: [ENTSO-E, CE-Gebiete und Ukraine/Moldau](https://www.entsoe.eu/news/2022/03/16/continental-europe-successful-synchronisation-with-ukraine-and-moldova-power-systems/), [Baltische Synchronisierung](https://www.entsoe.eu/news/2025/02/09/entso-e-confirms-successful-synchronization-of-the-continental-european-electricity-system-with-the-systems-of-the-baltic-countries/), [IEA, synchron angeschlossene Maghreb-Gebiete](https://iea.blob.core.windows.net/assets/44b98b46-8ae4-4fcf-bdcc-f66447e0ca13/Interconnection.pdf), [Terna, Gleichstromverbindung Sardinien/Korsika/Festland](https://www.terna.it/en/projects/projects-common-interest/sardinia-corsica-mainland-italy-electrical-interconnection).

## Zeiträume und Datenqualität

Abgerufen werden Juli/Oktober 2025 sowie Juli/Oktober/November 2026, jeweils volle lokale Monate Europe/Berlin mit korrekten UTC-Grenzen. Sie decken die Vergleichsmonate und die ursprünglichen Messungen ab. API-Token werden ausschließlich im Arbeitsspeicher verwendet; weder Schlüssel noch URLs mit Token werden gespeichert oder veröffentlicht.

Jede Reihe hat einen festen Gebietsumfang über alle fünf Monate. An jedem Zeitpunkt wird nur bei vollständiger Datenlage dieser Gebiete ein Summenwert erzeugt. Fehlende Länder und Zeitpunkte werden nicht als null gesetzt. Für Erzeugungsarten werden nur Gebiete mit mindestens 95 % Zeitabdeckung in jedem Monat verwendet. Nicht separat oder nur sporadisch gemeldete Erzeugungsarten fehlen in der gemeldeten Erzeugung; damit sind auch Anteile Näherungen. Die Gebietsmenge einer einzelnen Erzeugungsart kann von der Last-/Gesamterzeugungsmenge abweichen und steht in den Quelleninformationen.

Originale 30-/60-Minuten-Intervallmittel gelten konstant innerhalb des jeweiligen Intervalls; sie werden auf das Viertelstundenraster übertragen, nicht zwischen fehlenden Intervallen interpoliert. Daraus entstehen keine zusätzlichen unabhängigen Messungen. Für Gradientenanalysen ist diese gröbere Originalauflösung zu beachten. `nativeResolutionSeconds` und Zahlenwerte je Monat stehen im maschinenlesbaren Bericht.

Die Lastbasis für Erzeugungsanteile und Residuallast sowie der stabil gemeldete Erzeugungsmix verwenden gemeinsam diese Gebiete: AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK.

Die zusätzliche Lastreihe „alle meldenden Gebiete“ nutzt darüber hinaus alle durchgängig verfügbaren Lastgebiete, unabhängig von der Erzeugungsmeldung.

| Quelle | Einheit | Werte | Meldende Gebiete |
|---|---|---:|---|
| CE · Last · alle meldenden Gebiete | MW | 14331 | AL, AT, BA, BE, BG, CH, CZ, DE_LU, DK_1, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, MK, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Last · gleiche Gebiete wie Erzeugungsmix | MW | 14375 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Erzeugung · stabil gemeldeter Mix | MW | 14119 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Biomasse einschließlich Biogas · gemeldet | MW | 14385 | AT, BE, BG, CZ, DE_LU, EE, ES, FR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, NL, PL, PT, RO, RS, SI, SK |
| CE · Braunkohle · gemeldet | MW | 14753 | BA, BG, CZ, DE_LU, ES, GR, HU, ME, PL, RO, RS, SI, SK, XK |
| CE · Kohlegas · gemeldet | MW | 14705 | CZ, DE_LU, EE, ES, IT_NORD, IT_SICI, PL |
| CE · Erdgas · gemeldet | MW | 14475 | AT, BE, BG, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, NL, PL, PT, RO, RS, SI, SK |
| CE · Steinkohle · gemeldet | MW | 14517 | AT, BG, CZ, DE_LU, ES, HR, HU, IT_CSUD, MD, NL, PL, PT, RO, SK |
| CE · Öl · gemeldet | MW | 14500 | AT, BE, CZ, DE_LU, ES, FR, GR, HR, IT_CSUD, IT_NORD, IT_SICI, MD, PL, SI, SK |
| CE · Ölschiefer · gemeldet | MW | 14763 | EE, ES |
| CE · Torf · gemeldet | MW | 14763 | EE, ES |
| CE · Geothermie · gemeldet | MW | 14632 | AT, DE_LU, ES, HR, HU, IT_CNOR |
| CE · Pumpspeicher · Erzeugung · gemeldet | MW | 14767 | AT, BA, BG, CH, CZ, DE_LU, ES, FR, GR, HR, LT, PL, PT, RS, SI |
| CE · Laufwasser · gemeldet | MW | 14483 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, NL, PL, PT, RO, RS, SI, SK |
| CE · Speicherwasser · gemeldet | MW | 14696 | AT, BA, BG, CH, CZ, DE_LU, ES, FR, GR, HR, HU, IT_CNOR, IT_CSUD, IT_NORD, IT_SUD, ME, PL, PT, RO, RS, SK |
| CE · Kernenergie · gemeldet | MW | 14761 | BE, BG, CH, CZ, ES, FR, HU, NL, RO, SI, SK |
| CE · PV · gemeldet | MW | 14504 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, NL, PL, PT, RO, SI, SK |
| CE · Abfall · gemeldet | MW | 14745 | AT, BE, BG, CZ, DE_LU, EE, ES, FR, HR, HU, LT, NL, SI |
| CE · Wind auf See · gemeldet | MW | 14658 | DE_LU, ES, FR, IT_SUD, NL, PT |
| CE · Wind an Land · gemeldet | MW | 14407 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK |
| CE · Energiespeicher B25 · gemeldet | MW | 14787 | BE, FR, LT, RO |
| CE · Kohle · gemeldet | MW | 14501 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Wind gesamt · gemeldet | MW | 14335 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Wind und PV · gemeldet | MW | 14335 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Residuallast · Meldedaten | MW | 14163 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Wind und PV / Last · Meldedaten | % | 14163 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Gas, Kohle und Biomasse / Last · Meldedaten | % | 14197 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Synchronmaschinen / Last · Näherung | % | 14086 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Wind und PV / Last · Umrichter-Näherung | % | 14163 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Lastbasis Erzeugungsmix · meldende Gebiete | Anzahl | 14792 | AT, BA, BE, BG, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, MD, ME, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Day-Ahead · lastgewichteter Preisindex | €/MWh | 14539 | AL, AT, BE, BG, CH, CZ, DE_LU, DK_1, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LT, LV, ME, MK, NL, PL, PT, RO, RS, SI, SK, XK |
| CE · Ausgleichsenergie · Preisindex Überschuss | €/MWh | 11449 | AL, AT, BE, CH, CZ, DE_LU, DK_1, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LV, MK, NL, PL, PT, RO, RS, SI, SK |
| CE · Ausgleichsenergie · Preisindex Defizit | €/MWh | 11449 | AL, AT, BE, CH, CZ, DE_LU, DK_1, EE, ES, FR, GR, HR, HU, IT_CALA, IT_CNOR, IT_CSUD, IT_NORD, IT_SICI, IT_SUD, LV, MK, NL, PL, PT, RO, RS, SI, SK |
| CE · Bilanzsaldo · gemeldete Gebiete | MW | 11795 | AT, BE, CH, CZ, DE_LU, EE, ES, FR, GR, HR, HU, LV, NL, PL, PT, RO, RS, SI, SK |

## Rechenregeln und Grenzen

- Leistungen werden addiert; Residuallast = Last − PV − Wind an Land − Wind auf See.
- Anteile = Summe der zugehörigen Leistungen / Summe der Last, kein Mittel nationaler Anteile. Die Synchronmaschinen-Näherung enthält insbesondere Kernenergie und Wasserkraft; die Zuordnung nach Brennstoff ist keine Messung der tatsächlich synchron angeschlossenen Leistung oder Trägheit. Wind/PV bilden einen Umrichter-Proxy ohne vollständige Batterien und ohne Unterscheidung einzelner Generatorbauarten.
- Preise werden nicht addiert. Preisindizes sind lastgewichtete EUR/MWh-Mittel verfügbarer Gebiete; sie sind keine handelbaren einheitlichen Marktprodukte. Wechselkurse: offizielle EZB-Referenzkurse, jeweils letzter verfügbarer Tag, maximal sieben Tage alt.
- Der Bilanzsaldo ist die Summe verfügbarer ENTSO-E-Veröffentlichungen A86/A19 in mittleren MW, Unterdeckung positiv. Deutschland wird aus den vier deutschen ÜNB-Gebieten zusammengesetzt und einmal addiert; ein gesonderter Luxemburger Saldo fehlt. Der Vergleich mit dem bisherigen deutschen betrieblichen NRV bestätigt Einheiten und Vorzeichen; Kennzahlen je Monat stehen unter `germanBalanceValidationAgainstOperationalNRV` im Gebietsbericht. Er ist kein vollständiger europäischer NRV. [ENTSO-E: Definition Total Imbalance Volume und Preise](https://transparencyplatform.zendesk.com/hc/en-us/articles/12824886606996-Imbalance-Prices-Total-Imbalance-Volumes-17-1-G-17-1-H).
- Biogas ist international nicht getrennt von Biomasse verfügbar; die deutsche Biogas-Schätzung wird nicht übertragen. Für vollständige Batterien und lokale Erzeugungsmodelle existiert hier kein seriöser CE-Summenwert.
- Energiespeicher B25 werden separat als gemeldete Teilmenge angeboten. Der Typ ist keine verifizierte vollständige Batterie- oder Umrichterreihe und wird nicht ungeprüft zum Umrichteranteil addiert.
- Erzeugung/Last-Verhältnisse dürfen bei Nettoexporten größer als 100 % sein und werden nicht geklemmt.

## Reproduktion

`python tools/kontinentaleuropa_abrufen.py --workers 8` lädt Erzeugung, Last und Day-Ahead-Preise. `python tools/kontinentaleuropa_abrufen.py --balancing --workers 4` lädt veröffentlichte Bilanzsalden und Ausgleichsenergiepreise. Token aus `ENTSOE_API_TOKEN` oder derselben GCP-Secret-Quelle wie PowerMonitor.

`python tools/kontinentaleuropa_aufbereiten.py --download-fx` lädt die EZB-Kurse und erstellt lokale Reihen, Katalog und Bericht. Ohne Flag erfolgt die Aufbereitung vollständig aus dem Cache. GUI und Server benötigen danach weder Python noch API-Zugang.

Alle von der GUI verwendeten Summen liegen unter `editor/web/public/lokal/ce-*.json`. Quelleninformationen sind in `editor/web/lib/kontinentaleuropa-info.json` hinterlegt, Gebietsabdeckung und Abrufhinweise in `daten/berichte/continental-coverage-report.json`. Rohantworten liegen ausschließlich im ignorierten `.comparison-cache/continental/`.

## September-Driftfenster

15.09.2026 19:00 bis 16.09.2026 12:00 MESZ, jeweils fünf Stunden vor/nach dem Drift 00–07 Uhr. Die UTC-Grenzen stehen in `daten/konfiguration/driftzeitraum.json`. Türkei, Ukraine und Nordafrika sind ausgeschlossen.

Die Reihen verwenden hier denselben festen Kreis meldender Gebiete und dieselben Erzeugungsarten wie in den fünf Referenzmonaten. Fehlende Meldungen erzeugen Lücken; der Gebietsumfang wird nicht von Viertelstunde zu Viertelstunde verändert. Originalauflösungen, einzelne fehlende Zeitpunkte und API-Abrufhinweise stehen in `daten/berichte/drift-europa-report.json` sowie unter `analysisWindows` im allgemeinen Gebietsbericht.

| Metrik | Viertelstunden im Driftfenster |
|---|---:|
| CE · Last · alle meldenden Gebiete | 66 / 68 |
| CE · Last · gleiche Gebiete wie Erzeugungsmix | 66 / 68 |
| CE · Erzeugung · stabil gemeldeter Mix | 62 / 68 |
| CE · Biomasse einschließlich Biogas · gemeldet | 62 / 68 |
| CE · Braunkohle · gemeldet | 68 / 68 |
| CE · Kohlegas · gemeldet | 68 / 68 |
| CE · Erdgas · gemeldet | 62 / 68 |
| CE · Steinkohle · gemeldet | 68 / 68 |
| CE · Öl · gemeldet | 68 / 68 |
| CE · Ölschiefer · gemeldet | 68 / 68 |
| CE · Torf · gemeldet | 68 / 68 |
| CE · Geothermie · gemeldet | 68 / 68 |
| CE · Pumpspeicher · Erzeugung · gemeldet | 62 / 68 |
| CE · Laufwasser · gemeldet | 62 / 68 |
| CE · Speicherwasser · gemeldet | 68 / 68 |
| CE · Kernenergie · gemeldet | 68 / 68 |
| CE · PV · gemeldet | 62 / 68 |
| CE · Abfall · gemeldet | 62 / 68 |
| CE · Wind auf See · gemeldet | 68 / 68 |
| CE · Wind an Land · gemeldet | 62 / 68 |
| CE · Energiespeicher B25 · gemeldet | 62 / 68 |
| CE · Kohle · gemeldet | 68 / 68 |
| CE · Wind gesamt · gemeldet | 62 / 68 |
| CE · Wind und PV · gemeldet | 62 / 68 |
| CE · Residuallast · Meldedaten | 62 / 68 |
| CE · Wind und PV / Last · Meldedaten | 62 / 68 |
| CE · Gas, Kohle und Biomasse / Last · Meldedaten | 62 / 68 |
| CE · Synchronmaschinen / Last · Näherung | 62 / 68 |
| CE · Wind und PV / Last · Umrichter-Näherung | 62 / 68 |
| CE · Lastbasis Erzeugungsmix · meldende Gebiete | 68 / 68 |
| CE · Day-Ahead · lastgewichteter Preisindex | 66 / 68 |
| CE · Ausgleichsenergie · Preisindex Überschuss | 68 / 68 |
| CE · Ausgleichsenergie · Preisindex Defizit | 68 / 68 |
| CE · Bilanzsaldo · gemeldete Gebiete | 68 / 68 |

Reproduktion: `python tools/drift_europa.py --download --workers 4` lädt ausschließlich dieses Fenster und ergänzt alle vorhandenen CE-Metriken. Ohne `--download` werden die getrennt gespeicherten Rohantworten aus `.comparison-cache/continental/vergleich-drift-2026-09-16/` verwendet. Nach einem regulären Monatsneuaufbau wird dieses Fenster automatisch wieder ergänzt, sobald sein Importbericht vorhanden ist. Anschließend den lokalen GUI-Build aktualisieren.
