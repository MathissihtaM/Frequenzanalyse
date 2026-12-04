import "@/lib/i18n/ns/figures";

import { formatDecimal, formatInt, formatLocalDate, formatPowerKwParts, type PowerUnit } from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { sortDetailKeys } from "@/lib/mastr-detail-display";
import { lookupMastrKatalogDetailed, localizeMastrCatalogValue } from "@/lib/mastr-katalog";

const MASTR_FIELD_LABEL_KEYS: Record<string, TranslationKey> = {
  mastrNr: "figures.field_mastrNr",
  lage: "figures.field_location",
  hersteller: "figures.field_manufacturer",
  nabenhoehe: "figures.field_hubRotor",
  rotordurchmesser: "figures.field_hubRotor",
  nameWindpark: "figures.field_windPark",
  modulanzahl: "figures.field_modulesOrientation",
  ausrichtung: "figures.field_modulesOrientation",
  hauptbrennstoff: "figures.field_mainFuel",
  energietraeger: "figures.field_energyCarrier",
  typenbezeichnung: "figures.field_typeDesignation",
  thermischeLeistungKw: "figures.field_thermalCapacity",
  biomasseart: "figures.field_biomassType",
  artDerWasserkraftanlage: "figures.field_hydroPlantType",
  nutzbareSpeicherkapazitaet: "figures.field_storageCapacity",
  batterietechnologie: "figures.field_batteryTech",
  technologieLabel: "figures.field_technology",
  betreiberName: "figures.field_operator",
  netzbetreiberName: "figures.field_gridOperator",
  inbetriebnahme: "figures.field_commissioningDate",
};

export function getMastrFieldLabel(field: string, locale: SupportedLocale = "de"): string {
  const key = MASTR_FIELD_LABEL_KEYS[field];
  return key ? translate(key, locale) : field;
}

function emDash(locale: SupportedLocale): string {
  return translate("figures.emDash", locale);
}

function unknownLabel(locale: SupportedLocale): string {
  return translate("figures.unknown", locale);
}

function energyTypeLabel(key: string, locale: SupportedLocale): string {
  const tKey = `figures.energy_${key}` as TranslationKey;
  const label = translate(tKey, locale);
  return label === tKey ? translate("figures.generationFallback", locale) : label;
}

function monthAbbrev(month: string, locale: SupportedLocale): string {
  const tKey = `figures.month_${month}` as TranslationKey;
  const label = translate(tKey, locale);
  return label === tKey ? month : label;
}

export type MapClusterFirestoreRow = {
  unitId: string;
  data: Record<string, unknown> | null;
  loadErr?: string;
};

export type MapClusterUnitRow = {
  unitId: string;
  mastrNr: string;
  name: string;
  nettoKw: number | null;
  inbetriebnahme: string | null;
  lage: string;
  hersteller: string;
  modulanzahl: number | null;
  ausrichtung: string;
  nabenhoehe: string;
  rotordurchmesser: string;
  energyTypeKey: string;
  hauptbrennstoff: string;
  energietraeger: string;
  typenbezeichnung: string;
  thermischeLeistungKw: string;
  biomasseart: string;
  artDerWasserkraftanlage: string;
  nutzbareSpeicherkapazitaet: string;
  batterietechnologie: string;
  technologieLabel: string;
  nameWindpark: string;
  /** Aufgelöster Betreibername (aus betreiberName-Feld oder leer). */
  betreiberName: string;
  /** Aufgelöster Netzbetreiber (aus netzbetreiberName-Feld oder leer). */
  netzbetreiberName: string;
  /** Regelzone (TSO-Abkürzung, z. B. „50Hertz"). */
  regelzone: string;
  rawData: Record<string, unknown> | null;
  loadErr?: string;
};

export type UnitPreviewFact = {
  label: string;
  value: string;
  mono?: boolean;
  /** Firestore-Keys für „weitere MaStR-Felder“-Ausschluss. */
  sourceKeys?: string[];
};

