import "@/lib/i18n/ns/map";
import "@/lib/i18n/ns/mastr";
import { formatDetailRow, type FormattedDetailRow } from "./mastr-detail-display";
import { formatDecimal, formatPowerKw } from "./i18n/format";
import { toBcp47, type SupportedLocale } from "./i18n/locales";
import { translate } from "./i18n/translate";
import type { TranslationKey } from "./i18n/messages.generated";
import { localizeMastrCatalogValue, lookupMastrKatalogDetailed } from "./mastr-katalog";
import { gridEntityOrigins, gridTileSourceCredits, safeGridSourceUrl, type GridEntity, type GridSourceCredit } from "./grid-data";

export type GridTechnicalRow = FormattedDetailRow & { key: string };
export type CompactGridSource = { key: string; label: string; source_ids: string[]; href: string | null; title: string };

function number(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string" || !/^\d+(?:[.,]\d+)?$/.test(value.trim())) return null;
  return Number(value.trim().replace(",", "."));
}

function first(properties: Record<string, unknown>, keys: readonly string[]): unknown {
  return keys.map((key) => properties[key]).find((value) => value != null && value !== "" &&
    (typeof value === "number" || typeof value === "boolean" || (typeof value === "string" && value.trim() !== "")));
}

function firstNumber(properties: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) { const value = number(properties[key]); if (value !== null) return value; }
  return null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function voltage(value: unknown, locale: SupportedLocale): string | null {
  let list = value;
  if (typeof list === "string" && list.trim().startsWith("[")) {
    try { list = JSON.parse(list); } catch { return null; }
  }
  const values = Array.isArray(list) ? list : typeof list === "string" ? list.split(/[;/]/) : [list];
  const volts: number[] = [];
  for (const entry of values) {
    const match = /^(\d+(?:[.,]\d+)?)\s*(MV|kV|V)?$/i.exec(String(entry ?? "").trim());
    if (!match) continue;
    const unit = (match[2] ?? "V").toLowerCase();
    const value = Number(match[1].replace(",", ".")) * (unit === "mv" ? 1e6 : unit === "kv" ? 1000 : 1);
    if (value > 0 && Number.isFinite(value) && !volts.includes(value)) volts.push(value);
  }
  if (!volts.length) return null;
  return volts.map((value) => value >= 1000 ? `${formatDecimal(value / 1000, 3, locale)} kV` : `${formatDecimal(value, 3, locale)} V`).join(" · ");
}

