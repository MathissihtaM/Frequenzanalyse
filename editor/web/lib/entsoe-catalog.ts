/**
 * Datenquellen für Analytics (`/analytics`): manuelle Kuratierung plus
 * automatisch ergänzte Blobs (`npm run generate:explorer-catalog`).
 */

export type { CatalogEntry, ExplorerPreset } from "./data-catalog-types";

import type { CatalogEntry, ExplorerPreset } from "./data-catalog-types";
import { ENTSOE_CATALOG_SUPPLEMENT } from "./entsoe-catalog.generated";
import extraMarket from "./zusatz-markt.json";
import siteSources from "./zusatz-messort.json";
import extraRegion from "./zusatz-region.json";
import continentalSources from "./zusatz-kontinentaleuropa.json";
import balancingSources from "./zusatz-regelleistung.json";
import tenderSources from "./zusatz-regelmarkt.json";
import platformSources from "./zusatz-plattformen.json";
import exampleSources from "./zusatz-beispiele.json";
import { DEFAULT_ZONE } from "./zone-labels";

type CatalogEntryDraft = Omit<CatalogEntry, "zone">;

function withZone(entries: CatalogEntryDraft[]): CatalogEntry[] {
  return entries.map((e) => ({ ...e, zone: DEFAULT_ZONE }));
}