/** Bereits in der Popup-Facts-Grid bzw. Hero sichtbare Firestore-Keys — nicht nochmal in „weitere Felder“. */
const POPUP_SHOWN_MASTR_KEYS = new Set([
  "nameStromerzeugungseinheit",
  "nettonennleistungKw",
  "mastrNummer",
  "inbetriebnahme",
  "betreiberMastrNummer",
  "betreiberName",
  "betreiberNameLower",
  "betreiberSearchTokens",
  "netzbetreiberMastrNummer",
  "netzbetreiberName",
  "regelzone",
  "windAnLandOderAufSee",
  "artDerSolaranlage",
]);

export function popupExtraMastrKeys(data: Record<string, unknown>, excludeKeys: string[] = []): string[] {
  const excluded = new Set([...POPUP_SHOWN_MASTR_KEYS, ...excludeKeys]);
  const keys = Object.keys(data).filter((k) => {
    const v = data[k];
    return v != null && String(v).trim() !== "" && !excluded.has(k);
  });
  return sortDetailKeys(keys, "firestore");
}

export type MapClusterLageSegment = {
  lage: string;
  count: number;
  kw: number;
  color: string;
};

export type MapClusterPopupModel = {
  isCluster: boolean;
  energyTypeKey: string;
  iconKey: string;
  energyTypeLabel: string;
  title: string;
  ortsteil: string;
  bundesland: string;
  locationLabel: string;
  coords: { lat: number; lon: number };
  unitCount: number;
  nennleistungKw: number | null;
  ibnRange: { min: string; max: string } | null;
  lageBreakdown: MapClusterLageSegment[];
  units: MapClusterUnitRow[];
};

const TILE_ENERGY_TYPE_DE: Record<string, string> = {
  wind: "wind",
  pv: "pv",
  solar: "solar",
  biomass: "biomass",
  hydro: "hydro",
  combustion: "combustion",
  nuclear: "nuclear",
  storage: "storage",
  gsgk: "gsgk",
};

const LAGE_COLORS = ["#f59e0b", "#fbbf24", "#fcd34d", "#d97706", "#92400e"];

function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) return parseFloat(v.trim());
  return null;
}

function parseCatalogNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && /^\d+$/.test(v.trim())) return parseInt(v.trim(), 10);
  return null;
}

function katalogLabel(key: string, v: unknown, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const raw = str(v);
  if (!raw) return dash;
  const id = parseCatalogNumber(v);
  if (id != null) {
    const resolved = lookupMastrKatalogDetailed(id, locale);
    if (resolved?.label) return resolved.label;
  }
  return localizeMastrCatalogValue(raw, locale);
}

export function fmtMapKw(
  kw: number | null | undefined,
  locale?: SupportedLocale,
): { value: string; unit: PowerUnit } {
  return formatPowerKwParts(kw, locale);
}

export function fmtMapDate(iso: string | null | undefined, locale: SupportedLocale = "de"): string {
  const dash = emDash(locale);
  if (!iso) return dash;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return formatLocalDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), locale);
  return iso.slice(0, 10);
}

export function fmtMapIbnMonth(iso: string | null | undefined, locale: SupportedLocale = "de"): string {
  const dash = emDash(locale);
  if (!iso) return dash;
  return iso.slice(0, 7);
}

export function fmtMapIbnRange(
  range: { min: string; max: string } | null,
  locale: SupportedLocale = "de",
): string {
  const dash = emDash(locale);
  if (!range) return dash;
  const fmt = (ym: string) => {
    const [y, m] = ym.split("-");
    return `${monthAbbrev(m, locale)} ${y}`;
  };
  const [yMin, mMin] = range.min.split("-");
  const [yMax, mMax] = range.max.split("-");
  if (yMin === yMax) {
    return `${monthAbbrev(mMin, locale)}–${monthAbbrev(mMax, locale)} ${yMin}`;
  }
  return `${fmt(range.min)} — ${fmt(range.max)}`;
}

export function fmtMapCoords(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(5)}°${ns} ${Math.abs(lon).toFixed(5)}°${ew}`;
}

export function mastrUnitHref(mastrNr: string): string {
  const id = mastrNr.trim();
  if (!id) return "https://www.marktstammdatenregister.de/MaStR/";
  // Public detail URLs require an internal numeric ID; search resolves a MaStR number.
  return `https://www.marktstammdatenregister.de/MaStR/suche/${encodeURIComponent(id)}`;
}

