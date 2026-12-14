import "@/lib/i18n/ns/sourceDescriptions";
/**
 * Zentrale Erklärtexte für Statistikseiten und Analytics-Datenquellen.
 * Statistik: getStatPageInfo(href). Analytics: getCatalogEntryInfo(blobPath).
 *
 * ENTSO-E-Beschreibungen: `shared/entsoe-series-metadata.json` (MoP DDD / API Guide).
 */

import { ENTSOE_CATALOG } from "./entsoe-catalog";
import continentalInfo from "./kontinentaleuropa-info.json";
import balancingInfo from "./regelleistung-info.json";
import tenderInfo from "./regelmarkt-info.json";
import platformInfo from "./plattformen-info.json";
import exampleInfo from "./beispiele-info.json";
import {
  entsoeStatPageDescription,
  lookupEntsoeSeriesMeta,
} from "@/lib/entsoe-series-metadata";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { catalogDescriptionTemplate } from "@/lib/i18n/catalog-labels";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";
import { stripDeLuOnlySourceMentions } from "@/lib/catalog-zone";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { formatZoneCode, zoneLabel } from "@/lib/zone-labels";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { interpolateMessage } from "@/lib/i18n/translate";

export type DataSourceInfo = {
  description: string;
  source: string;
  sourceUrl?: string;
};

export const SOURCE_ENTSOE: DataSourceInfo["source"] = "ENTSO-E Transparency Platform";
export const SOURCE_ENTSOE_URL = "https://transparency.entsoe.eu/";

export const SOURCE_SMARD: DataSourceInfo["source"] = "Bundesnetzagentur | SMARD.de";
export const SOURCE_SMARD_URL = "https://www.smard.de/";

export const SOURCE_NETZTRANSPARENZ: DataSourceInfo["source"] =
  "Netztransparenz.de | 50Hertz, Amprion, TenneT, TransnetBW";
export const SOURCE_NETZTRANSPARENZ_URL = "https://www.netztransparenz.de/";

export const SOURCE_FRAUNHOFER: DataSourceInfo["source"] = "Fraunhofer ISE | energy-charts.info";
export const SOURCE_FRAUNHOFER_URL = "https://www.energy-charts.info/";

function info(
  description: string,
  source: string,
  sourceUrl?: string,
): DataSourceInfo {
  return { description, source, sourceUrl };
}

function entsoe(description: string): DataSourceInfo {
  return info(description, SOURCE_ENTSOE, SOURCE_ENTSOE_URL);
}

function smard(description: string): DataSourceInfo {
  return info(description, SOURCE_SMARD, SOURCE_SMARD_URL);
}

function netztransparenz(description: string): DataSourceInfo {
  return info(description, SOURCE_NETZTRANSPARENZ, SOURCE_NETZTRANSPARENZ_URL);
}

function fraunhofer(description: string): DataSourceInfo {
  return info(description, SOURCE_FRAUNHOFER, SOURCE_FRAUNHOFER_URL);
}

/** Kurzbeschreibung aus ENTSO-E-Metadaten (MoP-Bezug). */
function entsoeBlob(blobPath: string, extra?: string): DataSourceInfo {
  return entsoe(entsoeStatPageDescription(blobPath, extra));
}

const NEAR_ZERO_HINT = " In DE-LU oft nahe null.";

