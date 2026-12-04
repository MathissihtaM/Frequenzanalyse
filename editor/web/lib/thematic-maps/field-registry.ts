import "@/lib/i18n/ns/mastr";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { MASTR_KATALOG_FIELD_KEYS } from "@/lib/mastr-katalog";
import type { MastrEnergyType } from "@/lib/thematic-maps/types";
import { MASTR_ENERGY_TYPES } from "@/lib/thematic-maps/types";

export type FieldKind = "number" | "date" | "string" | "catalog";

export type ThematicFieldDef = {
  /** Firestore / config field name */
  firestore: string;
  /** PMTiles property name */
  pmtiles: string;
  label: string;
  kind: FieldKind;
  filter: boolean;
  viz: boolean;
};

/** Firestore → PMTiles property mapping (mirrors tiles/thematic_fields.py). */
export const FIRESTORE_TO_PMTILES: Record<string, string> = {
  mastrNummer: "id",
  nameStromerzeugungseinheit: "name",
  bruttoleistungKw: "power_kw",
  nettonennleistungKw: "net_kw",
  thermischeLeistungKw: "thermal_kw",
  inbetriebnahme: "commissioned",
  aktualisierung: "updated",
  betriebsstatus: "status",
  systemstatus: "sys_status",
  bundeslandId: "state_id",
  gemeinde: "municipality",
  plz: "zip",
  nabenhoehe: "hub_height",
  rotordurchmesser: "rotor_diam",
  anzahlModule: "module_count",
  nameWindpark: "wind_park",
  nameDesSolarparks: "solar_park",
  nutzbareSpeicherkapazitaet: "storage_kwh",
  artDerSolaranlage: "pv_type",
  hauptausrichtung: "orientation",
  windAnLandOderAufSee: "wind_loc",
  hersteller: "manufacturer",
  biomasseart: "biomass_type",
  hauptbrennstoff: "main_fuel",
  energietraeger: "energy_carrier",
  artDerWasserkraftanlage: "hydro_type",
  technologieId: "tech_id",
  batterietechnologie: "battery_tech",
  einsatzort: "storage_site",
  betreiberName: "operator_name",
  netzbetreiberName: "grid_operator_name",
  regelzone: "tso_zone_norm",
  energy_type: "energy_type",
};

export function pmtilesProp(firestoreField: string): string {
  return FIRESTORE_TO_PMTILES[firestoreField] ?? firestoreField;
}

const COMMON_FILTER: ThematicFieldDef[] = [
  { firestore: "bruttoleistungKw", pmtiles: "power_kw", label: "Bruttoleistung (kW)", kind: "number", filter: true, viz: true },
  { firestore: "inbetriebnahme", pmtiles: "commissioned", label: "Inbetriebnahme", kind: "date", filter: true, viz: true },
  { firestore: "betriebsstatus", pmtiles: "status", label: "Betriebsstatus", kind: "catalog", filter: true, viz: false },
  { firestore: "bundeslandId", pmtiles: "state_id", label: "Bundesland", kind: "catalog", filter: true, viz: false },
  { firestore: "gemeinde", pmtiles: "municipality", label: "Gemeinde", kind: "string", filter: true, viz: false },
  { firestore: "nameStromerzeugungseinheit", pmtiles: "name", label: "Name", kind: "string", filter: true, viz: false },
];

const OPERATOR_FIELDS: ThematicFieldDef[] = [
  { firestore: "betreiberName", pmtiles: "operator_name", label: "Betreiber", kind: "string", filter: true, viz: false },
  { firestore: "netzbetreiberName", pmtiles: "grid_operator_name", label: "Netzbetreiber", kind: "string", filter: true, viz: false },
  { firestore: "regelzone", pmtiles: "tso_zone_norm", label: "Regelzone (ÜNB)", kind: "string", filter: true, viz: false },
];