function resolveLage(data: Record<string, unknown>, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const solar = katalogLabel("artDerSolaranlage", data.artDerSolaranlage, locale);
  if (solar !== dash) return solar;
  const wind = katalogLabel("windAnLandOderAufSee", data.windAnLandOderAufSee, locale);
  if (wind !== dash) return wind;
  const tech = str(data.technologie);
  if (tech) return energyTypeLabel(tech.toLowerCase(), locale);
  return dash;
}

function resolveLocation(
  data: Record<string, unknown> | null,
  lngLat: [number, number],
  locale: SupportedLocale,
): string {
  if (data) {
    const parts = [
      str(data.ort) || str(data.gemeinde),
      katalogLabel("bundeslandId", data.bundeslandId, locale),
    ].filter((p) => p && p !== emDash(locale));
    if (parts.length) return parts.join(", ");
  }
  return fmtMapCoords(lngLat[1], lngLat[0]);
}

function resolveAusrichtung(data: Record<string, unknown>, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const az = katalogLabel("hauptausrichtung", data.hauptausrichtung, locale);
  return az === dash ? "" : az;
}

function fmtMeter(v: unknown, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const n = num(v);
  if (n == null) return dash;
  return `${formatInt(n, locale)} m`;
}

function fmtKwField(kw: unknown, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const n = num(kw);
  if (n == null) return dash;
  const f = fmtMapKw(n, locale);
  return `${f.value} ${f.unit}`;
}

function fmtKwh(v: unknown, locale: SupportedLocale): string {
  const dash = emDash(locale);
  const n = num(v);
  if (n == null) return dash;
  return `${formatInt(n, locale)} kWh`;
}

function fmtModuleCount(v: number | null, locale: SupportedLocale): string {
  const dash = emDash(locale);
  if (v == null) return dash;
  return formatDecimal(v, 0, locale);
}

function hasValue(v: string | null | undefined, locale: SupportedLocale): v is string {
  return !!v && v !== emDash(locale);
}

function joinValues(a: string, b: string, locale: SupportedLocale, sep = " / "): string | null {
  const dash = emDash(locale);
  const vA = hasValue(a, locale);
  const vB = hasValue(b, locale);
  if (!vA && !vB) return null;
  return `${vA ? a : dash}${sep}${vB ? b : dash}`;
}

function resolveUnitEnergyIconKey(data: Record<string, unknown>, fallback: string): string {
  const tech = str(data.technologie).toLowerCase();
  if (tech) return tileEnergyIconKey(tech);
  return tileEnergyIconKey(fallback);
}

