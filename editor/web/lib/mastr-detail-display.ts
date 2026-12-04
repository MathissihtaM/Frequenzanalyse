import "@/lib/i18n/ns/mastr";
import {
  lookupMastrKatalogDetailed,
  localizeMastrCatalogValue,
  MASTR_KATALOG_FIELD_KEYS,
  MASTR_NEVER_KATALOG_KEYS,
} from "./mastr-katalog";
import { localizeRegionName } from "@/lib/i18n/region-labels";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { formatDecimal, formatLocalDateTimeShort, formatPowerKw } from "@/lib/i18n/format";

/** Deutsche UI-Bezeichner für Firestore-Felder (CamelCase wie im Sync). */
export const MASTR_FIRESTORE_LABELS: Record<string, string> = {
  aktualisierung: "Letzte Aktualisierung (MaStR)",
  anlageIstImKombibetrieb: "Kombibetrieb",
  anschlussAnHoechstOderHochSpannung: "Hochspannungsanschluss",
  bestandteilGrenzkraftwerk: "Teil eines Grenzkraftwerks",
  betreiberMastrNummer: "Betreiber (MaStR-Nr.)",
  betriebsstatus: "Betriebsstatus",
  bruttoleistungKw: "Bruttoleistung",
  bundeslandId: "Bundesland",
  einspeisungsart: "Einspeisungsart",
  energietraeger: "Energieträger",
  exportZip: "Export-Paket",
  fernsteuerbarkeitDv: "Fernsteuerbarkeit DV",
  fernsteuerbarkeitNb: "Fernsteuerbarkeit NB",
  gemeinde: "Gemeinde",
  gemeindeschluessel: "Gemeindeschlüssel",
  genMastrNummer: "Genehmigung (MaStR-Nr.)",
  artDerSolaranlage: "Art der Solaranlage",
  hauptausrichtung: "Hauptausrichtung (Azimut/Code)",
  hauptbrennstoff: "Hauptbrennstoff",
  hersteller: "Hersteller",
  windAnLandOderAufSee: "Wind an Land oder auf See",
  nameWindpark: "Windpark (Name)",
  typenbezeichnung: "Typenbezeichnung",
  inbetriebnahme: "Inbetriebnahme",
  kraftwerksnummer_nv: "Kraftwerksnummer (nv)",
  kwkMaStRNummer: "KWK-Anlage (MaStR-Nr.)",
  land: "Land",
  landkreis: "Landkreis",
  lat: "Breitengrad",
  lon: "Längengrad",
  lokationMastrNummer: "Lokation (MaStR-Nr.)",
  mastrNummer: "Einheit (MaStR-Nr.)",
  nameStromerzeugungseinheit: "Name (MaStR)",
  nettonennleistungKw: "Nettonennleistung",
  netzbetreiberpruefungDatum: "Netzbetreiberprüfung — Datum",
  netzbetreiberpruefungStatus: "Netzbetreiberprüfung — Status",
  notstromaggregat: "Notstromaggregat",
  ort: "Ort",
  plz: "Postleitzahl",
  registrierungsdatum: "Registrierungsdatum",
  syncedAt: "Synchronisiert (Portal)",
  systemstatus: "Systemstatus",
  technologie: "Technologie",
  thermischeLeistungKw: "Thermische Nutzleistung",
  weic_nv: "WEIC (nv)",
  // Stromspeicher-spezifische Felder
  acDcKoppelung: "AC/DC-Kopplung",
  batterietechnologie: "Batterietechnologie",
  einsatzort: "Einsatzort",
  nutzbareSpeicherkapazitaet: "Nutzbare Speicherkapazität",
  pumpbetriebKontinuierlichRegelbar: "Pumpbetrieb kontinuierlich regelbar",
  pumpbetriebLeistungsaufnahme: "Pumpbetrieb Leistungsaufnahme",
  pumpspeichertechnologie: "Pumpspeichertechnologie",
  speMastrNummer: "SPE (MaStR-Nr.)",
  technologieId: "Technologie (Katalog)",
  zugeordnenteWirkleistungWechselrichter: "Wirkleistung Wechselrichter",
};