/** UI projection only: originals and all field alternatives remain unchanged in Firestore. */
export function gridTechnicalRows(properties: Record<string, unknown>, locale: SupportedLocale): GridTechnicalRow[] {
  const rows: GridTechnicalRow[] = [], de = locale === "de";
  const labelAliases: Record<string, string> = { net_capacity_kw: "nettonennleistungKw", gross_capacity_kw: "bruttoleistungKw",
    inverter_capacity_kw: "zugeordnenteWirkleistungWechselrichter", thermal_capacity_kw: "thermischeLeistungKw", pumping_input_kw: "pumpbetriebLeistungsaufnahme",
    technology: "technologie", status: "betriebsstatus", fuel: "energietraeger", storage_energy_kwh: "nutzbareSpeicherkapazitaet",
    hub_height_m: "nabenhoehe", rotor_diameter_m: "rotordurchmesser", manufacturer: "hersteller", model: "typenbezeichnung", voltage_class: "spannungsebene" };
  const add = (key: string, labelDe: string, labelEn: string, value: string | null | undefined) => {
    const message = labelAliases[key] ? `mastr.field_${labelAliases[key]}` as TranslationKey : null;
    const translated = message ? translate(message, locale) : null;
    if (value != null && value !== "") rows.push({ key, label: translated && translated !== message ? translated : de ? labelDe : labelEn, value });
  };
  const known = (key: string, value: unknown, source: "tile" | "firestore" = "tile") => {
    if (value != null && value !== "") rows.push({ key, ...formatDetailRow(key, value, source, locale) });
  };
  const capacity = firstNumber(properties, ["capacity_kw", "power", "net_capacity_kw", "nettonennleistungKw", "gross_capacity_kw", "bruttoleistungKw"]);
  const basis = properties.capacity_basis;
  if (capacity !== null) {
    const label = basis === "net" ? "nettonennleistungKw" : basis === "gross" ? "bruttoleistungKw" : "power";
    rows.push({ key: "capacity_kw", ...formatDetailRow(label, capacity, label === "power" ? "tile" : "firestore", locale) });
  }
  const powerExtras: [string, string[], string, string][] = [
    ["net_capacity_kw", ["net_capacity_kw", "nettonennleistungKw"], "Nettonennleistung", "Net capacity"],
    ["gross_capacity_kw", ["gross_capacity_kw", "bruttoleistungKw"], "Bruttoleistung", "Gross capacity"],
    ["inverter_capacity_kw", ["inverter_capacity_kw", "zugeordnenteWirkleistungWechselrichter"], "Wechselrichterleistung", "Inverter capacity"],
    ["thermal_capacity_kw", ["thermal_capacity_kw", "thermischeLeistungKw"], "Thermische Leistung", "Thermal capacity"],
    ["pumping_input_kw", ["pumping_input_kw", "pumpbetriebLeistungsaufnahme"], "Pumpleistung", "Pumping input"],
  ];
  for (const [key, aliases, labelDe, labelEn] of powerExtras) {
    const value = firstNumber(properties, aliases);
    if (value !== null && (!["net_capacity_kw", "gross_capacity_kw"].includes(key) || value !== capacity)) add(key, labelDe, labelEn, formatPowerKw(value, locale));
  }
  const technology = text(first(properties, ["energy_type", "technology", "technologie", "generation_technology"]));
  if (technology) {
    const key = `map.energy_${technology.toLowerCase()}` as TranslationKey;
    const translated = translate(key, locale);
    const legacy = formatDetailRow("energy_type", technology, "tile", locale);
    add("technology", "Technologie", "Technology", translated !== key ? translated : legacy.value);
  }
  const status = first(properties, ["status_source", "operating_status", "operational_status", "registry_status", "status", "betriebsstatus"]);
  if (status != null) {
    const raw = String(status), normalized = raw.toLowerCase().replace(/[ -]/g, "_");
    const canonical: Record<string, string> = { active: "In Betrieb", operational: "In Betrieb", in_operation: "In Betrieb", operating: "In Betrieb", in_service: "In Betrieb",
      decommissioned: "Endgültig stillgelegt", retired: "Endgültig stillgelegt" };
    add("status", "Betriebsstatus", "Operating status", localizeMastrCatalogValue(canonical[normalized] ?? raw, locale));
  }
  const fuel = text(first(properties, ["fuel_source", "fuel", "hauptbrennstoff"]));
  add("fuel", "Energieträger", "Fuel", fuel ? localizeMastrCatalogValue(fuel, locale) : null);
  known("operator", first(properties, ["operator", "owner", "network_operator"]));
  const storage = firstNumber(properties, ["storage_energy_kwh", "storage_capacity_kwh", "energy_capacity_kwh", "nutzbareSpeicherkapazitaet"]);
  if (storage !== null) add("storage_energy_kwh", "Speicherkapazität", "Storage capacity", `${formatDecimal(storage >= 1000 ? storage / 1000 : storage, 3, locale)} ${storage >= 1000 ? "MWh" : "kWh"}`);
  for (const [key, aliases, labelDe, labelEn] of [
    ["hub_height_m", ["hub_height_m", "nabenhoehe", "Nabenhoehe"], "Nabenhöhe", "Hub height"],
    ["rotor_diameter_m", ["rotor_diameter_m", "rotordurchmesser", "Rotordurchmesser"], "Rotordurchmesser", "Rotor diameter"],
  ] as const) {
    const value = firstNumber(properties, aliases);
    if (value !== null) add(key, labelDe, labelEn, `${formatDecimal(value, 2, locale)} m`);
  }
  const commissioning = first(properties, ["commissioning_date", "commissioned_date", "start_date", "inbetriebnahme", "commissioning_year", "commissioned_year"]);
  if (commissioning != null) {
    const raw = String(commissioning), iso = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(raw);
    let value = raw;
    if (iso) {
      const date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
      if (date.getUTCFullYear() === Number(iso[1]) && date.getUTCMonth() === Number(iso[2]) - 1 && date.getUTCDate() === Number(iso[3])) {
        value = new Intl.DateTimeFormat(toBcp47(locale), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(date);
      }
    }
    rows.push({ key: "start_date", label: formatDetailRow("start_date", raw, "tile", locale).label, value });
  }
  known("ref", first(properties, ["ref", "reference", "feeder_code", "circuit_name"]));
  const voltageValue = [properties.voltage_levels_v, properties.voltage_v, properties.voltage].map((value) => voltage(value, locale)).find(Boolean);
  add("voltage_v", "Spannung", "Voltage", voltageValue);
  add("secondary_voltage_v", "Sekundärspannung", "Secondary voltage", voltage(properties.secondary_voltage_v, locale));
  const voltageClass = text(first(properties, ["voltage_class", "electrical_class", "voltage_class_source", "grid_connection_voltage_class"]));
  // Lines and cables already show their voltage (and their legend colour encodes the class),
  // so the coarse source class ("high", "medium", …) is only noise there.
  const isLine = /^(line|cable|minor_line|busbar)$/.test(String(properties.entity_type ?? "").toLowerCase());
  if (voltageClass && !isLine) {
    const classes: Record<string, [string, string]> = { lv: ["Niederspannung", "Low voltage"], mv: ["Mittelspannung", "Medium voltage"],
      hv: ["Hochspannung", "High voltage"], ehv: ["Höchstspannung", "Extra-high voltage"], hta: ["Mittelspannung (HTA)", "Medium voltage (HTA)"], bt: ["Niederspannung (BT)", "Low voltage (BT)"],
      low: ["Niederspannung", "Low voltage"], medium: ["Mittelspannung", "Medium voltage"], high: ["Hochspannung", "High voltage"],
      extra_high: ["Höchstspannung", "Extra-high voltage"], "extra-high": ["Höchstspannung", "Extra-high voltage"] };
    add("voltage_class", "Spannungsebene", "Voltage class", classes[voltageClass.toLowerCase()]?.[de ? 0 : 1] ?? voltageClass);
  }
  const apparentKva = firstNumber(properties, ["rated_kva", "rated_capacity_kva", "rated_power_kva", "capacity_kva"]);
  const apparentMva = firstNumber(properties, ["nominal_power_mva", "rated_power_mva"]);
  const apparent = apparentKva ?? (apparentMva !== null ? apparentMva * 1000 : null);
  if (apparent !== null) add("capacity_kva", "Scheinleistung", "Apparent power", `${formatDecimal(apparent >= 1000 ? apparent / 1000 : apparent, 3, locale)} ${apparent >= 1000 ? "MVA" : "kVA"}`);
  const frequency = firstNumber(properties, ["frequency", "frequency_hz"]);
  if (frequency !== null) add("frequency", "Frequenz", "Frequency", `${formatDecimal(frequency, 3, locale)} Hz`);
  const current = text(first(properties, ["current_type", "current"]));
  if (current) add("current_type", "Stromart", "Current type", /^(dc|hvdc)$/i.test(current) ? (de ? "Gleichstrom" : "Direct current") : /^ac$/i.test(current) ? (de ? "Wechselstrom" : "Alternating current") : current);
  for (const key of ["circuits", "cables", "wires"] as const) {
    const value = firstNumber(properties, [key]); if (value !== null) known(key, value);
  }
  const location = text(first(properties, ["location", "location_type", "placement"]));
  if (location) {
    const places: Record<string, [string, string]> = { underground: ["Unterirdisch", "Underground"], overhead: ["Freileitung", "Overhead"], underwater: ["Unter Wasser", "Underwater"] };
    add("location", "Verlegung", "Location", places[location.toLowerCase()]?.[de ? 0 : 1] ?? location);
  }
  const lengthM = firstNumber(properties, ["length_m"]), lengthKm = firstNumber(properties, ["length_km"]);
  const length = lengthM ?? (lengthKm !== null ? lengthKm * 1000 : null);
  if (length !== null) add("length", "Länge", "Length", `${formatDecimal(length >= 1000 ? length / 1000 : length, 3, locale)} ${length >= 1000 ? "km" : "m"}`);
  const manufacturerValue = first(properties, ["manufacturer", "manufacturer_source", "hersteller"]);
  const manufacturer = typeof manufacturerValue === "number" && Number.isFinite(manufacturerValue)
    ? String(manufacturerValue) : text(manufacturerValue);
  const makerId = manufacturer && /^\d+$/.test(manufacturer) ? Number(manufacturer) : null;
  const maker = makerId !== null ? lookupMastrKatalogDetailed(makerId, locale) : undefined;
  // Catalog 74 is specifically WindHersteller. Never reinterpret an arbitrary
  // number as a manufacturer using an unrelated global MaStR catalog category.
  add("manufacturer", "Hersteller", "Manufacturer", maker?.kategorieId === 74 ? maker.label : manufacturer);
  add("model", "Typ", "Model", text(first(properties, ["model", "model_source", "equipment_model", "typenbezeichnung"])));
  known("substation", first(properties, ["substation", "substation_type"]));
  return rows;
}

function stringifyMetadata(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    return [object.name, object.url].filter((part) => typeof part === "string").join(" · ");
  }
  return "";
}