/** Manuell gepflegte Einträge (haben Vorrang vor generierten gleicher `blobPath`). */
const ENTSOE_CATALOG_CORE: CatalogEntryDraft[] = [
  // ── Erzeugung: Ist-Erzeugung ──────────────────────────────────────────────
  {
    id: "gen.actual.total",
    blobPath: "generation/actual/total.json",
    label: "Ist-Erzeugung gesamt",
    shortLabel: "Erzeugung_gesamt",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B16",
    blobPath: "generation/actual/B16.json",
    label: "Ist-Erzeugung Solar",
    shortLabel: "Solar",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B18",
    blobPath: "generation/actual/B18.json",
    label: "Ist-Erzeugung Wind Offshore",
    shortLabel: "Wind_offshore",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B19",
    blobPath: "generation/actual/B19.json",
    label: "Ist-Erzeugung Wind Onshore",
    shortLabel: "Wind_onshore",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B01",
    blobPath: "generation/actual/B01.json",
    label: "Ist-Erzeugung Biomasse",
    shortLabel: "Biomasse",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B02",
    blobPath: "generation/actual/B02.json",
    label: "Ist-Erzeugung Braunkohle",
    shortLabel: "Braunkohle",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B05",
    blobPath: "generation/actual/B05.json",
    label: "Ist-Erzeugung Steinkohle",
    shortLabel: "Steinkohle",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B04",
    blobPath: "generation/actual/B04.json",
    label: "Ist-Erzeugung Erdgas",
    shortLabel: "Erdgas",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B14",
    blobPath: "generation/actual/B14.json",
    label: "Ist-Erzeugung Kernenergie",
    shortLabel: "Kernenergie",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B11",
    blobPath: "generation/actual/B11.json",
    label: "Ist-Erzeugung Laufwasser",
    shortLabel: "Laufwasser",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B10",
    blobPath: "generation/actual/B10.json",
    label: "Ist-Erzeugung Pumpspeicher",
    shortLabel: "PSP_Erzeugung",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B03",
    blobPath: "generation/actual/B03.json",
    label: "Ist-Erzeugung Steinkohlengas",
    shortLabel: "Steinkohlengas",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B06",
    blobPath: "generation/actual/B06.json",
    label: "Ist-Erzeugung Mineralöl",
    shortLabel: "Mineraloel",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B17",
    blobPath: "generation/actual/B17.json",
    label: "Ist-Erzeugung Abfall",
    shortLabel: "Abfall",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B09",
    blobPath: "generation/actual/B09.json",
    label: "Ist-Erzeugung Geothermie",
    shortLabel: "Geothermie",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B15",
    blobPath: "generation/actual/B15.json",
    label: "Ist-Erzeugung Sonstige EE",
    shortLabel: "Sonstige_EE",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B12",
    blobPath: "generation/actual/B12.json",
    label: "Ist-Erzeugung Speicher",
    shortLabel: "Speicher_B12",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B07",
    blobPath: "generation/actual/B07.json",
    label: "Ist-Erzeugung Ölschiefer",
    shortLabel: "Oelschiefer",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B08",
    blobPath: "generation/actual/B08.json",
    label: "Ist-Erzeugung Torf",
    shortLabel: "Torf",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B13",
    blobPath: "generation/actual/B13.json",
    label: "Ist-Erzeugung Marine",
    shortLabel: "Marine",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.B20",
    blobPath: "generation/actual/B20.json",
    label: "Ist-Erzeugung Sonstige",
    shortLabel: "Sonstige_B20",
    unit: "MW",
    category: "erzeugung",
    group: "Ist-Erzeugung",
  },
  {
    id: "gen.pumpCons",
    blobPath: "generation/consumption/hydro_pumped_storage.json",
    label: "Pumpspeicher-Verbrauch (Pumpbetrieb)",
    shortLabel: "PSP_Verbrauch",
    unit: "MW",
    category: "last",
    group: "Ist-Last",
  },
  // ── Erzeugung: Prognosen ──────────────────────────────────────────────────
  {
    id: "gen.fcTotalDa",
    blobPath: "generation/forecast/total_day_ahead.json",
    label: "Prognose Erzeugung gesamt (DA)",
    shortLabel: "Erzg_gesamt_DA",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcSolarDa",
    blobPath: "generation/forecast/solar_day_ahead.json",
    label: "Prognose Solar Day-Ahead",
    shortLabel: "PV_DA",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcSolarId",
    blobPath: "generation/forecast/solar_intraday.json",
    label: "Prognose Solar Intraday",
    shortLabel: "PV_ID",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcWindOnDa",
    blobPath: "generation/forecast/wind_onshore_day_ahead.json",
    label: "Prognose Wind Onshore Day-Ahead",
    shortLabel: "Wind_on_DA",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcWindOnId",
    blobPath: "generation/forecast/wind_onshore_intraday.json",
    label: "Prognose Wind Onshore Intraday",
    shortLabel: "Wind_on_ID",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcWindOffDa",
    blobPath: "generation/forecast/wind_offshore_day_ahead.json",
    label: "Prognose Wind Offshore Day-Ahead",
    shortLabel: "Wind_off_DA",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  {
    id: "gen.fcWindOffId",
    blobPath: "generation/forecast/wind_offshore_intraday.json",
    label: "Prognose Wind Offshore Intraday",
    shortLabel: "Wind_off_ID",
    unit: "MW",
    category: "erzeugung",
    group: "Prognosen",
  },
  // ── Erzeugung: Kennzahlen & Anteile ──────────────────────────────────────
  {
    id: "env.waterRes",
    blobPath: "environment/water_reservoir_hydro_storage.json",
    label: "Wasserkraft-Speicherfüllstand",
    shortLabel: "Wasser_Speicher",
    unit: "MWh",
    category: "erzeugung",
    group: "Kennzahlen & Anteile",
  },
  // ── Last ──────────────────────────────────────────────────────────────────
  {
    id: "load.total",
    blobPath: "load/actual_total_load.json",
    label: "Gesamtlast (Ist)",
    shortLabel: "Last",
    unit: "MW",
    category: "last",
    group: "Ist-Last",
  },
  {
    id: "load.fcDa",
    blobPath: "load/load_forecast_day_ahead.json",
    label: "Lastprognose Day-Ahead",
    shortLabel: "Last_DA",
    unit: "MW",
    category: "last",
    group: "Prognosen",
  },
  {
    id: "load.fcWeek",
    blobPath: "load/load_forecast_week_ahead.json",
    label: "Lastprognose Woche voraus",
    shortLabel: "Last_Woche",
    unit: "MW",
    category: "last",
    group: "Prognosen",
  },
  {
    id: "load.fcMonth",
    blobPath: "load/load_forecast_month_ahead.json",
    label: "Lastprognose Monat voraus",
    shortLabel: "Last_Monat",
    unit: "MW",
    category: "last",
    group: "Prognosen",
  },
  {
    id: "load.fcYear",
    blobPath: "load/load_forecast_year_ahead.json",
    label: "Lastprognose Jahr voraus",
    shortLabel: "Last_Jahr",
    unit: "MW",
    category: "last",
    group: "Prognosen",
  },
  // ── Markt: Spotpreise ─────────────────────────────────────────────────────
  {
    id: "mkt.da",
    blobPath: "market/prices/day_ahead.json",
    label: "Strompreis Day-Ahead",
    shortLabel: "DA_Preis",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.intradayIx",
    blobPath: "market/intraday_continuous.json",
    label: "Intraday Continuous Index",
    shortLabel: "ID_Continuous",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.rebap",
    blobPath: "market/prices/rebap.json",
    label: "reBAP (Long / Unterdeckung)",
    shortLabel: "reBAP",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.rebapOver",
    blobPath: "market/prices/rebap_over.json",
    label: "reBAP (Short / Überdeckung)",
    shortLabel: "reBAP_over",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.idAep",
    blobPath: "market/prices/id_aep.json",
    label: "Index Ausgleichsenergiepreis (ID-AEP)",
    shortLabel: "ID_AEP",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.aepEst",
    blobPath: "market/prices/aep_estimator.json",
    label: "AEP-Schätzer",
    shortLabel: "AEP_est",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.imbPos",
    blobPath: "market/prices/imbalance_positive.json",
    label: "Imbalancepreis Long (positiv)",
    shortLabel: "Imb_pos",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  {
    id: "mkt.imbNeg",
    blobPath: "market/prices/imbalance_negative.json",
    label: "Imbalancepreis Short (negativ)",
    shortLabel: "Imb_neg",
    unit: "EUR/MWh",
    category: "markt",
    group: "Spotpreise",
  },
  // ── Markt: Regelenergie ───────────────────────────────────────────────────
  {
    id: "mkt.imbVol",
    blobPath: "market/balancing/imbalance_volumes.json",
    label: "Imbalance-Energievolumen",
    shortLabel: "Imb_Vol",
    unit: "MWh",
    category: "markt",
    group: "Regelenergie",
  },
  // ── Netz ──────────────────────────────────────────────────────────────────
  {
    id: "grid.nrvMin",
    blobPath: "grid/nrv_saldo_minutely.json",
    label: "NRV-Saldo (minütlich)",
    shortLabel: "NRV_min",
    unit: "MW",
    category: "netz",
    group: "Systemstatus",
  },
  {
    id: "grid.redispatchVol",
    blobPath: "grid/redispatch/events_energy_mwh.json",
    label: "Redispatch-Volumen",
    shortLabel: "Redispatch",
    unit: "MWh",
    category: "netz",
    group: "Redispatch",
  },
  // ── International: Physikalische Flüsse ───────────────────────────────────
  {
    id: "if.FR",
    blobPath: "international/physical_flows/export_to_FR.json",
    label: "Export nach Frankreich",
    shortLabel: "Export_FR",
    unit: "MW",
    category: "international",
    group: "Physikalische Flüsse",
  },
  {
    id: "if.NL",
    blobPath: "international/physical_flows/export_to_NL.json",
    label: "Export nach Niederlande",
    shortLabel: "Export_NL",
    unit: "MW",
    category: "international",
    group: "Physikalische Flüsse",
  },
  {
    id: "if.AT",
    blobPath: "international/physical_flows/export_to_AT.json",
    label: "Export nach Österreich",
    shortLabel: "Export_AT",
    unit: "MW",
    category: "international",
    group: "Physikalische Flüsse",
  },
  {
    id: "if.import.FR",
    blobPath: "international/physical_flows/import_from_FR.json",
    label: "Import aus Frankreich",
    shortLabel: "Import_FR",
    unit: "MW",
    category: "international",
    group: "Physikalische Flüsse",
  },
];

const _pathsCore = new Set(ENTSOE_CATALOG_CORE.map((c) => c.blobPath));

export const ENTSOE_CATALOG: readonly CatalogEntry[] = Object.freeze([
  {
    "id": "freq",
    "zone": "DE_LU",
    "blobPath": "lokal/freq.json",
    "label": "Netzfrequenz",
    "shortLabel": "Netzfrequenz",
    "unit": "Hz",
    "category": "netz",
    "group": "Messdaten"
  },
  {
    "id": "abweichung",
    "zone": "DE_LU",
    "blobPath": "lokal/abweichung.json",
    "label": "Max. Abweichung von 50 Hz",
    "shortLabel": "Max. Abweichung von 50 Hz",
    "unit": "mHz",
    "category": "netz",
    "group": "Messdaten"
  },
  {
    "id": "spannung",
    "zone": "DE_LU",
    "blobPath": "lokal/spannung.json",
    "label": "Spannung L1–N",
    "shortLabel": "Spannung L1–N",
    "unit": "V",
    "category": "netz",
    "group": "Messdaten"
  },
  {
    "id": "thd",
    "zone": "DE_LU",
    "blobPath": "lokal/thd.json",
    "label": "Leistungs-THD L1–N",
    "shortLabel": "Leistungs-THD L1–N",
    "unit": "Exportwert",
    "category": "netz",
    "group": "Messdaten"
  },
  ...Array.from({ length: 51 }, (_, order): CatalogEntry => ({
    id: `h${order}`,
    zone: "DE_LU",
    blobPath: `lokal/h${order}.json`,
    label: `Leistungsharmonische H${order}`,
    shortLabel: `H${order}`,
    unit: "%",
    category: "netz",
    group: "Leistungsharmonische",
  })),
  {
    "id": "vre.load_share",
    "zone": "DE_LU",
    "blobPath": "lokal/wind_pv_lastanteil.json",
    "label": "Wind- und PV-Anteil an der Last",
    "shortLabel": "Wind + PV / Last",
    "unit": "%",
    "category": "markt",
    "group": "Strommarkt"
  },
  {
    "id": "mkt.da",
    "zone": "DE_LU",
    "blobPath": "lokal/preis.json",
    "label": "Day-Ahead-Preis",
    "shortLabel": "Day-Ahead-Preis",
    "unit": "€/MWh",
    "category": "markt",
    "group": "Strommarkt"
  },
  {
    "id": "load.actual",
    "zone": "DE_LU",
    "blobPath": "lokal/last.json",
    "label": "Netzlast",
    "shortLabel": "Netzlast",
    "unit": "MW",
    "category": "last",
    "group": "Strommarkt"
  },
  {
    "id": "gen.B16",
    "zone": "DE_LU",
    "blobPath": "lokal/solar.json",
    "label": "Photovoltaik",
    "shortLabel": "Photovoltaik",
    "unit": "MW",
    "category": "erzeugung",
    "group": "Strommarkt"
  },
  {
    "id": "gen.B18",
    "zone": "DE_LU",
    "blobPath": "lokal/offshore.json",
    "label": "Wind auf See",
    "shortLabel": "Wind auf See",
    "unit": "MW",
    "category": "erzeugung",
    "group": "Strommarkt"
  },
  {
    "id": "gen.B19",
    "zone": "DE_LU",
    "blobPath": "lokal/onshore.json",
    "label": "Wind an Land",
    "shortLabel": "Wind an Land",
    "unit": "MW",
    "category": "erzeugung",
    "group": "Strommarkt"
  }
, ...extraMarket, ...extraRegion, ...siteSources, ...continentalSources, ...balancingSources, ...tenderSources, ...platformSources, ...exampleSources
] as CatalogEntry[]);

export { catalogForZone, getCatalogByIdForZone, isDeLuOnlyBlobPath } from "./catalog-zone";

const byId = new Map<string, CatalogEntry>(ENTSOE_CATALOG.map((c) => [c.id, c]));
const byBlobPath = new Map<string, CatalogEntry>(ENTSOE_CATALOG.map((c) => [c.blobPath, c]));

export function getCatalogById(id: string): CatalogEntry | undefined {
  return byId.get(id);
}

export function getCatalogByBlobPath(blobPath: string): CatalogEntry | undefined {
  return byBlobPath.get(blobPath);
}

export const VAR_LETTERS = "abcdefgh" as const;
export function letterForIndex(i: number): string {
  if (i < 0 || i >= VAR_LETTERS.length) return `x${i}`;
  return VAR_LETTERS[i] ?? `x${i}`;
}

// ── Vorgefertigte Variablen-Presets ───────────────────────────────────────────

export const EXPLORER_PRESETS: ExplorerPreset[] = [
  {
    id: "preset.strommix",
    label: "Strommix",
    description: "Solar + Wind Offshore + Wind Onshore + Biomasse + Braunkohle + Steinkohle + Erdgas + Kernenergie",
    catalogIds: ["gen.B16", "gen.B18", "gen.B19", "gen.B01", "gen.B02", "gen.B05", "gen.B04", "gen.B14"],
    variableName: "strommix",
  },
  {
    id: "preset.ee_gesamt",
    label: "Erneuerbare gesamt",
    description: "Summe aller erneuerbaren Quellen: Solar, Wind, Biomasse, Wasserkraft, Geothermie, Sonstige EE",
    catalogIds: ["gen.B16", "gen.B18", "gen.B19", "gen.B01", "gen.B11", "gen.B09", "gen.B15"],
    variableName: "ee_gesamt",
  },
  {
    id: "preset.wind_gesamt",
    label: "Wind gesamt",
    description: "Wind Offshore + Wind Onshore",
    catalogIds: ["gen.B18", "gen.B19"],
    variableName: "wind_gesamt",
  },
  {
    id: "preset.fossil_gesamt",
    label: "Fossile gesamt",
    description: "Braunkohle + Steinkohle + Erdgas + Steinkohlengas + Mineralöl",
    catalogIds: ["gen.B02", "gen.B05", "gen.B04", "gen.B03", "gen.B06"],
    variableName: "fossil_gesamt",
  },
  {
    id: "preset.solar_ist_vs_prog",
    label: "Solar: Ist vs. Prognose",
    description: "Solar-Ist-Erzeugung und Day-Ahead-Prognose im Vergleich",
    catalogIds: ["gen.B16", "gen.fcSolarDa"],
    seriesGroups: [
      { catalogIds: ["gen.B16"], variableName: "solar_ist" },
      { catalogIds: ["gen.fcSolarDa"], variableName: "solar_prognose" },
    ],
    variableName: "solar_vs_prognose",
  },
  {
    id: "preset.wind_ist_vs_prog",
    label: "Wind: Ist vs. Prognose",
    description: "Wind gesamt (Ist) vs. kombinierte Day-Ahead-Prognose",
    catalogIds: ["gen.B18", "gen.B19", "gen.fcWindOffDa", "gen.fcWindOnDa"],
    seriesGroups: [
      { catalogIds: ["gen.B18", "gen.B19"], variableName: "wind_ist" },
      { catalogIds: ["gen.fcWindOffDa", "gen.fcWindOnDa"], variableName: "wind_prognose" },
    ],
    variableName: "wind_vs_prognose",
  },
  {
    id: "preset.preis_und_last",
    label: "Preis & Last",
    description: "Day-Ahead-Preis und Gesamtlast — klassische Korrelationsanalyse",
    catalogIds: ["mkt.da", "load.total"],
    seriesGroups: [
      { catalogIds: ["mkt.da"], variableName: "preis_da" },
      { catalogIds: ["load.total"], variableName: "last_ist" },
    ],
    variableName: "preis_und_last",
  },
  {
    id: "preset.regelenergie",
    label: "Regelenergie-Saldo",
    description: "NRV-Saldo — Systembalance auf einen Blick",
    catalogIds: ["grid.nrvMin"],
    variableName: "regelenergie",
  },
];