/** Kachel-Properties (PMTiles). */
export const TILE_PROP_LABELS: Record<string, string> = {
  "@id": "OSM-ID",
  address: "Adresse",
  cables: "Kabel",
  circuits: "Stromkreise",
  cluster_count: "Anzahl im Cluster",
  country: "Land",
  email: "E-Mail",
  energy_type: "Energietyp",
  entsoe_eic: "ENTSO-E EIC",
  fax: "Fax",
  frequency: "Frequenz",
  id: "Einheiten-ID",
  image_credit: "Bildnachweis",
  image_license: "Bildlizenz",
  image_url: "Bild",
  method: "Erzeugungsmethode",
  name: "Name",
  official_name: "Offizieller Name",
  operator: "Betreiber",
  output_steam: "Dampfleistung",
  phone: "Telefon",
  power: "Nennleistung",
  ref: "Referenz / Leitungs-ID",
  source: "Datenquelle",
  start_date: "Inbetriebnahme",
  substation: "Umspannwerk-Typ",
  voltage: "Spannung",
  website: "Webseite",
  wikipedia_url: "Wikipedia",
  wires: "Leiterseile",
};

/** Vorschau für OSM-Leitungen (Karteneigenschaften). */
export const OSM_LINE_TILE_PREVIEW_KEYS = [
  "name",
  "operator",
  "voltage",
  "ref",
  "start_date",
  "circuits",
  "cables",
  "wires",
  "frequency",
] as const;

/** Vorschau für OSM-Netzinfrastruktur (Umspannwerk, Mast, …). */
export const OSM_INFRA_TILE_PREVIEW_KEYS = [
  "name",
  "operator",
  "voltage",
  "substation",
  "ref",
  "start_date",
  "frequency",
] as const;

/** Bekannte Ja/Nein-Felder (0/1). */
const BOOLEAN_KEYS = new Set<string>([
  "anlageIstImKombibetrieb",
  "anschlussAnHoechstOderHochSpannung",
  "bestandteilGrenzkraftwerk",
  "fernsteuerbarkeitDv",
  "fernsteuerbarkeitNb",
  "notstromaggregat",
  "rotorblattenteisungssystem",
  "auflageAbschaltungLeistungsbegrenzung",
  "auflagenAbschaltungSchallimmissionsschutzNachts",
  "auflagenAbschaltungSchallimmissionsschutzTagsueber",
  "auflagenAbschaltungSchattenwurf",
  "auflagenAbschaltungTierschutz",
  "auflagenAbschaltungEiswurf",
  "auflagenAbschaltungSonstige",
  "nachtkennzeichnung",
  "buergerenergie",
  "pumpbetriebKontinuierlichRegelbar",
]);

/** In der Karte zuerst sichtbar; Rest hinter „Mehr anzeigen“. */
export const FIRESTORE_DETAIL_PREVIEW_KEYS = [
  "nameStromerzeugungseinheit",
  "technologie",
  "nettonennleistungKw",
] as const;

/** Vorschau für Roh-Properties aus der PMTiles-Kachel (kein MaStR-Feld „Technologie“). */
export const TILE_DETAIL_PREVIEW_KEYS = [
  "name",
  "energy_type",
  "power",
  "operator",
  "start_date",
  "entsoe_eic",
] as const;

/** Felder mit dedizierter UI (Foto-Block) — nicht in der Property-Liste. */
export const TILE_DETAIL_HIDDEN_KEYS = [
  "image_url",
  "image_credit",
  "image_license",
  "image_source_url",
  "image_license_url",
  "image_sha1",
  "photo_catalog_qid",
  "photo_catalog_plant_id",
  "photo_catalog_source_keys",
  "image_provider",
  "image_kind",
  "image_acquired_at",
] as const;

/** Sync-Feld „technologie“ (Kurz-String wie wind, combustion), keine Katalog-ID. */
const FIRESTORE_KEY_PRIORITY = [
  "nameStromerzeugungseinheit",
  "mastrNummer",
  "technologie",
  "technologieId",
  "windAnLandOderAufSee",
  "hersteller",
  "nameWindpark",
  "energietraeger",
  "hauptbrennstoff",
  "nettonennleistungKw",
  "bruttoleistungKw",
  "betriebsstatus",
  "systemstatus",
  "inbetriebnahme",
  "ort",
  "plz",
  "gemeinde",
  "landkreis",
  "bundeslandId",
  "land",
  "lat",
  "lon",
];

