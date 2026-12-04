import "@/lib/i18n/ns/mastr";
/**
 * MaStR-Katalog: numerische Codes → deutschsprachige Bezeichnung.
 * Vollständige Zuordnung: `mastr-katalog.generated.ts`
 * (
 * Gesamtdatenexport: `Katalogwerte.xml` + `Katalogkategorien.xml`
 * Aktualisieren: `npm run generate:mastr-katalog` mit Pfad zum Export-Verzeichnis
 * oder direkt `node scripts/parse-mastr-katalog.mjs <Pfad>`
 * ).
 */

import {
  MASTR_KATALOG_ID_TO_LABEL,
  MASTR_KATALOG_ID_TO_KATEGORIE_ID,
  MASTR_KATALOG_KATEGORIE_ID_TO_NAME,
} from "./mastr-katalog.generated";
import { MASTR_CATALOG_MESSAGE_IDS } from "./i18n/mastr-catalog-keys.generated";
import { getClientLocale } from "./i18n/get-client-locale";
import type { SupportedLocale } from "./i18n/locales";
import type { TranslationKey } from "./i18n/messages.generated";
import { translate } from "./i18n/translate";

export type MastrKatalogResolved = {
  label: string;
  /** Feldname aus Katalogkategorien.xml (Lesbarkeit der Code-Zeile). */
  categoryName?: string;
  kategorieId?: number;
};

/** Felder, deren Zahlenwert eine globale Katalog-ID sein kann (keine Leistung, PLZ, Geo, …). */
export const MASTR_KATALOG_FIELD_KEYS = new Set<string>([
  "betriebsstatus",
  "systemstatus",
  "energietraeger",
  "einspeisungsart",
  /** Speicher: Wind/PV-/…-„Technologie“ steht hier; Einheitenspalte „technologie“ ist der Kurz-Typ string. */
  "technologieId",
  "hauptbrennstoff",
  "weitererHauptbrennstoff",
  "weitereBrennstoffe",
  "netzbetreiberpruefungStatus",
  "bundeslandId",
  "land",
  "biomasseart",
  "speicherart",
  "einsatzort",
  "acDcKoppelung",
  "batterietechnologie",
  "pumpspeichertechnologie",
  "marktakteurStatus",
  "personenart",
  "rechtsform",
  "registergericht",
  "gasqualitaet",
  "spannungsebene",
  "artDerStilllegung",
  "artDerAenderung",
  "artDesZuflusses",
  "artDerWasserkraftanlage",
  "artDerSolaranlage",
  "hauptausrichtung",
  "windAnLandOderAufSee",
  "hersteller",
]);

/** Nie als Katalog-ID interpretieren (Messwerte, Identifikatoren, Rohdaten). */
export const MASTR_NEVER_KATALOG_KEYS = new Set<string>([
  "power",
  "cluster_count",
  "bruttoleistungKw",
  "nettonennleistungKw",
  "thermischeLeistungKw",
  "plz",
  "lat",
  "lon",
  "postleitzahl",
  "id",
  "mastrNummer",
  "genMastrNummer",
  "lokationMastrNummer",
  "betreiberMastrNummer",
  "kwkMaStRNummer",
  "eegMastrNummer",
  "speMastrNummer",
  "gemeindeschluessel",
  "kraftwerksnummer_nv",
  "weic_nv",
  "exportZip",
  "syncedAt",
  "aktualisierung",
  "registrierungsdatum",
  "netzbetreiberpruefungDatum",
  "inbetriebnahme",
  "notstromaggregat",
  "fernsteuerbarkeitDv",
  "fernsteuerbarkeitNb",
  "anschlussAnHoechstOderHochSpannung",
  "bestandteilGrenzkraftwerk",
  "anlageIstImKombibetrieb",
  /** Technologie-Kurzstring aus dem Sync (wind, pv, …), keine Katalog-ID. */
  "technologie",
  "nameLower",
  "searchTokens",
]);

/** @deprecated Direkt aus generated map lesen oder `lookupMastrKatalogDetailed` nutzen. */
export function lookupMastrKatalog(id: number, locale: SupportedLocale = getClientLocale()): string | undefined {
  return lookupMastrKatalogDetailed(id, locale)?.label;
}

function catalogMessage(leaf: string, fallback: string, locale: SupportedLocale): string {
  const key = `mastr.${leaf}` as TranslationKey;
  const label = translate(key, locale);
  return label === key ? fallback : label;
}

function decodeCatalogLabel(label: string): string {
  return label.replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"');
}

const catalogIdByRawLabel = new Map(
  Object.entries(MASTR_KATALOG_ID_TO_LABEL).map(([id, label]) => [decodeCatalogLabel(label), Number(id)]),
);

/** Localize register labels already resolved by a backend, keeping names and free text intact. */
export function localizeMastrCatalogValue(value: string, locale: SupportedLocale = getClientLocale()): string {
  const decoded = decodeCatalogLabel(value);
  const id = catalogIdByRawLabel.get(decoded);
  return id !== undefined ? lookupMastrKatalogDetailed(id, locale)?.label ?? decoded : decoded;
}

export function lookupMastrKatalogDetailed(id: number, locale: SupportedLocale = getClientLocale()): MastrKatalogResolved | undefined {
  const rawLabel = MASTR_KATALOG_ID_TO_LABEL[id];
  if (rawLabel === undefined) return undefined;
  const messageId = MASTR_CATALOG_MESSAGE_IDS[id];
  const decoded = decodeCatalogLabel(rawLabel);
  const label = messageId !== undefined
    ? catalogMessage(`value_${messageId}`, decoded, locale)
    : decoded.startsWith("Amtsgericht ")
      ? translate("mastr.districtCourt" as TranslationKey, locale, { name: decoded.slice(12) })
      : decoded;
  const kategorieId = MASTR_KATALOG_ID_TO_KATEGORIE_ID[id];
  const rawCategoryName =
    kategorieId !== undefined ? MASTR_KATALOG_KATEGORIE_ID_TO_NAME[kategorieId] : undefined;
  const categoryName = rawCategoryName && kategorieId !== undefined
    ? catalogMessage(`category_${kategorieId}`, rawCategoryName, locale)
    : rawCategoryName;
  return { label, categoryName, kategorieId };
}