function typeSpecificPreviewFacts(unit: MapClusterUnitRow, locale: SupportedLocale): UnitPreviewFact[] {
  switch (unit.energyTypeKey) {
    case "wind": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.hersteller, locale)) {
        facts.push({
          label: getMastrFieldLabel("hersteller", locale),
          value: unit.hersteller,
          sourceKeys: ["hersteller"],
        });
      }
      const hub = joinValues(unit.nabenhoehe, unit.rotordurchmesser, locale);
      if (hub) {
        facts.push({
          label: getMastrFieldLabel("nabenhoehe", locale),
          value: hub,
          mono: true,
          sourceKeys: ["nabenhoehe", "rotordurchmesser"],
        });
      }
      if (hasValue(unit.nameWindpark, locale)) {
        facts.push({
          label: getMastrFieldLabel("nameWindpark", locale),
          value: unit.nameWindpark,
          sourceKeys: ["nameWindpark"],
        });
      }
      return facts;
    }
    case "pv": {
      const facts: UnitPreviewFact[] = [];
      const dash = emDash(locale);
      const modules = joinValues(
        fmtModuleCount(unit.modulanzahl, locale),
        unit.ausrichtung || dash,
        locale,
      );
      if (modules && (unit.modulanzahl != null || hasValue(unit.ausrichtung, locale))) {
        facts.push({
          label: getMastrFieldLabel("modulanzahl", locale),
          value: modules,
          mono: true,
          sourceKeys: ["modulanzahl", "anzahlModule", "hauptausrichtung"],
        });
      }
      if (hasValue(unit.hersteller, locale)) {
        facts.push({
          label: getMastrFieldLabel("hersteller", locale),
          value: unit.hersteller,
          sourceKeys: ["hersteller"],
        });
      }
      return facts;
    }
    case "combustion": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.hauptbrennstoff, locale)) {
        facts.push({
          label: getMastrFieldLabel("hauptbrennstoff", locale),
          value: unit.hauptbrennstoff,
          sourceKeys: ["hauptbrennstoff"],
        });
      }
      if (hasValue(unit.energietraeger, locale)) {
        facts.push({
          label: getMastrFieldLabel("energietraeger", locale),
          value: unit.energietraeger,
          sourceKeys: ["energietraeger"],
        });
      }
      if (hasValue(unit.typenbezeichnung, locale)) {
        facts.push({
          label: getMastrFieldLabel("typenbezeichnung", locale),
          value: unit.typenbezeichnung,
          sourceKeys: ["typenbezeichnung"],
        });
      }
      if (hasValue(unit.thermischeLeistungKw, locale)) {
        facts.push({
          label: getMastrFieldLabel("thermischeLeistungKw", locale),
          value: unit.thermischeLeistungKw,
          mono: true,
          sourceKeys: ["thermischeLeistungKw"],
        });
      }
      return facts;
    }
    case "bio": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.biomasseart, locale)) {
        facts.push({
          label: getMastrFieldLabel("biomasseart", locale),
          value: unit.biomasseart,
          sourceKeys: ["biomasseart"],
        });
      }
      if (hasValue(unit.hauptbrennstoff, locale)) {
        facts.push({
          label: getMastrFieldLabel("hauptbrennstoff", locale),
          value: unit.hauptbrennstoff,
          sourceKeys: ["hauptbrennstoff"],
        });
      }
      if (hasValue(unit.thermischeLeistungKw, locale)) {
        facts.push({
          label: getMastrFieldLabel("thermischeLeistungKw", locale),
          value: unit.thermischeLeistungKw,
          mono: true,
          sourceKeys: ["thermischeLeistungKw"],
        });
      }
      return facts;
    }
    case "hydro": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.artDerWasserkraftanlage, locale)) {
        facts.push({
          label: getMastrFieldLabel("artDerWasserkraftanlage", locale),
          value: unit.artDerWasserkraftanlage,
          sourceKeys: ["artDerWasserkraftanlage"],
        });
      }
      if (hasValue(unit.hersteller, locale)) {
        facts.push({
          label: getMastrFieldLabel("hersteller", locale),
          value: unit.hersteller,
          sourceKeys: ["hersteller"],
        });
      }
      return facts;
    }
    case "storage": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.nutzbareSpeicherkapazitaet, locale)) {
        facts.push({
          label: getMastrFieldLabel("nutzbareSpeicherkapazitaet", locale),
          value: unit.nutzbareSpeicherkapazitaet,
          mono: true,
          sourceKeys: ["nutzbareSpeicherkapazitaet"],
        });
      }
      if (hasValue(unit.batterietechnologie, locale)) {
        facts.push({
          label: getMastrFieldLabel("batterietechnologie", locale),
          value: unit.batterietechnologie,
          sourceKeys: ["batterietechnologie"],
        });
      } else if (hasValue(unit.technologieLabel, locale)) {
        facts.push({
          label: getMastrFieldLabel("technologieLabel", locale),
          value: unit.technologieLabel,
          sourceKeys: ["technologieId"],
        });
      }
      return facts;
    }
    case "gsgk": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.technologieLabel, locale)) {
        facts.push({
          label: getMastrFieldLabel("technologieLabel", locale),
          value: unit.technologieLabel,
          sourceKeys: ["technologieId"],
        });
      }
      if (hasValue(unit.hauptbrennstoff, locale)) {
        facts.push({
          label: getMastrFieldLabel("hauptbrennstoff", locale),
          value: unit.hauptbrennstoff,
          sourceKeys: ["hauptbrennstoff"],
        });
      }
      return facts;
    }
    case "nuclear": {
      const facts: UnitPreviewFact[] = [];
      if (hasValue(unit.typenbezeichnung, locale)) {
        facts.push({
          label: getMastrFieldLabel("typenbezeichnung", locale),
          value: unit.typenbezeichnung,
          sourceKeys: ["typenbezeichnung"],
        });
      }
      if (hasValue(unit.hersteller, locale)) {
        facts.push({
          label: getMastrFieldLabel("hersteller", locale),
          value: unit.hersteller,
          sourceKeys: ["hersteller"],
        });
      }
      return facts;
    }
    default:
      return [];
  }
}