function detailMessage(leaf: string, locale: SupportedLocale, fallback?: string): string {
  const key = `mastr.${leaf}` as TranslationKey;
  const value = translate(key, locale);
  return value === key ? fallback ?? leaf : value;
}

export function labelForDetailKey(
  key: string,
  source: "tile" | "firestore",
  locale: SupportedLocale = getClientLocale(),
): string {
  const prefix = source === "tile" ? "tile" : "field";
  const messageKey = `${prefix}_${key}`;
  const value = detailMessage(messageKey, locale, "");
  if (value) return value;
  return translate("mastr.unknownField" as TranslationKey, locale, { name: key });
}

function parseCatalogNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && /^\d+$/.test(v.trim())) return parseInt(v, 10);
  return null;
}

export type FormattedDetailRow = {
  label: string;
  value: string;
  /** Zusatzzeile (z. B. Katalogtext). */
  hint?: string;
  /** Klickbarer Link (Webseite, E-Mail, Wikipedia …). */
  href?: string;
  external?: boolean;
};

export function formatDetailRow(key: string, v: unknown, source: "tile" | "firestore", locale: SupportedLocale = getClientLocale()): FormattedDetailRow {
  const label = labelForDetailKey(key, source, locale);

  if (v === null || v === undefined || v === "") {
    return { label, value: "—" };
  }

  if (
    typeof v === "object" &&
    v !== null &&
    "toDate" in v &&
    typeof (v as { toDate: () => Date }).toDate === "function"
  ) {
    try {
      const d = (v as { toDate: () => Date }).toDate();
      if (!Number.isNaN(d.getTime())) {
        return {
          label,
          value: formatLocalDateTimeShort(d, locale),
        };
      }
    } catch {
      /* fallthrough */
    }
  }

  if (source === "firestore" && key === "technologie" && typeof v === "string") {
    const raw = v.trim();
    const de = detailMessage(`technology_${raw.toLowerCase()}`, locale, raw);
    return { label, value: de };
  }

  if (source === "tile" && key === "energy_type") {
    const s = String(v).toLowerCase();
    const de = detailMessage(`energy_${s}`, locale, String(v));
    return { label, value: de };
  }

  if (source === "tile" && key === "method") {
    const s = String(v).toLowerCase();
    const de = detailMessage(`method_${s}`, locale, String(v));
    return { label, value: de };
  }

  if ((source === "tile" && key === "country") || (key === "land" && typeof v === "string" && !/^\d+$/.test(v))) {
    return { label, value: localizeRegionName(String(v), locale) };
  }

  if (source === "tile" && key === "website") {
    const raw = String(v).trim();
    const href = raw.match(/^https?:\/\//i) ? raw : `https://${raw}`;
    return { label, value: raw, href, external: true };
  }

  if (source === "tile" && key === "email") {
    const raw = String(v).trim();
    return { label, value: raw, href: `mailto:${raw}` };
  }

  if (source === "tile" && (key === "phone" || key === "fax")) {
    const raw = String(v).trim();
    const tel = raw.replace(/[^\d+]/g, "");
    return { label, value: raw, href: tel ? `tel:${tel}` : undefined };
  }

  if (source === "tile" && key === "wikipedia_url") {
    const raw = String(v).trim();
    return { label, value: detailMessage("openArticle", locale), href: raw, external: true };
  }

  if (source === "tile" && key === "power") {
    const n = typeof v === "number" ? v : parseFloat(String(v));
    return {
      label,
      value: Number.isFinite(n) ? formatPowerKw(n, locale) : String(v),
    };
  }

  if (source === "tile" && key === "voltage") {
    return { label, value: formatOsmVoltage(String(v), locale) };
  }

  if (BOOLEAN_KEYS.has(key)) {
    if (typeof v === "string" && /^(true|false)$/i.test(v.trim())) {
      return { label, value: detailMessage(v.trim().toLowerCase() === "true" ? "yes" : "no", locale) };
    }
    const n = parseCatalogNumber(v);
    if (n === 0 || n === 1) {
      return { label, value: detailMessage(n === 1 ? "yes" : "no", locale) };
    }
  }

  const kwField =
    key.endsWith("Kw") ||
    key.endsWith("KW") ||
    key === "bruttoleistungKw" ||
    key === "nettonennleistungKw" ||
    key === "thermischeLeistungKw";
  if (kwField && typeof v === "number" && Number.isFinite(v)) {
    return { label, value: formatPowerKw(v, locale) };
  }
  if (kwField && typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) {
    const n = parseFloat(v);
    return { label, value: formatPowerKw(n, locale) };
  }

  const isoDateLike =
    typeof v === "string" &&
    (/^\d{4}-\d{2}-\d{2}/.test(v) || /^\d{4}-\d{2}-\d{2}T/.test(v));
  if (isoDateLike) {
    try {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) {
        return {
          label,
          value: formatLocalDateTimeShort(d, locale),
        };
      }
    } catch {
      /* fallthrough */
    }
  }

  if (
    source === "firestore" &&
    MASTR_KATALOG_FIELD_KEYS.has(key) &&
    !MASTR_NEVER_KATALOG_KEYS.has(key)
  ) {
    const id = parseCatalogNumber(v);
    if (id !== null) {
      const meta = lookupMastrKatalogDetailed(id, locale);
      if (meta) {
        const hintParts = [translate("mastr.catalogId" as TranslationKey, locale, { id })];
        if (meta.categoryName) hintParts.push(meta.categoryName);
        return {
          label,
          value: meta.label,
          hint: hintParts.join(" · "),
        };
      }
    }
  }

  if (typeof v === "boolean") {
    return { label, value: detailMessage(v ? "yes" : "no", locale) };
  }

  return { label, value: typeof v === "string" && MASTR_KATALOG_FIELD_KEYS.has(key) ? localizeMastrCatalogValue(v, locale) : formatScalar(v, locale) };
}