/** Statistikseiten — keyed by href. */
export const STATISTICS_PAGE_INFO: Record<string, DataSourceInfo> = {
  "/statistics": info(
    "Einzelzeitreihen unter „Basics“, kombinierte Auswertungen unter „Advanced“. Gleiche Datenbasis wie Analytics und Karte — Zeiträume über die Toolbar.",
    "Energy Monitor",
  ),

  // — Markt —
  "/statistics/market": info(
    "Übersicht aller Markt-Zeitreihen für DE-LU: Day-Ahead- und Intradaypreise, reBAP und Imbalance, beschaffte Regelreserven sowie EEG-Direktvermarktung und Marktprämie. In der Sidebar wählst du Einzelserien oder kombinierte Auswertungen — dieselbe Datenbasis wie Analytics und Karte. Quellen: ENTSO-E, SMARD und Netztransparenz, überwiegend stündlich synchronisiert.",
    "Energy Monitor",
  ),
  "/statistics/market/day-ahead-price": entsoeBlob("market/prices/day_ahead.json"),
  "/statistics/market/intraday-continuous": info(
    "Für diesen Intraday-Index ist derzeit keine verifizierte Datenquelle angebunden. Die falsch zugeordnete SMARD-Reihe wurde zurückgezogen.",
    "Keine verifizierte Quelle",
  ),
  "/statistics/market/rebap": netztransparenz(
    "Regelzonenübergreifender Bilanzausgleichsenergiepreis (reBAP) qualitätsgesichert bei Unterdeckung und Überdeckung in EUR/MWh. Netztransparenz veröffentlicht rebap.json und rebap_over.json für die deutschen Regelzonen. Die Daten werden stündlich über den Netztransparenz-Scheduler synchronisiert. Der reBAP ist die zentrale Referenz für Ausgleichsenergiekosten von Bilanzkreisverantwortlichen.",
  ),
  "/statistics/market/spot-price-ct-kwh": netztransparenz(
    "Day-Ahead-Spotmarktpreis in Cent pro Kilowattstunde (ct/kWh), wie Netztransparenz ihn veröffentlicht. Quelle: market/prices/spot_price_ct_per_kwh.json über den stündlichen Netztransparenz-Abruf. Die Darstellung ergänzt die übliche EUR/MWh-Skala um eine kilowattstundenbezogene Einheit. Praktisch zur Einordnung des Börsenpreises ohne manuelle Umrechnung.",
  ),
  "/statistics/market/neighbor-prices": smard(
    "Day-Ahead-Marktpreise ausgewählter Nachbarzonen in EUR/MWh, stündlich. SMARD schreibt 13 Nachbarländer nach market/prices/neighbors/ — unter anderem DK1, DK2, FR, IT Nord, NL und PL. Inkrementeller Abruf mit stündlicher Fortschreibung. Ermöglicht Preisvergleiche von DE-LU mit Österreich, Frankreich, der Schweiz, Polen und weiteren Grenznachbarn.",
  ),
  "/statistics/market/marketing-eeg": netztransparenz(
    "Vermarktungsmengen der EEG-Direktvermarktung nach Handelsplatz (EPEX, EXAA) und Erzeugungsart (Wind, Solar) in MWh. Netztransparenz liefert die Werte unter market/marketing/; der Scheduler synchronisiert stündlich. Die Serien zeigen, wie geförderte EE-Einspeisung über Direktvermarkter gehandelt wird. Relevant für die Einordnung von EEG-Marktwerten und Handelsplatz-Anteilen.",
  ),
  "/statistics/market/gcc-ampel": netztransparenz(
    "GCC-Ampelsignal (Grid Control Cooperation) als codierter Zustandswert der netzübergreifenden Regelenergiekooperation. Die Serie market/gcc_traffic_light.json kommt von Netztransparenz und wird stündlich synchronisiert. Die Werte sind diskrete Signale, keine Leistungs- oder Preisangaben. Gibt einen schnellen Überblick über die Kooperation der europäischen Regelzonen.",
  ),
  "/statistics/market/aep-estimator": netztransparenz(
    "Betrieblicher AEP-Schätzer und Index Ausgleichsenergiepreis (ID-AEP) in EUR/MWh nebeneinander. Netztransparenz veröffentlicht aep_estimator.json und id_aep.json; stündliche Aktualisierung über den Netztransparenz-Scheduler. Der Schätzer liefert eine laufende Annäherung, der ID-AEP den offiziellen Index. Unterstützt Bilanzkreisverantwortliche bei der Kosteneinschätzung vor finaler Abrechnung.",
  ),
  "/statistics/market/voaa": netztransparenz(
    "Value of Avoided Activation (VoAA) qualitätsgesichert, positiv und negativ in EUR/MWh. Netztransparenz liefert voaa_positive.json und voaa_negative.json; stündlicher Sync. VoAA quantifiziert den Wert vermiedener Regelenergie-Aktivierung in der Bilanzierung. Die getrennten Vorzeichen spiegeln Über- und Unterdeckungssituationen wider.",
  ),
  "/statistics/market/electricity-price": entsoeBlob("market/prices/day_ahead.json"),
  "/statistics/market/imbalance-volume": entsoeBlob("market/balancing/imbalance_volumes.json"),
  "/statistics/market/imbalance-prices-clear": entsoe(
    "Imbalance-Preise Long und Short ohne Day-Ahead-Overlay (MoP 17.1.G).",
  ),
  "/statistics/market/activated-balancing-prices": entsoeBlob(
    "market/balancing/activated_balancing_energy_prices.json",
  ),
  "/statistics/market/aggregated-bids-afrr": entsoeBlob("market/aggregated_bids_afrr.json"),
  "/statistics/market/procured-reserves": entsoe(
    "Beschaffte Regelreserve FCR, aFRR und mFRR als Mengen (MoP 17.1.C).",
  ),
  "/statistics/market/reserve-fcr": entsoe(
    "Beschaffte FCR-Menge (MoP 17.1.C).",
  ),
  "/statistics/market/negative-price-hours": netztransparenz(
    "Zeiträume mit aufeinanderfolgenden Stunden negativem Day-Ahead-Spot — Schwellen ≥1 h, ≥3 h, ≥4 h und ≥6 h. Netztransparenz liefert negative_hours_*.json; stündlicher Abruf. Die Werte geben die Dauer negativer Preisphasen an, nicht den Preis selbst. Indikator für Überangebot und hohe EE-Einspeisung am Spotmarkt.",
  ),
  "/statistics/market/market-premium": netztransparenz(
    "Monatliche und jährliche EEG-Marktprämie in ct/kWh. Netztransparenz market_premium_monthly.json und market_premium_annual.json. Stündlicher Scheduler aktualisiert die Zeitreihen. Die Marktprämie ist zentraler Vergütungsbestandteil der EEG-Direktvermarktung neben der Einspeisevergütung.",
  ),
  "/statistics/market/day-ahead-renewables": entsoe(
    "Solar-, Wind- und Day-Ahead-Preis DE-LU im Vergleich (MoP 16.1.B und 12.1.D).",
  ),
  "/statistics/market/negative-redispatch": netztransparenz(
    "Redispatch-Arbeit in MWh nach Beginn der gemeldeten Maßnahme (Netztransparenz) und Day-Ahead-Preis in EUR/MWh (ENTSO-E). Gleichzeitig beginnende Maßnahmen werden summiert; kein kontinuierliches Leistungsprofil.",
  ),
  "/statistics/market/net-position": entsoe(
    "Handels-Nettoposition Day-Ahead {zone} (MoP 12.1.E).",
  ),
  "/statistics/market/reserve-fcr-price": entsoe(
    "FCR-Reservepreis (MoP 17.1.C).",
  ),
  "/statistics/market/price-import-fr": entsoe(
    "Physischer Import aus Frankreich und Day-Ahead-Preis DE-LU (MoP 12.1.G und 12.1.D).",
  ),
  "/statistics/market/rebap-imbalance": info(
    "reBAP qualitätsgesichert (Netztransparenz, EUR/MWh) und Systemimbalance-Volumen (ENTSO-E, MWh) in einer Grafik mit getrennten Achsen. Netztransparenz und ENTSO-E werden jeweils stündlich synchronisiert. Verbindet Ausgleichsenergiepreis und bilanzierte Mengenabweichung im DE-LU-Bilanzraum.",
    "Netztransparenz / ENTSO-E",
    SOURCE_NETZTRANSPARENZ_URL,
  ),
  "/statistics/market/imbalance-prices": entsoe(
    "Imbalance-Preise und Day-Ahead-Spotpreis DE-LU (MoP 17.1.G und 12.1.D).",
  ),
  "/statistics/market/reserves": entsoe(
    "Beschaffte Regelreserven FCR/aFRR/mFRR und FCR-Preis (MoP 17.1.C).",
  ),

  // — Erzeugung —
  "/statistics/generation/solar": entsoeBlob("generation/actual/B16.json"),
  "/statistics/generation/wind": entsoe(
    "Gemessene Wind Onshore und Offshore in DE-LU (MoP 16.1.B, PSR B18/B19).",
  ),
  "/statistics/generation/biomass": entsoeBlob("generation/actual/B01.json"),
  "/statistics/generation/lignite": entsoeBlob("generation/actual/B02.json"),
  "/statistics/generation/natural-gas": entsoeBlob("generation/actual/B04.json"),
  "/statistics/generation/hard-coal": entsoeBlob("generation/actual/B05.json"),
  "/statistics/generation/run-of-river": entsoeBlob("generation/actual/B11.json"),
  "/statistics/generation/other-renewables": entsoeBlob("generation/actual/B15.json"),
  "/statistics/generation/waste": entsoeBlob("generation/actual/B17.json"),
  "/statistics/generation/nuclear": entsoeBlob(
    "generation/actual/B14.json",
    "Historisch bis zum Atomausstieg; neuere Werte bei null.",
  ),
  "/statistics/generation/pumped-storage-consumption": entsoeBlob(
    "generation/consumption/hydro_pumped_storage.json",
  ),
  "/statistics/generation/psr-b03": entsoeBlob("generation/actual/B03.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b06": entsoeBlob("generation/actual/B06.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b07": entsoeBlob("generation/actual/B07.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b08": entsoeBlob("generation/actual/B08.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b09": entsoeBlob("generation/actual/B09.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b10": entsoeBlob("generation/actual/B10.json"),
  "/statistics/generation/psr-b12": entsoeBlob("generation/actual/B12.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b13": entsoeBlob("generation/actual/B13.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/psr-b20": entsoeBlob("generation/actual/B20.json", NEAR_ZERO_HINT.trim()),
  "/statistics/generation/installed-capacity": entsoe(
    "Installierte Erzeugungsleistung je Produktionstyp B01–B20 (MoP 14.1.A).",
  ),
  "/statistics/generation/installed-power-frh": fraunhofer(
    "Technologieaggregierte installierte Leistung in MW aus Fraunhofer ISE (generation/installed_power/), stündlich synchronisiert. Enthalten sind unter anderem Biomasse, Kernenergie, Solar AC/DC, Wind Onshore/Offshore sowie konventionelle Träger. Fraunhofer nutzt SMARD-kompatible Spalten und liefert feinere Technologieaufteilung als die ENTSO-E-Kapazitätsreihen. Geeignet zur Beobachtung des Anlagenparks im Zeitverlauf.",
  ),
  "/statistics/generation/forecast-solar-entsoe": entsoe(
    "Solar-Prognosen Day-Ahead und Intraday (MoP 14.1.D).",
  ),
  "/statistics/generation/forecast-wind-entsoe": entsoe(
    "Wind-Prognosen Onshore/Offshore Day-Ahead und Intraday (MoP 14.1.D).",
  ),
  "/statistics/generation/forecast-total-entsoe": entsoeBlob(
    "generation/forecast/total_day_ahead.json",
  ),
  "/statistics/generation/forecast-tso-solar": netztransparenz(
    "Kurzfristige Solar-Einspeiseprognose der vier deutschen Übertragungsnetzbetreiber aus Netztransparenz (generation/forecast/tso/solar.json). Der Netztransparenz-Scheduler synchronisiert die Serie stündlich; die Prognose wird im Tagesverlauf mehrfach aktualisiert. Sie liegt näher am Echtzeitbetrieb als ENTSO-E Day-Ahead-Prognosen und unterstützt die netzseitige Einspeiseplanung.",
  ),
  "/statistics/generation/forecast-tso-wind": netztransparenz(
    "Kurzfristige Wind-Einspeiseprognose der Übertragungsnetzbetreiber aus Netztransparenz (generation/forecast/tso/wind.json), stündlich synchronisiert. Die ÜNB-Prognose wird im Laufe des Tages fortgeschrieben und dient der kurzfristigen Netzführung. Im Vergleich zu ENTSO-E Day-Ahead-Werten spiegelt sie die aktuellere Windvorhersage der Betreiber wider.",
  ),
  "/statistics/generation/tso-online-solar": netztransparenz(
    "Online-Hochrechnung der Solar-Einspeisung durch die Übertragungsnetzbetreiber (grid/forecast_online/solar.json und solar_detailed.json) in MW. Netztransparenz liefert die Echtzeit-Schätzung; der Scheduler synchronisiert stündlich. Die Hochrechnung schätzt die aktuelle PV-Leistung zwischen offiziellen Ist-Meldungen. Nützlich für den Tagesverlauf und den Vergleich mit ENTSO-E-Istwerten.",
  ),
  "/statistics/generation/tso-online-wind": netztransparenz(
    "Online-Hochrechnung der Wind-Einspeisung durch die Übertragungsnetzbetreiber aus Netztransparenz (grid/forecast_online/wind.json, wind_onshore.json, wind_offshore.json) in MW. Stündliche Synchronisation über den Netztransparenz-Scheduler. Die Schätzung bildet die gegenwärtige Windleistung ab, bevor stündliche ENTSO-E-Istmeldungen vorliegen. Onshore und Offshore können getrennt betrachtet werden.",
  ),
  "/statistics/generation/renewables-traffic-light": fraunhofer(
    "EE-Ampel von Fraunhofer ISE: codiertes Ampelsignal (generation/shares/traffic_light_signal.json) und zugehöriger Erneuerbare-Anteil in Prozent (traffic_light_share.json). Fraunhofer synchronisiert die Serien stündlich. Das Signal färbt sich nach dem aktuellen Ökostromanteil — grün bei hohem, rot bei niedrigem EE-Anteil. Schneller visueller Indikator für die Stromsystem-Situation.",
  ),
  "/statistics/generation/renewables-share-forecast": fraunhofer(
    "Prognostizierte Erneuerbare-Anteile am Strommix aus Fraunhofer ISE (generation/shares/*_forecast.json) in Prozent, stündlich synchronisiert. Enthalten sind Gesamt-EE, Solar, Wind Onshore und Wind Offshore als Vorausschau. Die Werte basieren auf Fraunhofers Prognosemodell und ergänzen die gemessenen Ist-Anteile. Hilfreich zur Einordnung erwarteter EE-Phasen am Folgetag.",
  ),
  "/statistics/generation/renewables-share-daily-average": fraunhofer(
    "Tagesmittelwerte der Erneuerbare-Anteile am Strommix aus Fraunhofer ISE (generation/shares/*_daily_avg.json) in Prozent. Fraunhofer schreibt die aggregierten Tageswerte stündlich fort. Solar, Wind Onshore, Wind Offshore und Gesamt-EE erscheinen als geglättete Kurven ohne stündliches Rauschen. Geeignet für Wochen- und Monatsvergleiche des Ökostromanteils.",
  ),
  "/statistics/generation/renewables-share-live": fraunhofer(
    "Aktuelle Anteile von Solar, Wind Onshore und Wind Offshore am Strommix in Prozent (Fraunhofer ISE generation/shares/). Stündliche Auflösung, synchronisiert über den Fraunhofer-Scheduler. Die drei Kurven zeigen den stündlichen Beitrag der wichtigsten Erneuerbaren am Gesamtstrommix. Basis für die Beobachtung von EE-Phasen und Dunkelflauten im Tagesverlauf.",
  ),
  "/statistics/generation/hydro-reservoir-level": entsoeBlob("environment/water_reservoir_hydro_storage.json"),
  "/statistics/generation/solar-forecast-vs-actual": entsoe(
    "Solar Day-Ahead-Prognose vs. Ist-Erzeugung (MoP 14.1.D und 16.1.B).",
  ),
  "/statistics/generation/wind-forecast-vs-actual": entsoe(
    "Wind Day-Ahead-Prognose vs. Ist Onshore/Offshore (MoP 14.1.D und 16.1.B).",
  ),
  "/statistics/generation/forecast-deviation": entsoe(
    "Prognoseabweichung Solar, Wind und EE gesamt (MoP 14.1.D vs. 16.1.B).",
  ),
  "/statistics/generation/generation-forecasts-compared": entsoe(
    "Day-Ahead-Erzeugungsprognosen Wind, Solar und Gesamt (MoP 14.1.D/14.1.C).",
  ),
  "/statistics/generation/public-vs-total-solar": entsoe(
    "Solar Ist und Day-Ahead-Prognose im Vergleich (MoP 16.1.B und 14.1.D).",
  ),
  "/statistics/generation/mix": entsoe(
    "Ist-Erzeugung der wichtigsten Energieträger im Mix (MoP 16.1.B).",
  ),
  "/statistics/generation/pumped-storage": entsoe(
    "Pumpspeicher-Erzeugung und Verbrauch (MoP 16.1.B).",
  ),
  "/statistics/generation/battery-storage": fraunhofer(
    "Entwicklung der installierten Batteriespeicher-Leistung in MW aus Fraunhofer ISE (generation/installed_power/battery_storage_power.json). Fraunhofer synchronisiert die Serie stündlich. Die Kurve dokumentiert das Wachstum stationärer Stromspeicher in Deutschland — relevant für Netzstabilität, Eigenverbrauch und Regelenergie. Ergänzt ENTSO-E-Erzeugungsdaten um die Kapazitätsseite des Speicherausbaus.",
  ),
  "/statistics/generation/per-plant": entsoe(
    "Ist-Erzeugung einzelner Kraftwerke (MoP 16.1.A, Per-Plant).",
  ),
  "/statistics/generation/production-outages": entsoeBlob("generation/outages/production_units.json"),
  "/statistics/generation/outages-generation-units": entsoeBlob(
    "generation/outages/generation_units.json",
  ),
  "/statistics/generation/outages-withdrawn": entsoeBlob(
    "generation/outages/withdrawn_generation_units.json",
  ),
  "/statistics/generation": info(
    "Übersicht aller Erzeugungs-Statistiken für DE-LU: Einzelzeitreihen nach Energieträger (Basics), installierte Leistung, Prognosen und kombinierte Auswertungen (Advanced). In der Sidebar wählst du Solar, Wind, Kohle, Gas, EE-Anteile, Pumpspeicher oder Kraftwerksausfälle — dieselbe Datenbasis wie Analytics und Karte. Quellen: ENTSO-E, Fraunhofer ISE und Netztransparenz, überwiegend stündlich synchronisiert.",
    "Energy Monitor",
  ),
  "/statistics/feed-in": info(
    "Übersicht zu Einspeisungs-Statistiken erneuerbarer Energien in Deutschland. Die Detailseiten zu Solar-, Wind- und EE-Einspeisung sind unter Erzeugung und Markt eingeordnet — hier findest du den Einstieg zur gesamten Statistik-Navigation. Datenquellen: ENTSO-E für gemessene Einspeisung (PSR B16, B18, B19), Fraunhofer ISE für EE-Anteile und Netztransparenz für ÜNB-Prognosen und Online-Hochrechnungen.",
    "Energy Monitor",
  ),

  // — Verbrauch —
  "/statistics/consumption/actual-load": entsoeBlob("load/actual_total_load.json"),
  "/statistics/consumption/load-forecasts-all": entsoe(
    "Lastprognosen Day-Ahead, Woche, Monat und Jahr (MoP 6.1.B–E).",
  ),
  "/statistics/consumption/grid-load": fraunhofer(
    "Öffentliche Netzlast für Deutschland in MW aus Fraunhofer ISE load/grid_load.json, stündlich synchronisiert. Fraunhofer bildet die am Netz sichtbare Last ab — ohne nicht öffentlich gemeldeten PV-Eigenverbrauch hinter dem Zähler. Die Serie ergänzt die ENTSO-E Ist-Last um eine konsistente Fraunhofer-Definition der Verbrauchssicht. Relevant für Vergleiche mit Residuallast und EE-Anteil an der Last aus derselben Datenquelle.",
  ),
  "/statistics/consumption/residual-load": fraunhofer(
    "Residuallast in MW: Last minus erneuerbare Erzeugung, öffentlich sichtbar (generation/public_power/residual_load.json) und gesamt inklusive Eigenverbrauch (generation/total_power/residual_load.json) aus Fraunhofer ISE. Fraunhofer synchronisiert beide Varianten stündlich. Hohe Residuallast bedeutet hohen Bedarf an konventioneller oder importierter Erzeugung — niedrige Werte deuten auf EE-Überdeckung hin. Zentraler Indikator für Dunkelflauten und konventionellen Restbedarf.",
  ),
  "/statistics/consumption/load-incl-self-consumption": fraunhofer(
    "Gesamtstromlast inklusive PV-Eigenverbrauch in MW aus Fraunhofer ISE generation/total_power/load_incl_self-consumption.json, stündlich synchronisiert. Diese Fraunhofer-Definition erfasst auch selbst erzeugten und direkt verbrauchten Solarstrom, der in der ENTSO-E Ist-Last nicht erscheint. Die Zeitreihe liegt typischerweise über der öffentlichen Netzlast. Hilfreich zur Einordnung des tatsächlichen Gesamtstrombedarfs inklusive Dezentralerzeugung.",
  ),
  "/statistics/consumption/renewables-share-of-load": fraunhofer(
    "Anteil erneuerbarer Erzeugung an der Stromlast in Prozent — öffentlich sichtbar (generation/public_power/renewable_share_of_load.json) und gesamt inklusive Eigenverbrauch (generation/total_power/renewable_share_of_load.json) aus Fraunhofer ISE. Stündliche Auflösung über den Fraunhofer-Scheduler. Der EE-Anteil an der Last unterscheidet sich vom EE-Anteil am Erzeugungsmix, weil Last und Erzeugung zeitlich auseinanderlaufen können. Schneller Indikator für Ökostromdeckung des Verbrauchs.",
  ),
  "/statistics/consumption": entsoe(
    "Day-Ahead-Lastprognose und Ist-Last DE-LU (MoP 6.1.B und 6.1.A).",
  ),
  "/statistics/consumption/load-forecasts-and-actual": entsoe(
    "Lastprognose Day-Ahead und Woche vs. Ist-Last (MoP 6.1.B/C und 6.1.A).",
  ),

  // — International —
  "/statistics/international": info(
    "Übersicht aller International-Statistiken für DE-LU: physische Grenzflüsse, kommerzieller Handel (CBET), Day-Ahead-Handelsprogramme, NTC- und angebotene Kapazitäten sowie Leitungsausfälle an Nachbargrenzen. In der Sidebar wählst du Einzelserien und kombinierte Auswertungen — dieselbe Datenbasis wie Analytics und Karte. Quellen: ENTSO-E für Kapazitäten, Flüsse und Handelsprogramme; Fraunhofer ISE für CBET; überwiegend stündlich synchronisiert.",
    "ENTSO-E / Fraunhofer ISE",
    SOURCE_ENTSOE_URL,
  ),
  "/statistics/international/cbet": fraunhofer(
    "Nettosaldo des kommerziellen grenzüberschreitenden Stromhandels je Nachbarland in GW aus Fraunhofer ISE (international/cbet/*.json). Negative Werte bedeuten Nettoimport nach Deutschland, positive Nettoexport; cbet_total.json fasst alle Grenzen zusammen. Fraunhofer synchronisiert die CBET-Zeitreihen stündlich. Ermöglicht die Einordnung bilateraler Handelsbilanzen unabhängig von physischen Übertragungsflüssen.",
  ),
  "/statistics/international/scheduled-imports": entsoe(
    "Geplanter Day-Ahead-Import je Nachbarzone (MoP 12.1.F).",
  ),
  "/statistics/international/scheduled-exports": entsoe(
    "Geplanter Day-Ahead-Export je Nachbarzone (MoP 12.1.F).",
  ),
  "/statistics/international/transmission-outages": entsoe(
    "Leitungsausfälle an Nachbargrenzen (MoP 13.1.A).",
  ),
  "/statistics/international/scheduled-vs-physical": entsoe(
    "Geplanter vs. physischer Import aus Österreich (MoP 12.1.F und 12.1.G).",
  ),
  "/statistics/international/ntc-day-ahead": entsoe(
    "Netto-Übertragungskapazität Day-Ahead je Nachbar (MoP 11.1).",
  ),
  "/statistics/international/ntc-week-ahead": entsoe(
    "NTC Wochen-voraus je Nachbarzone (MoP 11.1).",
  ),
  "/statistics/international/ntc-month-ahead": entsoe(
    "NTC Monats-voraus je Nachbarzone (MoP 11.1).",
  ),
  "/statistics/international/ntc-year-ahead": entsoe(
    "NTC Jahres-voraus je Nachbarzone (MoP 11.1).",
  ),
  "/statistics/international/offered-capacity-day-ahead": entsoe(
    "Angebotene Grenzkapazität Day-Ahead (MoP 11.1).",
  ),
  "/statistics/international/offered-capacity-intraday": entsoe(
    "Angebotene Grenzkapazität Intraday (MoP 11.1).",
  ),
  "/statistics/international/border-flows": entsoe(
    "Physische Export- und Importflüsse zu FR, AT und CH (MoP 12.1.G).",
  ),
  "/europe-flows": entsoe(
    "Physische Grenzflüsse zwischen europäischen Strombörsenzonen (MoP 12.1.G).",
  ),
  "/statistics/international/flows/total": entsoeBlob("international/total_physical_flows.json"),
  "/statistics/international/flows/border": entsoe(
    "Physische Stromflüsse an einer Grenze zwischen zwei Strombörsenzonen (MoP 12.1.G).",
  ),

  // — Netz —
  "/statistics/grid": info(
    "Übersicht aller Netz-Statistiken für Deutschland: NRV- und RZ-Salden, aktivierte Regelenergie (PRL, aFRR, mFRR), Kapazitätsreserve, Redispatch und Offshore-Netzausfälle. In der Sidebar wählst du Einzelserien oder kombinierte Auswertungen — dieselbe Datenbasis wie Analytics und Karte. Quellen: Netztransparenz, Fraunhofer ISE, SMARD und ENTSO-E, überwiegend stündlich synchronisiert.",
    "Energy Monitor",
  ),
  "/statistics/grid/nrv-saldo": netztransparenz(
    "Minütlicher Netto-Regelenergiebilanz-Saldo (NRV) für Deutschland in MW aus Netztransparenz grid/nrv_saldo_minutely.json. Die einminütige Auflösung bildet die laufende Regelzonenbilanz feiner ab als stündliche Aggregatwerte. Der Netztransparenz-Scheduler schreibt die Serie stündlich fort. Der NRV-Saldo ist ein zentraler Indikator dafür, ob das Netz Leistung nachregeln muss und in welche Richtung.",
  ),
  "/statistics/grid/nrv-saldo-comparison": netztransparenz(
    "Dreifachvergleich des NRV-Saldos für Deutschland in MW: minütlich (grid/nrv_saldo_minutely.json), betrieblich (grid/nrv_saldo_operational.json) und qualitätsgesichert (grid/nrv_saldo_quality_assured.json). Alle drei Varianten stammen von Netztransparenz und werden stündlich synchronisiert. Betriebliche Werte liegen früher vor; qualitätsgesicherte Werte durchlaufen eine Nachbearbeitung. Die Gegenüberstellung zeigt, wie sich NRV-Meldungen zwischen Echtzeitbetrieb und finaler Bilanz unterscheiden.",
  ),
  "/statistics/grid/nrv-difference": netztransparenz(
    "NRV-Differenz für die Regelzone Deutschland in MW — getrennt nach positiver (grid/nrv_difference_germany_positive.json) und negativer Richtung (grid/nrv_difference_germany_negative.json). Netztransparenz liefert beide Serien; der Scheduler aktualisiert sie stündlich. Positive Differenzen spiegeln eine Richtung der Regelzonenabweichung wider, negative die entgegengesetzte. Die Seite ergänzt den aggregierten NRV-Saldo um die aufgespaltene Imbalance-Richtung.",
  ),
  "/statistics/grid/control-area-balances": netztransparenz(
    "Regelzonensaldo je deutschem Übertragungsnetzbetreiber in MW: 50Hertz, Amprion, TenneT und TransnetBW (grid/rz_saldo_*.json). Netztransparenz veröffentlicht die vier RZ-Salden getrennt; der Scheduler synchronisiert stündlich. Jede Kurve zeigt die bilaterale Regelenergiebilanz innerhalb der jeweiligen Regelzone. Der Vergleich macht sichtbar, welcher ÜNB zur Gesamt-NRV beiträgt und ob Salden zwischen den Regelzonen auseinanderlaufen.",
  ),
  "/statistics/grid/prl": netztransparenz(
    "Aktivierte Primärregelleistung (PRL/FCR) für Deutschland in MW — positiv und negativ (grid/prl_germany_positive.json, grid/prl_germany_negative.json). Netztransparenz liefert die Abrufmengen der Primärregelung zur Frequenzstabilisierung im Verbundnetz. Stündliche Aktualisierung über den Netztransparenz-Scheduler. Die getrennten Vorzeichen zeigen, ob PRL zur Erhöhung oder Senkung der Einspeisung aktiviert wurde.",
  ),
  "/statistics/grid/activated-balancing-energy": netztransparenz(
    "Aktivierte automatische (aFRR) und manuelle (mFRR) Sekundär- und Tertiärregelenergie für Deutschland in MWh — positiv und negativ (grid/activated_afrr*.json, grid/activated_mfrr*.json). Netztransparenz erfasst die Abrufmengen aus dem NrvSaldo/AktivierteSRL- und AktivierteMRL-Kontext. Der Scheduler synchronisiert alle vier Serien stündlich. Die Übersicht zeigt den tatsächlichen Regelenergieeinsatz nach Produkt und Richtung ohne zusätzlichen Erzeugungskontext.",
  ),
  "/statistics/grid/mfrr-satisfied": netztransparenz(
    "Erfüllte Nachfrage nach manueller Regelreserve (mFRR) in MW — positiv und negativ (grid/mfrr_satisfied_demand_positive.json, grid/mfrr_satisfied_demand_negative.json). Netztransparenz veröffentlicht, welcher Anteil der angeforderten mFRR-Leistung tatsächlich gedeckt wurde. Stündlicher Sync über den Netztransparenz-Scheduler. Die Serie unterscheidet sich von den reinen Aktivierungsmengen: Sie zeigt die Bedarfsdeckung, nicht nur den Abruf.",
  ),
  "/statistics/grid/afrr-mfrr-optimization": netztransparenz(
    "Optimierte Fahrpläne für Sekundärreserve (SRL/aFRR) und Tertiärreserve (MRL/mFRR) in MW — jeweils positiv und negativ (grid/srl_optimization_germany_*.json, grid/mrl_optimization_germany_*.json). Netztransparenz liefert die geplanten Abrufe aus der Regelreserve-Optimierung vor der Aktivierung. Der Scheduler aktualisiert die Serien stündlich. Im Unterschied zu den aktivierten Mengen zeigt diese Seite die optimierten Soll-Fahrpläne der ÜNB.",
  ),
  "/statistics/grid/mol-deviations": netztransparenz(
    "Indikator gemeldeter MOL-Abweichungen: 1 bei mindestens einem markierten Grund, sonst 0. mFRR viertelstündlich, aFRR zum Beginn der Maßnahme. Keine Leistungsangabe in MW.",
  ),
  "/statistics/grid/redispatch-volume": netztransparenz(
    "Gemeldete Redispatch-Arbeit in MWh. Die gesamte Arbeit jeder Maßnahme wird ihrem Beginn zugeordnet; gleichzeitig beginnende Maßnahmen werden summiert. Das ist kein zeitaufgelöstes Leistungsprofil. Quelle: Netztransparenz, stündlicher Abruf.",
  ),
  "/statistics/grid/redispatch-events": netztransparenz(
    "Gemeldete Redispatch-Arbeit in MWh, summiert über Maßnahmen mit demselben Beginn. Die Gesamtarbeit wird am Beginn des Ereignisses gezeigt, nicht über dessen Laufzeit verteilt. Quelle: Netztransparenz.",
  ),
  "/statistics/grid/offshore-outages": entsoeBlob("grid/offshore_grid_outages.json"),
  "/statistics/grid/capacity-reserve": netztransparenz(
    "Aktivierte Kapazitätsreserve in Deutschland in MW aus Netztransparenz grid/capacity_reserve.json. Die Serie zeigt, welche Reservekraftwerksleistung zur Versorgungssicherheit abgerufen wurde. Stündliche Aktualisierung über den Netztransparenz-Scheduler. Die Kapazitätsreserve unterscheidet sich von Regelenergie: Sie dient der Sicherstellung verfügbarer Erzeugungskapazität, nicht der Frequenz- oder Bilanzregelung im Minutentakt.",
  ),
  "/statistics/grid/balancing-energy": netztransparenz(
    "Aktivierte aFRR- und mFRR-Mengen positiv (grid/activated_afrr.json, grid/activated_mfrr.json) zusammen mit gemessener PV-Erzeugung (ENTSO-E generation/actual/B16.json) in MW auf getrennten Achsen. Netztransparenz liefert die Regelenergie-Abrufe, ENTSO-E die Solar-Istwerte; beide Scheduler synchronisieren stündlich. Die Gegenüberstellung macht den Zusammenhang zwischen hoher Solareinspeisung und Regelenergiebedarf bei Prognosefehlern sichtbar. Unterscheidet sich von der reinen Aktivierungsseite durch den PV-Kontext und die MW-Einheit.",
  ),
};

/** Explizite Blob-Einträge (Vorrang vor Mustern). */
const CATALOG_ENTRY_OVERRIDES: Record<string, DataSourceInfo> = {
  "lokal/nrv-minute.json": {
    source: "Netztransparenz · deutsche Übertragungsnetzbetreiber",
    sourceUrl: "https://www.netztransparenz.de/de-de/regelenergie/nrv-und-rz-saldo/nrv-saldo-minute",
    description: "Betrieblicher NRV-Saldo in MW mit nativer Auflösung von einer Minute. Offizielle historische Netztransparenz-Exporte für die Messzeiträume; fehlende Minuten bleiben Lücken. Keine Interpolation und kein Ersatz durch Viertelstundenwerte. Für ältere Vergleichsmonate können Daten vollständig fehlen.",
  },
  "market/intraday_continuous.json": info(
    "Derzeit keine verifizierte Intraday-Datenquelle verfügbar.",
    "Keine verifizierte Quelle",
  ),
  "grid/redispatch/events_energy_mwh.json": netztransparenz("Gesamte Arbeit gemeldeter Redispatch-Maßnahmen in MWh, summiert nach Beginn."),
  "market/prices/rebap.json": netztransparenz("reBAP bei Unterdeckung (qualitätsgesichert)."),
};

function resolveCatalogInfoByPattern(blobPath: string): DataSourceInfo | undefined {
  const meta = lookupEntsoeSeriesMeta(blobPath);
  if (meta) return entsoe(meta.descriptionDe);

  if (blobPath === "load/grid_load.json") {
    return fraunhofer("Netzlast / alternative Lastdarstellung (Fraunhofer).");
  }
  if (blobPath.startsWith("generation/forecast/tso/")) {
    return netztransparenz("Kurzfristige Einspeiseprognose der Übertragungsnetzbetreiber.");
  }
  if (blobPath.startsWith("generation/online/")) {
    return netztransparenz("Online-Hochrechnung der Einspeisung (Echtzeit-Schätzung).");
  }
  if (blobPath.startsWith("generation/public_power/")) {
    return fraunhofer("Öffentlich sichtbare Erzeugung (ohne nicht sichtbaren Eigenverbrauch).");
  }
  if (blobPath.startsWith("generation/total_power/")) {
    return fraunhofer("Gesamterzeugung inkl. nicht öffentlich sichtbarem Eigenverbrauch.");
  }
  if (blobPath.startsWith("international/cbet/")) {
    return fraunhofer("Kommerzieller Grenzstromhandel (CBET) — Nettosaldo je Nachbar.");
  }

  const neighborDa = blobPath.match(/^market\/prices\/neighbors\/([a-z0-9_]+)\.json$/);
  if (neighborDa) {
    const zone = neighborDa[1] === "average" ? "Nachbarzonen (Mittel)" : neighborDa[1]!.toUpperCase();
    return smard(`Day-Ahead-Marktpreis der Zone ${zone} (stündlich, SMARD).`);
  }

  if (blobPath === "grid/capacity_reserve.json") {
    return netztransparenz("Aktivierte Kapazitätsreserve in Deutschland (MW).");
  }
  if (blobPath === "grid/redispatch/events_energy_mwh.json") {
    return netztransparenz(
      "Einzelne Redispatch-Maßnahmen mit elektrischer Arbeit je Ereignis (MWh).",
    );
  }
  if (blobPath === "grid/redispatch/events_detail.json") {
    return netztransparenz(
      "Einzelne Redispatch-Maßnahmen mit Anlagenname, Richtung und Leistung — Grundlage für die Redispatch-Karte.",
    );
  }
  if (blobPath.startsWith("grid/forecast_online/")) {
    const kind = blobPath.replace("grid/forecast_online/", "").replace(".json", "");
    const labels: Record<string, string> = {
      solar: "Solar",
      solar_detailed: "Solar (detailliert)",
      wind: "Wind gesamt",
      wind_onshore: "Wind Onshore",
      wind_offshore: "Wind Offshore",
    };
    return netztransparenz(
      `Online-Hochrechnung der ${labels[kind] ?? kind}-Einspeisung (Echtzeit-Schätzung der ÜNB).`,
    );
  }
  if (blobPath.startsWith("grid/rz_saldo_")) {
    const tso = blobPath.replace("grid/rz_saldo_", "").replace(".json", "");
    const tsoLabel: Record<string, string> = {
      "50hertz": "50Hertz",
      amprion: "Amprion",
      tennet: "TenneT",
      transnetbw: "TransnetBW",
    };
    return netztransparenz(
      `Regelzonensaldo des Übertragungsnetzbetreibers ${tsoLabel[tso] ?? tso} (MW).`,
    );
  }
  if (blobPath.match(/^grid\/prl_germany_(positive|negative)\.json$/)) {
    const dir = blobPath.includes("positive") ? "positive" : "negative";
    return netztransparenz(`Primärregelleistung Deutschland (${dir}, MW).`);
  }
  if (blobPath.match(/^grid\/(srl|mrl)_optimization_germany_(positive|negative)\.json$/)) {
    const prod = blobPath.includes("srl") ? "Sekundärreserve (SRL)" : "Tertiärreserve (MRL)";
    return netztransparenz(`Optimierte ${prod}-Fahrpläne Deutschland (MW).`);
  }
  if (blobPath === "grid/mol_deviations_afrr.json") {
    return netztransparenz("Merit-Order-Listen-Abweichungen der automatischen Sekundärregelung (aFRR).");
  }
  if (blobPath === "grid/mol_deviations_mfrr.json") {
    return netztransparenz("Merit-Order-Listen-Abweichungen der manuellen Regelreserve (mFRR).");
  }
  if (blobPath.match(/^grid\/mfrr_satisfied_demand_(positive|negative)\.json$/)) {
    const dir = blobPath.includes("positive") ? "positive" : "negative";
    return netztransparenz(`Erfüllte mFRR-Nachfrage Deutschland (${dir}, MW).`);
  }

  if (blobPath === "market/gcc_traffic_light.json") {
    return netztransparenz("GCC-Ampelsignal (codierter Zustand der Netzsituation).");
  }
  if (blobPath === "market/market_premium_monthly.json") {
    return netztransparenz("Monatliche Marktprämie für EEG-Anlagen (ct/kWh).");
  }
  if (blobPath === "market/market_premium_annual.json") {
    return netztransparenz("Jährliche Marktprämie für EEG-Anlagen (ct/kWh).");
  }
  if (blobPath === "market/marketing/epex.json") {
    return netztransparenz("EEG-Vermarktungsmenge über EPEX Spot (MWh).");
  }
  if (blobPath === "market/marketing/exaa.json") {
    return netztransparenz("EEG-Vermarktungsmenge über EXAA (MWh).");
  }
  if (blobPath === "market/marketing/wind.json") {
    return netztransparenz("EEG-Direktvermarktungsmenge Wind (MWh).");
  }
  if (blobPath === "market/marketing/solar.json") {
    return netztransparenz("EEG-Direktvermarktungsmenge Solar/PV (MWh).");
  }
  if (blobPath === "market/prices/aep_estimator.json") {
    return netztransparenz("Betrieblicher Schätzer des Ausgleichsenergiepreises (AEP, EUR/MWh).");
  }
  if (blobPath === "market/prices/id_aep.json") {
    return netztransparenz("Index des Ausgleichsenergiepreises (ID-AEP, EUR/MWh).");
  }
  if (blobPath === "market/prices/spot_price_ct_per_kwh.json") {
    return netztransparenz("Spotmarktpreis in Cent pro Kilowattstunde (ct/kWh).");
  }
  if (blobPath === "market/prices/rebap_over.json") {
    return netztransparenz("reBAP bei Überdeckung (qualitätsgesichert, EUR/MWh).");
  }
  if (blobPath === "market/prices/voaa_positive.json") {
    return netztransparenz("Value of Avoided Activation (VoAA), positiv (EUR/MWh).");
  }
  if (blobPath === "market/prices/voaa_negative.json") {
    return netztransparenz("Value of Avoided Activation (VoAA), negativ (EUR/MWh).");
  }
  if (blobPath.match(/^market\/prices\/negative_hours_\d+h\.json$/)) {
    const h = blobPath.match(/(\d+)h/)?.[1] ?? "?";
    return netztransparenz(
      `Zeiträume mit mindestens ${h} aufeinanderfolgenden Stunden negativem Day-Ahead-Preis.`,
    );
  }

  if (blobPath.startsWith("generation/shares/")) {
    const name = blobPath.split("/").pop()?.replace(".json", "") ?? "";
    return fraunhofer(
      `Anteil oder Signal „${name.replace(/_/g, " ")}“ am Strommix bzw. an der Last (Fraunhofer).`,
    );
  }
  if (blobPath.startsWith("load/load_forecast_")) {
    const kind = blobPath.replace("load/load_forecast_", "").replace(".json", "");
    const labels: Record<string, string> = {
      day_ahead: "Day-Ahead",
      week_ahead: "Wochen-voraus",
      month_ahead: "Monats-voraus",
      year_ahead: "Jahres-voraus",
    };
    return entsoe(`Lastprognose ${labels[kind] ?? kind} für DE-LU (MW).`);
  }
  if (blobPath.startsWith("generation/installed_power/")) {
    const tech = blobPath.split("/").pop()?.replace(".json", "").replace(/_/g, " ") ?? "";
    return fraunhofer(`Installierte Leistung: ${tech} (aggregiert, MW).`);
  }

  if (blobPath.startsWith("grid/nrv")) {
    const tail = blobPath.replace("grid/nrv_", "").replace(".json", "");
    const labels: Record<string, string> = {
      saldo_minutely: "minütlicher NRV-Saldo",
      saldo_operational: "betrieblicher NRV-Saldo",
      saldo_quality: "qualitätsgesicherter NRV-Saldo",
      difference_positive: "positive NRV-Differenz",
      difference_negative: "negative NRV-Differenz",
    };
    return netztransparenz(
      `Netto-Regelenergiebilanz: ${labels[tail] ?? tail.replace(/_/g, " ")} in Deutschland (MW).`,
    );
  }
  if (blobPath.startsWith("grid/activated_")) {
    const kind = blobPath.includes("afrr") ? "aFRR" : blobPath.includes("mfrr") ? "mFRR" : "Regelenergie";
    return netztransparenz(`Aktivierte ${kind}-Menge in Deutschland (MW).`);
  }
  if (blobPath.startsWith("grid/redispatch")) {
    return blobPath.includes("events")
      ? netztransparenz("Redispatch-Ereignisse mit elektrischer Arbeit (MWh).")
      : smard("Aggregiertes Redispatch-Volumen zur Engpassbehebung (MWh).");
  }
  if (blobPath.startsWith("grid/")) {
    return info(
      "Netz- und Regelenergiedaten aus dem Storage (Netztransparenz, SMARD oder ENTSO-E je nach Serie).",
      "Netztransparenz / SMARD / ENTSO-E",
    );
  }
  if (blobPath.startsWith("market/balancing/")) {
    return entsoe("Bilanzierungs- und Regelreserve-Marktdaten für DE-LU (ENTSO-E).");
  }
  if (blobPath.startsWith("market/")) {
    return info(
      "Marktdaten (Preise, Bilanzierung, Vermarktung) für DE-LU.",
      "ENTSO-E / Netztransparenz / SMARD",
    );
  }
  if (blobPath.startsWith("generation/")) {
    return entsoe("Erzeugungs-Zeitreihe für DE-LU.");
  }
  if (blobPath.startsWith("load/")) {
    return entsoe("Last-Zeitreihe für DE-LU.");
  }
  if (blobPath.startsWith("international/")) {
    return entsoe("Grenzüberschreitende Stromdaten für DE-LU.");
  }

  return undefined;
}

/** Vorberechnete Katalog-Map für alle Analytics-Einträge. */
const _catalogByBlob = new Map<string, DataSourceInfo>();

for (const entry of ENTSOE_CATALOG) {
  const fromOverride = CATALOG_ENTRY_OVERRIDES[entry.blobPath];
  const resolved = fromOverride ?? resolveCatalogInfoByPattern(entry.blobPath);
  if (resolved) _catalogByBlob.set(entry.blobPath, resolved);
}

export const CATALOG_ENTRY_INFO: Readonly<Record<string, DataSourceInfo>> = Object.freeze(
  Object.fromEntries(_catalogByBlob),
);

const DE_LU_ONLY_SOURCES = new Set<string>([
  SOURCE_FRAUNHOFER,
  SOURCE_SMARD,
  SOURCE_NETZTRANSPARENZ,
]);

function entsoeSourceForZone(
  de: DataSourceInfo | undefined,
  zone: string,
): Pick<DataSourceInfo, "source" | "sourceUrl"> {
  const fallback = { source: SOURCE_ENTSOE, sourceUrl: SOURCE_ENTSOE_URL };
  if (!de) return fallback;
  if (zone !== DEFAULT_ZONE && DE_LU_ONLY_SOURCES.has(de.source)) return fallback;
  return { source: de.source, sourceUrl: de.sourceUrl };
}

export function getStatPageInfo(
  href: string,
  locale: SupportedLocale = "de",
  zone: string = DEFAULT_ZONE,
): DataSourceInfo | undefined {
  const de = getStatPageInfoDe(href);
  const i18nPage = localizedStatPage(href, locale, zone);

  if (!de && !i18nPage.description) return undefined;

  const legacyLocalized =
    de && locale === "de" && zone === DEFAULT_ZONE
      ? de
      : de
        ? locale === "de"
          ? applyZoneToLegacyDescription(de, zone)
          : localizeDataSourceInfo(de, locale, zone)
        : undefined;

  const description =
    i18nPage.description ??
    legacyLocalized?.description ??
    (zone === DEFAULT_ZONE ? de?.description : undefined);

  if (!description) return legacyLocalized ?? de;

  const { source, sourceUrl } = entsoeSourceForZone(de ?? legacyLocalized, zone);

  if (zone !== DEFAULT_ZONE && !i18nPage.description && legacyLocalized) {
    const stripped = stripDeLuOnlySourceMentions(
      legacyLocalized.description
        .replace(/\b(DE[-‑/]LU|Deutschland\/Luxemburg)\b/gi, "")
        .replace(/\s{2,}/g, " ")
        .trim(),
    );
    return {
      description: catalogDescriptionTemplate(locale, zone, source, stripped || description),
      source,
      sourceUrl,
    };
  }

  return {
    description,
    source,
    sourceUrl,
  };
}

function applyZoneToLegacyDescription(de: DataSourceInfo, zone: string): DataSourceInfo {
  if (zone === DEFAULT_ZONE) return de;
  const stripped = de.description
    .replace(/\b(DE[-‑/]LU|Deutschland\/Luxemburg)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return {
    ...de,
    description: catalogDescriptionTemplate("de", zone, de.source, stripped || undefined),
  };
}

function getStatPageInfoDe(href: string): DataSourceInfo | undefined {
  const exact = STATISTICS_PAGE_INFO[href];
  if (exact) return exact;

  if (href.startsWith("/statistics/international/transmission-outages/")) {
    return entsoe("Leitungsausfälle an der gewählten Grenze (MoP 13.1.A).");
  }
  if (
    href.startsWith("/statistics/international/flows/") &&
    href !== "/statistics/international/flows/total"
  ) {
    return entsoe("Physische Export-, Import- und Nettoflüsse an der Grenze (MoP 12.1.G).");
  }

  return undefined;
}

/** Stable dictionary key for the descriptions assembled from source metadata. */
export function sourceDescriptionKey(description: string): string {
  let hash = 2166136261;
  for (const char of description) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0;
  }
  return `d${hash.toString(16)}`;
}

function localizeDataSourceInfo(de: DataSourceInfo, locale: SupportedLocale, zone: string): DataSourceInfo {
  const template = getMessagesForLocale(locale).sourceDescriptions?.[sourceDescriptionKey(de.description)];
  return {
    ...de,
    description: template
      ? interpolateMessage(template, { zone: zoneLabel(zone, locale), zoneCode: formatZoneCode(zone, locale) })
      : catalogDescriptionTemplate(locale, zone, de.source),
  };
}

/** English overrides for statistics page descriptions (key = href). */
export const STATISTICS_PAGE_INFO_EN: Partial<Record<string, DataSourceInfo>> = {
  "/statistics": info(
    "Overview of live KPIs and sections for the German/Luxembourg electricity market.",
    SOURCE_ENTSOE,
    SOURCE_ENTSOE_URL,
  ),
  "/europe-flows": entsoe(
    "Physical power flows between European bidding zones (MoP 12.1.G).",
  ),
  "/statistics/international/flows/border": entsoe(
    "Physical power flows at a border between two bidding zones (MoP 12.1.G).",
  ),
};

export function getCatalogEntryInfo(
  blobPath: string,
  locale: SupportedLocale = "de",
  zone: string = DEFAULT_ZONE,
): DataSourceInfo | undefined {
  const de =
    (exampleInfo as Record<string, DataSourceInfo>)[blobPath] ??
    (platformInfo as Record<string, DataSourceInfo>)[blobPath] ??
    (balancingInfo as Record<string, DataSourceInfo>)[blobPath] ??
    (tenderInfo as Record<string, DataSourceInfo>)[blobPath] ??
    (continentalInfo as Record<string, DataSourceInfo>)[blobPath] ??
    CATALOG_ENTRY_OVERRIDES[blobPath] ??
    _catalogByBlob.get(blobPath) ??
    resolveCatalogInfoByPattern(blobPath);
  if (!de) return undefined;
  if (locale === "de" && zone === DEFAULT_ZONE) return de;

  const { source, sourceUrl } = entsoeSourceForZone(de, zone);
  const localized = localizeDataSourceInfo(de, locale, zone);
  const stripped = zone === DEFAULT_ZONE
    ? localized.description
    : stripDeLuOnlySourceMentions(localized.description);
  return {
    source,
    sourceUrl,
    description: catalogDescriptionTemplate(locale, zone, source, stripped || undefined),
  };
}