export function unitPreviewFacts(
  unit: MapClusterUnitRow,
  variant: "single" | "detail",
  locale: SupportedLocale = "de",
): { facts: UnitPreviewFact[]; shownKeys: string[] } {
  const facts: UnitPreviewFact[] = [];
  const shownKeys: string[] = [];
  const dash = emDash(locale);

  const push = (fact: UnitPreviewFact) => {
    facts.push(fact);
    if (fact.sourceKeys?.length) shownKeys.push(...fact.sourceKeys);
  };

  if (variant === "detail") {
    push({
      label: getMastrFieldLabel("mastrNr", locale),
      value: unit.mastrNr || dash,
      mono: true,
      sourceKeys: ["mastrNummer"],
    });
    if (hasValue(unit.lage, locale)) {
      push({
        label: getMastrFieldLabel("lage", locale),
        value: unit.lage,
        sourceKeys: ["windAnLandOderAufSee", "artDerSolaranlage", "technologie"],
      });
    }
  }

  for (const fact of typeSpecificPreviewFacts(unit, locale)) push(fact);

  if (variant === "single") {
    push({
      label: getMastrFieldLabel("inbetriebnahme", locale),
      value: fmtMapDate(unit.inbetriebnahme, locale),
      mono: true,
      sourceKeys: ["inbetriebnahme"],
    });
  }

  if (hasValue(unit.betreiberName, locale) && unit.betreiberName !== unit.mastrNr) {
    push({
      label: getMastrFieldLabel("betreiberName", locale),
      value: unit.betreiberName,
      sourceKeys: ["betreiberName", "betreiberMastrNummer"],
    });
  }

  if (hasValue(unit.netzbetreiberName, locale)) {
    const nbLabel =
      hasValue(unit.regelzone, locale) && unit.regelzone !== dash
        ? `${unit.netzbetreiberName} (${unit.regelzone})`
        : unit.netzbetreiberName;
    push({
      label: getMastrFieldLabel("netzbetreiberName", locale),
      value: nbLabel,
      sourceKeys: ["netzbetreiberName", "netzbetreiberMastrNummer", "regelzone"],
    });
  }

  return { facts, shownKeys };
}

