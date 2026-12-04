import "@/lib/i18n/ns/mastr";
import { localizeRegionName } from "@/lib/i18n/region-labels";
import { getPsrLabel } from "@/lib/generation-source-colors";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { formatDecimal, formatPowerKw } from "@/lib/i18n/format";
import { labelForDetailKey } from "@/lib/mastr-detail-display";
import { lookupMastrKatalogDetailed } from "@/lib/mastr-katalog";

/** Deutsche UI-Bezeichner für PyPSA-Felder in Firestore (source: pypsa). */
export const PYPSA_FIRESTORE_LABELS: Record<string, string> = {
  bruttoleistungKw: "Nennleistung (Brutto)",
  dateIn: "Inbetriebnahme (Jahr)",
  eic: "EIC",
  efficiency: "Wirkungsgrad",
  fueltype: "Brennstoff / Energieträger",
  land: "Land",
  lat: "Breitengrad",
  linkedMastrIds: "Verknüpfte MaStR-Nummern",
  lon: "Längengrad",
  nameStromerzeugungseinheit: "Name (PyPSA)",
  nettonennleistungKw: "Nennleistung (Netto)",
  ppmId: "PyPSA-ID",
  source: "Datenquelle",
  storageCapacityMwh: "Speicherkapazität (MWh)",
  syncedAt: "Synchronisiert",
  technologie: "Technologie (Karte)",
  technology: "Technologie (Detail)",
};

export const PYPSA_DETAIL_PREVIEW_KEYS = [
  "nameStromerzeugungseinheit",
  "fueltype",
  "technology",
  "land",
  "bruttoleistungKw",
  "dateIn",
] as const;

const PYPSA_HIDDEN_KEYS = new Set<string>([
  "source",
  "linkedPypsaId",
  "searchTokens",
  "nameLower",
]);

export function isPypsaPlantId(unitId: string | undefined | null): boolean {
  return String(unitId ?? "").trim().startsWith("ppm:");
}

export function isPypsaFirestoreDoc(doc: Record<string, unknown> | null | undefined): boolean {
  if (!doc) return false;
  return doc.source === "pypsa";
}

export function pypsaDetailLabel(key: string, locale: SupportedLocale = getClientLocale()): string {
  if (!PYPSA_FIRESTORE_LABELS[key]) return labelForDetailKey(key, "firestore", locale);
  return translate(`mastr.pypsa_${key}` as TranslationKey, locale);
}

export function formatPypsaDetailRow(
  key: string,
  value: unknown,
  locale: SupportedLocale = getClientLocale(),
): { label: string; display: string } | null {
  if (PYPSA_HIDDEN_KEYS.has(key)) return null;
  if (value === null || value === undefined || value === "") return null;

  const label = pypsaDetailLabel(key, locale);

  if (key === "land" && typeof value === "string") {
    return { label, display: localizeRegionName(value, locale) };
  }
  if (key === "linkedMastrIds" && Array.isArray(value)) {
    return { label, display: value.map(String).join(", ") };
  }
  if (key.endsWith("Kw") && typeof value === "number") {
    return {
      label,
      display: formatPowerKw(value, locale),
    };
  }
  if (typeof value === "number" && key === "efficiency") {
    return { label, display: `${formatDecimal(value * 100, 1, locale)} %` };
  }
  if (key === "storageCapacityMwh" && typeof value === "number") {
    return { label, display: `${formatDecimal(value, 2, locale)} MWh` };
  }
  if (key === "technologie" && typeof value === "string") {
    const message = `mastr.technology_${value.toLowerCase()}` as TranslationKey;
    const localized = translate(message, locale);
    return { label, display: localized === message ? value : localized };
  }
  if ((key === "fueltype" || key === "technology") && typeof value === "string") {
    return { label, display: localizePypsaEnergyValue(value, locale) };
  }
  if (typeof value === "object") {
    try {
      return { label, display: JSON.stringify(value) };
    } catch {
      return { label, display: String(value) };
    }
  }
  return { label, display: String(value) };
}

export function sortPypsaDetailKeys(keys: string[]): string[] {
  const preview = new Set<string>(PYPSA_DETAIL_PREVIEW_KEYS);
  const first = PYPSA_DETAIL_PREVIEW_KEYS.filter((k) => keys.includes(k));
  const rest = keys.filter((k) => !preview.has(k) && !PYPSA_HIDDEN_KEYS.has(k)).sort();
  return [...first, ...rest];
}

function localizePypsaEnergyValue(value: string, locale: SupportedLocale): string {
  const psr: Record<string, string> = {
    biomass: "B01", bioenergy: "B01", lignite: "B02", "natural gas": "B04", gas: "B04",
    "hard coal": "B05", oil: "B06", "oil shale": "B07", peat: "B08", geothermal: "B09",
    "run-of-river": "B11", "run-of-the-river": "B11", nuclear: "B14", solar: "B16",
    waste: "B17", offshore: "B18", "offshore wind": "B18", onshore: "B19", "onshore wind": "B19", other: "B20",
  };
  const catalog: Record<string, number> = {
    wind: 19, storage: 16, battery: 524, "pumped storage": 1537, reservoir: 891, photovoltaic: 14,
    biogas: 816, wood: 1462, "solar thermal": 15, "combustion engine": 534,
  };
  return value.split(/\s*[,;/]\s*/).map((part) => {
    const key = part.trim().toLowerCase();
    if (key === "steam turbine") return translate("mastr.pypsaValue_steam_turbine" as TranslationKey, locale);
    if (key === "hydro") return translate("mastr.technology_hydro" as TranslationKey, locale);
    if (psr[key]) return getPsrLabel(psr[key]!, locale);
    if (catalog[key]) return lookupMastrKatalogDetailed(catalog[key]!, locale)?.label ?? part;
    return part;
  }).join(" / ");
}