function formatScalar(v: unknown, locale: SupportedLocale): string {
  if (typeof v === "number") return Number.isFinite(v) ? formatDecimal(v, 6, locale) : "—";
  if (typeof v === "boolean") return detailMessage(v ? "yes" : "no", locale);
  return String(v);
}

/** OSM-Spannung: oft Volt (110000) oder Semikolon-Liste. */
function formatOsmVoltage(raw: string, locale: SupportedLocale): string {
  const parts = raw.split(";");
  const formatted = parts
    .map((part) => {
      const digits: string[] = [];
      for (const ch of part.trim()) {
        if ((ch >= "0" && ch <= "9") || ch === ".") digits.push(ch);
      }
      if (!digits.length) return part.trim();
      const n = parseFloat(digits.join(""));
      if (!Number.isFinite(n) || n <= 0) return part.trim();
      const volts = n < 1_000 ? n * 1_000 : n;
      if (volts >= 1_000_000) {
        return `${formatDecimal(volts / 1_000_000, 6, locale)} MV`;
      }
      if (volts >= 1_000) {
        return `${formatDecimal(volts / 1_000, 6, locale)} kV`;
      }
      return `${formatDecimal(volts, 6, locale)} V`;
    })
    .filter(Boolean);
  return formatted.length ? formatted.join(" · ") : raw;
}

export function sortDetailKeys(keys: string[], source: "tile" | "firestore"): string[] {
  const priority =
    source === "firestore"
      ? FIRESTORE_KEY_PRIORITY
      : [
          "name",
          "official_name",
          "energy_type",
          "method",
          "power",
          "output_steam",
          "operator",
          "start_date",
          "address",
          "website",
          "email",
          "phone",
          "fax",
          "wikipedia_url",
          "entsoe_eic",
          "cluster_count",
          "id",
        ];
  const idx = (k: string) => {
    const i = priority.indexOf(k);
    return i === -1 ? 999 : i;
  };
  return [...keys].sort((a, b) => {
    const d = idx(a) - idx(b);
    if (d !== 0) return d;
    return a.localeCompare(b, "de");
  });
}