function unitFromFirestore(
  row: MapClusterFirestoreRow,
  energyTypeFallback: string,
  locale: SupportedLocale,
): MapClusterUnitRow {
  const data = row.data;
  const dash = emDash(locale);
  if (!data || row.loadErr) {
    return {
      unitId: row.unitId,
      mastrNr: row.unitId,
      name: row.unitId,
      nettoKw: null,
      inbetriebnahme: null,
      lage: dash,
      hersteller: dash,
      modulanzahl: null,
      ausrichtung: "",
      nabenhoehe: dash,
      rotordurchmesser: dash,
      energyTypeKey: tileEnergyIconKey(energyTypeFallback),
      hauptbrennstoff: dash,
      energietraeger: dash,
      typenbezeichnung: dash,
      thermischeLeistungKw: dash,
      biomasseart: dash,
      artDerWasserkraftanlage: dash,
      nutzbareSpeicherkapazitaet: dash,
      batterietechnologie: dash,
      technologieLabel: dash,
      nameWindpark: dash,
      betreiberName: dash,
      netzbetreiberName: dash,
      regelzone: dash,
      rawData: null,
      loadErr: row.loadErr,
    };
  }
  return {
    unitId: row.unitId,
    mastrNr: str(data.mastrNummer) || row.unitId,
    name: str(data.nameStromerzeugungseinheit) || row.unitId,
    nettoKw: num(data.nettonennleistungKw),
    inbetriebnahme: str(data.inbetriebnahme) || null,
    lage: resolveLage(data, locale),
    hersteller: katalogLabel("hersteller", data.hersteller, locale),
    modulanzahl: num(data.modulanzahl) ?? num(data.anzahlModule),
    ausrichtung: resolveAusrichtung(data, locale),
    nabenhoehe: fmtMeter(data.nabenhoehe, locale),
    rotordurchmesser: fmtMeter(data.rotordurchmesser, locale),
    energyTypeKey: resolveUnitEnergyIconKey(data, energyTypeFallback),
    hauptbrennstoff: katalogLabel("hauptbrennstoff", data.hauptbrennstoff, locale),
    energietraeger: katalogLabel("energietraeger", data.energietraeger, locale),
    typenbezeichnung: str(data.typenbezeichnung) || dash,
    thermischeLeistungKw: fmtKwField(data.thermischeLeistungKw, locale),
    biomasseart: katalogLabel("biomasseart", data.biomasseart, locale),
    artDerWasserkraftanlage: katalogLabel("artDerWasserkraftanlage", data.artDerWasserkraftanlage, locale),
    nutzbareSpeicherkapazitaet: fmtKwh(data.nutzbareSpeicherkapazitaet, locale),
    batterietechnologie: katalogLabel("batterietechnologie", data.batterietechnologie, locale),
    technologieLabel: katalogLabel("technologieId", data.technologieId, locale),
    nameWindpark: str(data.nameWindpark) || dash,
    betreiberName: str(data.betreiberName) || str(data.betreiberMastrNummer) || dash,
    netzbetreiberName: str(data.netzbetreiberName) || str(data.netzbetreiberMastrNummer) || dash,
    regelzone: str(data.regelzone) || dash,
    rawData: data,
  };
}

function commonNamePrefix(names: string[]): string {
  if (!names.length) return "";
  if (names.length === 1) return names[0];
  const split = names.map((n) => n.trim()).filter(Boolean);
  if (!split.length) return "";
  let prefix = split[0];
  for (const name of split.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < name.length && prefix[i] === name[i]) i++;
    prefix = prefix.slice(0, i);
    if (!prefix.trim()) return split[0];
  }
  return prefix.replace(/[\s\-–,]+$/, "").trim() || split[0];
}

function computeIbnRange(units: MapClusterUnitRow[]): { min: string; max: string } | null {
  const dates = units
    .map((u) => u.inbetriebnahme)
    .filter((d): d is string => !!d && /^\d{4}-\d{2}/.test(d))
    .map((d) => d.slice(0, 7));
  if (!dates.length) return null;
  dates.sort();
  return { min: dates[0], max: dates[dates.length - 1] };
}

function computeLageBreakdown(units: MapClusterUnitRow[], locale: SupportedLocale): MapClusterLageSegment[] {
  const dash = emDash(locale);
  const unknown = unknownLabel(locale);
  const map = new Map<string, { count: number; kw: number }>();
  for (const u of units) {
    const key = u.lage && u.lage !== dash ? u.lage : unknown;
    const prev = map.get(key) ?? { count: 0, kw: 0 };
    map.set(key, {
      count: prev.count + 1,
      kw: prev.kw + (u.nettoKw ?? 0),
    });
  }
  return [...map.entries()].map(([lage, { count, kw }], i) => ({
    lage,
    count,
    kw,
    color: LAGE_COLORS[i % LAGE_COLORS.length],
  }));
}

function tileEnergyIconKey(energyKey: string): string {
  switch (energyKey) {
    case "wind":
      return "wind";
    case "biomass":
    case "bio":
      return "bio";
    case "hydro":
      return "hydro";
    case "combustion":
      return "combustion";
    case "nuclear":
      return "nuclear";
    case "storage":
      return "storage";
    case "gsgk":
      return "gsgk";
    case "pv":
    case "solar":
    default:
      return "pv";
  }
}

function tileEnergyLabel(raw: unknown, locale: SupportedLocale): { key: string; iconKey: string; label: string } {
  const key = str(raw).toLowerCase() || "pv";
  return {
    key,
    iconKey: tileEnergyIconKey(key),
    label: energyTypeLabel(TILE_ENERGY_TYPE_DE[key] ?? key, locale),
  };
}