/** Keep actual source IDs/licenses while combining well-known provider aliases in the small footnote. */
export function gridCompactSources(entity: GridEntity | undefined, properties: Record<string, unknown>, registry: readonly GridSourceCredit[]): CompactGridSource[] {
  const metadata = new Map(registry.map((source) => [source.id, source]));
  const candidates = entity ? gridEntityOrigins(entity).flatMap((origin) => {
    const observations = entity.observations.filter((item) => item.source_id === origin.id);
    const group = entity.render_group?.sources.filter((source) => source.source_id === origin.id) ?? [];
    const entries = [...observations, ...group];
    return (entries.length ? entries : [undefined]).map((entry) => ({ id: origin.id, name: origin.label, ...metadata.get(origin.id),
      ...(entry ? { license: entry.license, attribution: entry.attribution,
        evidence_urls: entry.evidence_urls ?? metadata.get(origin.id)?.evidence_urls ?? [] } : {}) }));
  }) : gridTileSourceCredits(properties, registry);
  const combined = new Map<string, CompactGridSource>();
  for (const source of candidates) {
    const osm = /^(osm(?:$|[-_])|openstreetmap(?:$|[-_]))/i.test(source.id);
    const mastr = /^(de-mastr(?:$|[-_])|mastr(?:$|[-_]))/i.test(source.id);
    const key = osm ? "openstreetmap" : mastr ? "mastr" : source.id;
    const label = osm ? "OpenStreetMap" : mastr ? "MaStR" : source.id === "de-nrw-lanuk-operating-wind-authority-inventory" ? "LANUK NRW" : source.name || source.id;
    const urls = (source.evidence_urls ?? []).map((entry) => safeGridSourceUrl(typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>).url : entry)).filter((url): url is string => Boolean(url));
    const licenseUrl = source.license && typeof source.license === "object" ? safeGridSourceUrl((source.license as Record<string, unknown>).url) : null;
    const href = urls.find((url) => !/\.(?:zip|pbf|sqlite|pmtiles|csv|xlsx)(?:\?|$)/i.test(url)) ?? licenseUrl ?? urls[0] ?? null;
    const details = [source.name, source.id, stringifyMetadata(source.license), stringifyMetadata(source.attribution)].filter(Boolean).join(" · ");
    const previous = combined.get(key);
    if (previous) {
      if (!previous.source_ids.includes(source.id)) previous.source_ids.push(source.id);
      if (!previous.title.split("\n").includes(details)) previous.title += `\n${details}`;
      if (!previous.href && href) previous.href = href;
    } else combined.set(key, { key, label, source_ids: [source.id], href, title: details });
  }
  return [...combined.values()];
}
