/** AUTO-GENERATED — run: node scripts/generate-statistics-nav.mjs */
import type { StatisticsNavItem } from "@/lib/statistics-sidebar-nav";

export const statisticsNavRootGenerated: StatisticsNavItem = {
  "label": "Statistiken",
  "children": [
    {
      "label": "Übersicht",
      "href": "/statistics"
    },
    {
      "label": "Markt",
      "children": [
        {
          "label": "Preise",
          "children": [
            {
              "label": "Börsenstrompreis (Day-Ahead)",
              "href": "/statistics/market/day-ahead-price"
            },
            {
              "label": "reBAP",
              "href": "/statistics/market/rebap"
            },
            {
              "label": "Day-Ahead Nachbarländer",
              "href": "/statistics/market/neighbor-prices"
            },
            {
              "label": "Negative Preissituationen",
              "href": "/statistics/market/negative-price-hours"
            },
            {
              "label": "Handelssaldo am Vortagesmarkt",
              "href": "/statistics/market/net-position"
            }
          ]
        },
        {
          "label": "EEG & Indizes",
          "children": [
            {
              "label": "EEG-Direktvermarktung",
              "href": "/statistics/market/marketing-eeg"
            },
            {
              "label": "Marktprämie (EEG)",
              "href": "/statistics/market/market-premium"
            }
          ]
        },
        {
          "label": "Reserven & Bilanzierung",
          "children": [
            {
              "label": "Beschaffte Reserven (FCR, aFRR, mFRR)",
              "href": "/statistics/market/procured-reserves"
            },
            {
              "label": "FCR-Menge",
              "href": "/statistics/market/reserve-fcr"
            },
            {
              "label": "FCR-Preis",
              "href": "/statistics/market/reserve-fcr-price"
            },
            {
              "label": "Imbalance-Preise",
              "href": "/statistics/market/imbalance-prices-clear"
            }
          ]
        },
        {
          "label": "Weitere Fachstatistiken",
          "children": [
            {
              "label": "Regelenergie-Ampel (GCC)",
              "href": "/statistics/market/gcc-ampel"
            },
            {
              "label": "Wert vermiedener Regelenergie-Aktivierung (VoAA)",
              "href": "/statistics/market/voaa"
            },
            {
              "label": "Aggregierte aFRR-Gebote",
              "href": "/statistics/market/aggregated-bids-afrr"
            }
          ]
        }
      ]
    },
    {
      "label": "Erzeugung",
      "children": [
        {
          "label": "Erneuerbare",
          "children": [
            {
              "label": "Solar",
              "href": "/statistics/generation/solar"
            },
            {
              "label": "Wind",
              "href": "/statistics/generation/wind"
            },
            {
              "label": "Biomasse",
              "href": "/statistics/generation/biomass"
            },
            {
              "label": "Sonstige Erneuerbare",
              "href": "/statistics/generation/other-renewables"
            },
            {
              "label": "Abfall",
              "href": "/statistics/generation/waste"
            },
            {
              "label": "Laufwasser",
              "href": "/statistics/generation/run-of-river"
            },
            {
              "label": "Geothermie",
              "href": "/statistics/generation/psr-b09"
            },
            {
              "label": "Meeresenergie",
              "href": "/statistics/generation/psr-b13"
            },
            {
              "label": "EE-Ampel",
              "href": "/statistics/generation/renewables-traffic-light"
            },
            {
              "label": "EE-Anteil Prognose",
              "href": "/statistics/generation/renewables-share-forecast"
            },
            {
              "label": "EE-Anteil Tagesmittel",
              "href": "/statistics/generation/renewables-share-daily-average"
            },
            {
              "label": "Solarerzeugung – Hochrechnung der Übertragungsnetzbetreiber",
              "href": "/statistics/generation/tso-online-solar"
            },
            {
              "label": "Solar — Tatsächlich vs. Day-Ahead-Prognose",
              "href": "/statistics/generation/public-vs-total-solar"
            }
          ]
        },
        {
          "label": "Konventionell",
          "children": [
            {
              "label": "Braunkohle",
              "href": "/statistics/generation/lignite"
            },
            {
              "label": "Erdgas",
              "href": "/statistics/generation/natural-gas"
            },
            {
              "label": "Steinkohle",
              "href": "/statistics/generation/hard-coal"
            },
            {
              "label": "Kernenergie",
              "href": "/statistics/generation/nuclear"
            },
            {
              "label": "Steinkohlengas",
              "href": "/statistics/generation/psr-b03"
            },
            {
              "label": "Mineralöl",
              "href": "/statistics/generation/psr-b06"
            },
            {
              "label": "Ölschiefer",
              "href": "/statistics/generation/psr-b07"
            },
            {
              "label": "Torf",
              "href": "/statistics/generation/psr-b08"
            },
            {
              "label": "Sonstige Stromerzeugung",
              "href": "/statistics/generation/psr-b20"
            }
          ]
        },
        {
          "label": "Speicher & Wasser",
          "children": [
            {
              "label": "Pumpspeicher — Erzeugung und Verbrauch",
              "href": "/statistics/generation/pumped-storage"
            },
            {
              "label": "Pumpspeicher-Erzeugung",
              "href": "/statistics/generation/psr-b10"
            },
            {
              "label": "Speicherwasser – Stromerzeugung",
              "href": "/statistics/generation/psr-b12"
            }
          ]
        },
        {
          "label": "Prognosen",
          "children": [
            {
              "label": "Prognose Solar (ENTSO-E)",
              "href": "/statistics/generation/forecast-solar-entsoe"
            },
            {
              "label": "Prognose Wind (ENTSO-E)",
              "href": "/statistics/generation/forecast-wind-entsoe"
            },
            {
              "label": "Prognostizierte Gesamterzeugung (ENTSO-E)",
              "href": "/statistics/generation/forecast-total-entsoe"
            },
            {
              "label": "Solar — Prognose vs. Tatsächlich",
              "href": "/statistics/generation/solar-forecast-vs-actual"
            },
            {
              "label": "Wind — Prognose vs. Tatsächlich",
              "href": "/statistics/generation/wind-forecast-vs-actual"
            },
            {
              "label": "Day-Ahead-Prognose — Abweichung vom Ist",
              "href": "/statistics/generation/forecast-deviation"
            },
            {
              "label": "Erzeugungsprognosen im Vergleich",
              "href": "/statistics/generation/generation-forecasts-compared"
            }
          ]
        },
        {
          "label": "Kapazität & Ausfälle",
          "children": [
            {
              "label": "Installierte Erzeugungsleistung",
              "href": "/statistics/generation/installed-capacity"
            },
            {
              "label": "Installierte Erzeugungsleistung (Fraunhofer)",
              "href": "/statistics/generation/installed-power-frh"
            },
            {
              "label": "Batteriespeicher — installierte Leistung",
              "href": "/statistics/generation/battery-storage"
            },
            {
              "label": "Erzeugung pro Kraftwerk",
              "href": "/statistics/generation/per-plant"
            },
            {
              "label": "Produktionsausfälle",
              "href": "/statistics/generation/production-outages"
            },
            {
              "label": "Ausfälle Erzeugungseinheiten",
              "href": "/statistics/generation/outages-generation-units"
            }
          ]
        },
        {
          "label": "Gesamt & Mix",
          "children": [
            {
              "label": "Erzeugungsmix DE-LU",
              "href": "/statistics/generation/mix"
            },
            {
              "label": "Langzeit seit 2002",
              "href": "/statistics/generation/longterm"
            }
          ]
        },
        {
          "label": "Weitere Fachstatistiken",
          "children": [
            {
              "label": "Zurückgezogene Erzeugungsausfälle",
              "href": "/statistics/generation/outages-withdrawn"
            }
          ]
        }
      ]
    },
    {
      "label": "Verbrauch",
      "children": [
        {
          "label": "Basics",
          "children": [
            {
              "label": "Stromverbrauch (Last)",
              "href": "/statistics/consumption/actual-load"
            },
            {
              "label": "Strombilanz",
              "href": "/statistics/consumption/electricity-balance"
            },
            {
              "label": "Lastprognosen",
              "href": "/statistics/consumption/load-forecasts-all"
            },
            {
              "label": "Last — Prognosen und Ist-Wert",
              "href": "/statistics/consumption/load-forecasts-and-actual"
            },
            {
              "label": "Netzlast",
              "href": "/statistics/consumption/grid-load"
            },
            {
              "label": "Residuallast",
              "href": "/statistics/consumption/residual-load"
            },
            {
              "label": "Last inkl. Eigenverbrauch",
              "href": "/statistics/consumption/load-incl-self-consumption"
            },
            {
              "label": "EE-Anteil an Last",
              "href": "/statistics/consumption/renewables-share-of-load"
            },
            {
              "label": "Pumpspeicher-Verbrauch",
              "href": "/statistics/generation/pumped-storage-consumption"
            }
          ]
        }
      ]
    },
    {
      "label": "International",
      "children": [
        {
          "label": "Basics",
          "children": [
            {
              "label": "Kommerzieller Grenzstromhandel (CBET)",
              "href": "/statistics/international/cbet"
            },
            {
              "label": "Handelsprogramm Import",
              "href": "/statistics/international/scheduled-imports"
            },
            {
              "label": "Handelsprogramm Export",
              "href": "/statistics/international/scheduled-exports"
            },
            {
              "label": "Leitungsausfälle",
              "href": "/statistics/international/transmission-outages"
            },
            {
              "label": "Physikalische Grenzflüsse — Frankreich, Österreich, Schweiz",
              "href": "/statistics/international/border-flows"
            },
            {
              "label": "Import Österreich — Handelsprogramm vs. Ist",
              "href": "/statistics/international/scheduled-vs-physical"
            },
            {
              "label": "Gesamter Grenzfluss",
              "href": "/statistics/international/flows/total"
            }
          ]
        },
        {
          "label": "Kapazitäten & NTC",
          "children": [
            {
              "label": "Grenzfluss Detail",
              "href": "/statistics/international/flows/border"
            }
          ]
        },
        {
          "label": "Weitere Fachstatistiken",
          "children": [
            {
              "label": "Grenzübertragungskapazität – nächste Woche",
              "href": "/statistics/international/ntc-week-ahead"
            },
            {
              "label": "Grenzübertragungskapazität – nächster Monat",
              "href": "/statistics/international/ntc-month-ahead"
            },
            {
              "label": "Grenzübertragungskapazität – nächstes Jahr",
              "href": "/statistics/international/ntc-year-ahead"
            },
            {
              "label": "Angebotene Kapazität Intraday",
              "href": "/statistics/international/offered-capacity-intraday"
            }
          ]
        }
      ]
    },
    {
      "label": "Netz",
      "children": [
        {
          "label": "Basics",
          "children": [
            {
              "label": "Regelenergiesaldo Deutschland (NRV)",
              "href": "/statistics/grid/nrv-saldo"
            },
            {
              "label": "Salden der Regelzonen",
              "href": "/statistics/grid/control-area-balances"
            },
            {
              "label": "Primärregelung (PRL)",
              "href": "/statistics/grid/prl"
            },
            {
              "label": "Aktivierte aFRR/mFRR",
              "href": "/statistics/grid/activated-balancing-energy"
            },
            {
              "label": "Redispatch-Arbeit",
              "href": "/statistics/grid/redispatch-volume"
            },
            {
              "label": "Offshore-Netzausfälle",
              "href": "/statistics/grid/offshore-outages"
            }
          ]
        },
        {
          "label": "Weitere Fachstatistiken",
          "children": [
            {
              "label": "NRV-Saldi Vergleich",
              "href": "/statistics/grid/nrv-saldo-comparison"
            },
            {
              "label": "NRV-Differenz",
              "href": "/statistics/grid/nrv-difference"
            },
            {
              "label": "mFRR erfüllte Nachfrage",
              "href": "/statistics/grid/mfrr-satisfied"
            },
            {
              "label": "Optimierung der Sekundär- und Minutenreserve",
              "href": "/statistics/grid/afrr-mfrr-optimization"
            },
            {
              "label": "Abweichungen von der Regelenergie-Gebotsreihenfolge (MOL)",
              "href": "/statistics/grid/mol-deviations"
            }
          ]
        }
      ]
    }
  ]
};

export const STATISTICS_SECTION_HUB_HREF: Record<string, string> = {
  "markt": "/statistics/market",
  "erzeugung": "/statistics/generation",
  "last": "/statistics/consumption",
  "international": "/statistics/international",
  "netz": "/statistics/grid"
};