const ALL_TYPE_FIELDS: ThematicFieldDef[] = [
  { firestore: "energy_type", pmtiles: "energy_type", label: "Erzeugungsart", kind: "string", filter: true, viz: false },
];
const TYPE_SPECIFIC: Record<Exclude<MastrEnergyType, "all">, ThematicFieldDef[]> = {
  pv: [
    { firestore: "anzahlModule", pmtiles: "module_count", label: "Anzahl Module", kind: "number", filter: true, viz: true },
    { firestore: "artDerSolaranlage", pmtiles: "pv_type", label: "Art der Solaranlage", kind: "catalog", filter: true, viz: false },
    { firestore: "hauptausrichtung", pmtiles: "orientation", label: "Hauptausrichtung", kind: "catalog", filter: true, viz: false },
  ],
  wind: [
    { firestore: "nabenhoehe", pmtiles: "hub_height", label: "Nabenhöhe (m)", kind: "number", filter: true, viz: true },
    { firestore: "rotordurchmesser", pmtiles: "rotor_diam", label: "Rotordurchmesser (m)", kind: "number", filter: true, viz: true },
    { firestore: "nameWindpark", pmtiles: "wind_park", label: "Windpark", kind: "string", filter: true, viz: false },
    { firestore: "windAnLandOderAufSee", pmtiles: "wind_loc", label: "Land/See", kind: "catalog", filter: true, viz: false },
    { firestore: "hersteller", pmtiles: "manufacturer", label: "Hersteller", kind: "catalog", filter: true, viz: false },
  ],
  biomass: [
    { firestore: "thermischeLeistungKw", pmtiles: "thermal_kw", label: "Thermische Leistung (kW)", kind: "number", filter: true, viz: true },
    { firestore: "biomasseart", pmtiles: "biomass_type", label: "Biomasseart", kind: "catalog", filter: true, viz: false },
    { firestore: "hauptbrennstoff", pmtiles: "main_fuel", label: "Hauptbrennstoff", kind: "catalog", filter: true, viz: false },
    { firestore: "energietraeger", pmtiles: "energy_carrier", label: "Energieträger", kind: "catalog", filter: true, viz: false },
  ],
  hydro: [
    { firestore: "artDerWasserkraftanlage", pmtiles: "hydro_type", label: "Art der Wasserkraftanlage", kind: "catalog", filter: true, viz: false },
  ],
  combustion: [
    { firestore: "thermischeLeistungKw", pmtiles: "thermal_kw", label: "Thermische Leistung (kW)", kind: "number", filter: true, viz: true },
    { firestore: "hauptbrennstoff", pmtiles: "main_fuel", label: "Hauptbrennstoff", kind: "catalog", filter: true, viz: false },
    { firestore: "energietraeger", pmtiles: "energy_carrier", label: "Energieträger", kind: "catalog", filter: true, viz: false },
  ],
  storage: [
    { firestore: "nutzbareSpeicherkapazitaet", pmtiles: "storage_kwh", label: "Speicherkapazität (kWh)", kind: "number", filter: true, viz: true },
    { firestore: "technologieId", pmtiles: "tech_id", label: "Technologie", kind: "catalog", filter: true, viz: false },
    { firestore: "batterietechnologie", pmtiles: "battery_tech", label: "Batterietechnologie", kind: "catalog", filter: true, viz: false },
    { firestore: "einsatzort", pmtiles: "storage_site", label: "Einsatzort", kind: "catalog", filter: true, viz: false },
  ],
  gsgk: [
    { firestore: "technologieId", pmtiles: "tech_id", label: "Technologie", kind: "catalog", filter: true, viz: false },
  ],
  nuclear: [],
};

export function fieldsForEnergyType(energyType: MastrEnergyType, locale: SupportedLocale = getClientLocale()): ThematicFieldDef[] {
  const base = [...COMMON_FILTER, ...OPERATOR_FIELDS];
  if (energyType === "all") {
    return [...base, ...ALL_TYPE_FIELDS].map((field) => localizeField(field, locale));
  }
  return [...base, ...TYPE_SPECIFIC[energyType]].map((field) => localizeField(field, locale));
}

export function filterFieldsForEnergyType(energyType: MastrEnergyType, locale: SupportedLocale = getClientLocale()): ThematicFieldDef[] {
  return fieldsForEnergyType(energyType, locale).filter((f) => f.filter);
}

export function vizFieldsForEnergyType(energyType: MastrEnergyType, locale: SupportedLocale = getClientLocale()): ThematicFieldDef[] {
  if (energyType === "all") {
    const seen = new Set<string>();
    const out: ThematicFieldDef[] = [];
    for (const t of MASTR_ENERGY_TYPES as Exclude<MastrEnergyType, "all">[]) {
      for (const f of TYPE_SPECIFIC[t]) {
        if (!f.viz || seen.has(f.firestore)) continue;
        seen.add(f.firestore);
        out.push(localizeField(f, locale));
      }
    }
    for (const f of fieldsForEnergyType("all", locale)) {
      if (!f.viz || seen.has(f.firestore)) continue;
      seen.add(f.firestore);
      out.unshift(f);
    }
    return out;
  }
  return fieldsForEnergyType(energyType, locale).filter((f) => f.viz);
}

export function isCatalogField(field: string): boolean {
  return MASTR_KATALOG_FIELD_KEYS.has(field);
}

export function fieldDefFor(energyType: MastrEnergyType, firestoreField: string, locale: SupportedLocale = getClientLocale()): ThematicFieldDef | undefined {
  if (energyType === "all") {
    return (
      vizFieldsForEnergyType("all", locale).find((f) => f.firestore === firestoreField) ??
      fieldsForEnergyType("all", locale).find((f) => f.firestore === firestoreField)
    );
  }
  return fieldsForEnergyType(energyType, locale).find((f) => f.firestore === firestoreField);
}

function localizeField(field: ThematicFieldDef, locale: SupportedLocale): ThematicFieldDef {
  return { ...field, label: translate(`mastr.thematicField_${field.firestore}` as TranslationKey, locale) };
}
