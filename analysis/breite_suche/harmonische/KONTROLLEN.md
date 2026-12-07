# Gezielte Kontrollen und Einzelkampagnen

500 Tages-Blockbootstrap-Wiederholungen je Kandidat, beide Zeitkontrollen in jeder Wiederholung neu angepasst. Zusätzlich Leave-one-day-out und Spearman-r der bereinigten Residuen. Diese Intervalle berücksichtigen Tagesabhängigkeit, aber keine Auswahlverzerrung nach breitem Screening und keine Abhängigkeit über mehrere Tage.

| Kampagne | Markt / Operator | Netz / Operator | Roh-r | Profil + Tagesniveau entfernt | Tagesbootstrap 95 % | Halbwerte |
|---|---|---|---:|---:|---|---|
| Mainz | NL · Gas / Wert | L2-Norm signierter Leistungsharmonischer H3–H19 / Mittel 1h | -0,27038 | -0,22932 | -0,41487 bis -0,0066302 | -0,15535 / -0,17596 |
| Bonn | NL · Gas / Wert | L2-Norm signierter Leistungsharmonischer H3–H19 / Mittel 1h | 0,23927 | -0,27066 | -0,68203 bis 0,27729 | -0,36861 / -0,17006 |
| Mainz | DE · Last / Wert | Leistungsharmonische H7 / Betrag | -0,13231 | 0,17786 | 0,079858 bis 0,25338 | 0,23336 / 0,09256 |
| Bonn | DE · Last / Wert | Leistungsharmonische H7 / Betrag | 0,81309 | 0,44795 | 0,18538 bis 0,61139 | 0,3256 / 0,12197 |
| Bonn | BE · Ausgleichsenergie Überschuss / Minimum 1h | Leistungsharmonische H11 / Mittel 1h | 0,72171 | 0,58604 | 0,30042 bis 0,72668 | 0,35875 / 0,31896 |
| Mainz | DE · PV / Maximum 1h | Leistungsharmonische H3 / Wert | 0,34124 | 0,34742 | 0,2439 bis 0,45113 | 0,25898 / 0,24697 |
| Bonn | DE · Day-Ahead-Preis / Wert | THD W L1N / Mittel 1h | 0,61024 | 0,5976 | 0,27075 bis 0,74702 | 0,4495 / 0,050001 |
| Mainz | BE · Last / Minimum 1h | THD W L1N / Mittel 1h | 0,2842 | 0,3641 | 0,20987 bis 0,49757 | 0,44663 / 0,27319 |

## Einordnung

Die stärkste in beiden Kampagnen nach allen Kontrollen verbleibende Harmonischen-Amplitudenvariante ist NL-Gaserzeugung gegen geglättete L2-Norm. Sie ist mit ungefähr −0,23/−0,27 moderat. Dies ist kein Beleg, dass niederländische Gaskraftwerke lokale Oberwellen verursachen oder dämpfen.

Einzelne Bonner Paare sind erheblich höher: BE-Ausgleichsenergiepreis gegen H11 erreicht nach Profil- und Tagesniveaukontrolle ungefähr 0,59 und bleibt in beiden Hälften positiv. H11 ist in Mainz jedoch konstant null: Eine kampagnenübergreifende Bestätigung ist damit nicht möglich. Die BE-Preisrichtungen A04/A05 sind hier identisch und keine unabhängigen Bestätigungen. Der Zusammenhang besteht auch ohne Minimumoperator: direkte Werte beider Reihen ergeben nach beiden Kontrollen r = 0,43770, feste Stundenmittel beider Reihen r = 0,54455. Die zeitgleichen Differenzen beider Reihen korrelieren hingegen mit r = −0,0075577 praktisch nicht. Es handelt sich also vor allem um ein Muster der langsameren Pegel, nicht um gemeinsame Viertelstundenänderungen.

DE-Last gegen |H7| ist in Bonn roh ungefähr 0,81, in Mainz roh negativ. Nach Zeitkontrolle ist das Vorzeichen in beiden Kampagnen positiv, die Stärke sinkt in Mainz deutlich. Der Bonner Zusammenhang ist zwischen erster/zweiter Kampagnenhälfte sehr unterschiedlich.

H3 ist ausschließlich in Mainz variabel; H11/H13/H17/H19 ausschließlich in Bonn. Die scheinbar große Zahl verschiedener Harmonischen-Kandidaten ist daher keine Replikation über Messorte.

Die vollständigen 40 vielfältigen Einzelkampagnenkandidaten und sämtliche Tages-Auslasskontrollen stehen in `kontrollen.json`.

## Zusätzliche Last- und Spannungskontrolle

Der Bonner BE-Preis/H11-Befund bleibt bei identischen 669 Zeitpunkten nach zusätzlicher linearer Kontrolle der deutschen Last (festes Stundenmittel) mit partiellem r = 0,42911 bestehen; bei gemeinsamer Kontrolle von aktueller deutscher Last, deren Stundenmittel und örtlichem Spannungs-Stundenmittel beträgt r = 0,4367. Alle Größen wurden vorher um Tagesprofil und individuelle Tagesmittel bereinigt. Der Zusammenhang lässt sich damit nicht vollständig durch eine einfache lineare Beziehung zu diesen Last- und Spannungsproxys erklären. Örtliche Lasten und Geräte sowie andere gemeinsame Einflussgrößen bleiben mögliche Erklärungen; ein Kausalnachweis folgt daraus nicht. Einzelwerte stehen in `partial-kontrolle.json`.