function resolveOrtsteil(data: Record<string, unknown> | null): string {
  if (!data) return "";
  return str(data.ort) || str(data.gemeinde) || str(data.nameWindpark);
}

function resolveBundesland(data: Record<string, unknown> | null, locale: SupportedLocale): string {
  if (!data) return "";
  const dash = emDash(locale);
  const label = katalogLabel("bundeslandId", data.bundeslandId, locale);
  return label === dash ? "" : label;
}

export function buildMapClusterPopupModel(opts: {
  properties: Record<string, unknown>;
  lngLat: [number, number];
  isCluster: boolean;
  firestoreDetail: Record<string, unknown> | null;
  firestoreClusterRows: MapClusterFirestoreRow[] | null;
  locale?: SupportedLocale;
}): MapClusterPopupModel {
  const { properties, lngLat, isCluster, firestoreDetail, firestoreClusterRows } = opts;
  const locale = opts.locale ?? "de";
  const { key: energyTypeKey, iconKey, label: energyTypeLabelText } = tileEnergyLabel(
    properties.energy_type,
    locale,
  );
  const tileName = str(properties.name);
  const tilePower = num(properties.power) ?? num(properties.net_kw) ?? num(properties.power_kw);

  const units: MapClusterUnitRow[] = isCluster
    ? (firestoreClusterRows ?? []).map((row) => unitFromFirestore(row, energyTypeKey, locale))
    : firestoreDetail
      ? [unitFromFirestore({ unitId: str(properties.id) || "unit", data: firestoreDetail }, energyTypeKey, locale)]
      : [];

  const loadedUnits = units.filter((u) => !u.loadErr);
  const title = isCluster
    ? commonNamePrefix(loadedUnits.map((u) => u.name)) ||
      tileName ||
      loadedUnits[0]?.name ||
      energyTypeLabelText
    : loadedUnits[0]?.name || tileName || energyTypeLabelText;

  const locationData = isCluster
    ? loadedUnits[0]
      ? (firestoreClusterRows?.find((r) => r.unitId === loadedUnits[0].unitId)?.data ?? null)
      : null
    : firestoreDetail ?? {
        gemeinde: properties.municipality,
        bundeslandId: properties.state_id,
      };
  const ortsteil = resolveOrtsteil(locationData);
  const bundesland = resolveBundesland(locationData, locale);
  const locationLabel = [ortsteil, bundesland].filter(Boolean).join(", ") || fmtMapCoords(lngLat[1], lngLat[0]);

  const sumFromUnits = loadedUnits.reduce((acc, u) => acc + (u.nettoKw ?? 0), 0);
  const nennleistungKw = tilePower ?? (sumFromUnits > 0 ? sumFromUnits : null);
  const ibnRange = computeIbnRange(loadedUnits);
  const lageBreakdown = isCluster && loadedUnits.length > 1 ? computeLageBreakdown(loadedUnits, locale) : [];

  const clusterCountRaw = num(properties.cluster_count);
  const unitCount = isCluster
    ? Math.max(units.length, clusterCountRaw ?? 0, loadedUnits.length)
    : 1;

  return {
    isCluster,
    energyTypeKey,
    iconKey,
    energyTypeLabel: energyTypeLabelText,
    title,
    ortsteil,
    bundesland,
    locationLabel,
    coords: { lat: lngLat[1], lon: lngLat[0] },
    unitCount,
    nennleistungKw,
    ibnRange,
    lageBreakdown,
    units,
  };
}

export function clusterUnitsToCsv(model: MapClusterPopupModel, locale: SupportedLocale = "de"): string {
  const header = [
    translate("figures.csvHeader_name", locale),
    translate("figures.csvHeader_mastrNr", locale),
    translate("figures.csvHeader_location", locale),
    translate("figures.csvHeader_netCapacityKw", locale),
    translate("figures.csvHeader_commissioning", locale),
  ];
  const rows = model.units.map((u) => [
    u.name,
    u.mastrNr,
    u.lage,
    u.nettoKw != null ? String(u.nettoKw) : "",
    u.inbetriebnahme ?? "",
  ]);
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return [header, ...rows].map((r) => r.map(esc).join(";")).join("\n");
}
