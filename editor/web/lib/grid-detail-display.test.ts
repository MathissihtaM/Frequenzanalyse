import assert from "node:assert/strict";
import { test } from "node:test";
import { gridCompactSources, gridTechnicalRows } from "./grid-detail-display.ts";
import type { GridEntity } from "./grid-data.ts";
const rows = (value: Record<string, unknown>) => new Map(gridTechnicalRows(value, "de").map((row) => [row.key, row]));
const entity = (observations: GridEntity["observations"]): GridEntity => ({ canonical_id: "g_test", entity_type: "generator", name: "Example", geometry: null,
  properties: {}, observations, admission: null, related_entities: [], quality_flags: [], matches: [] });

test("selected capacities use old power formatting, suppress alias duplicates and preserve distinct ratings", () => {
  const table = rows({ capacity_kw: 5000, capacity_basis: "net", power: 5000, net_capacity_kw: 5000, gross_capacity_kw: 5300, inverter_capacity_kw: 5100 });
  assert.equal(table.get("capacity_kw")?.label, "Nettonennleistung");
  assert.match(table.get("capacity_kw")!.value, /^5[,.]00 MW$/);
  assert.equal(table.has("net_capacity_kw"), false);
  assert.match(table.get("gross_capacity_kw")!.value, /^5[,.]30 MW$/);
  assert.match(table.get("inverter_capacity_kw")!.value, /^5[,.]10 MW$/);
  assert.equal([...table].filter(([key]) => key === "capacity_kw").length, 1);
});

test("capacity scales are kW to MW/GW without multiplying tile power again", () => {
  assert.match(rows({ power: 97.2 }).get("capacity_kw")!.value, /^97,2 kW$/);
  assert.match(rows({ capacity_kw: 1319000 }).get("capacity_kw")!.value, /^1,3 GW$/);
});

test("volts never turn a low-voltage cable into 400 kV and all voltage levels survive", () => {
  assert.equal(rows({ voltage_v: 400 }).get("voltage_v")?.value, "400 V");
  assert.equal(rows({ voltage_levels_v: '[380000,110000,110000]' }).get("voltage_v")?.value, "380 kV · 110 kV");
  assert.equal(rows({ voltage: "20 kV;400 V" }).get("voltage_v")?.value, "20 kV · 400 V");
  assert.equal(rows({ voltage_class: "MV" }).get("voltage_class")?.value, "Mittelspannung");
  assert.equal(rows({ voltage_class: "MV" }).has("voltage_v"), false);
});

test("wind, storage and cable technical fields carry the correct explicit units", () => {
  const table = rows({ hub_height_m: 125.5, rotor_diameter_m: 150, storage_energy_kwh: 12500, frequency: 0, cables: 3, circuits: 1,
    length_m: 2400, location: "underground", manufacturer_source: "Manufacturer", model_source: "Model" });
  assert.equal(table.get("hub_height_m")?.value, "125,5 m");
  assert.equal(table.get("rotor_diameter_m")?.value, "150 m");
  assert.equal(table.get("storage_energy_kwh")?.value, "12,5 MWh");
  assert.equal(table.get("frequency")?.value, "0 Hz");
  assert.equal(table.get("length")?.value, "2,4 km");
  assert.equal(table.get("location")?.value, "Unterirdisch");
  assert.equal(table.get("manufacturer")?.value, "Manufacturer");
});

test("missing and invalid values stay absent while real zero values remain visible", () => {
  const table = rows({ capacity_kw: null, power: "", hub_height_m: "unknown", rotor_diameter_m: -1, frequency: 0, storage_energy_kwh: 0,
    cables: 0, gross_capacity_kw: Infinity, voltage_v: 0, field_provenance: { raw: "debug" }, source_operator_id: "ABR1", quality_flags: [] });
  assert.equal(table.has("capacity_kw"), false);
  assert.equal(table.has("hub_height_m"), false);
  assert.equal(table.has("rotor_diameter_m"), false);
  assert.equal(table.has("voltage_v"), false);
  assert.equal(table.get("storage_energy_kwh")?.value, "0 kWh");
  assert.equal(table.get("cables")?.value, "0");
  assert.deepEqual([...table.keys()].sort(), ["cables", "frequency", "storage_energy_kwh"]);
});

test("technology/status reuse meaningful existing labels without inferring operational status from entity activity", () => {
  const table = rows({ energy_type: "combustion_lignite", technology: "combustion", status_source: "In Betrieb", status_code: "35", active: true });
  assert.equal(table.get("technology")?.value, "Braunkohle");
  assert.equal(table.get("status")?.value, "In Betrieb");
  assert.equal(rows({ active: true }).has("status"), false);
  assert.equal(rows({ energy_type: "solar" }).get("technology")?.value, "Photovoltaik");
});

test("small source footnote merges only known aliases while retaining every actual source ID and license", () => {
  const sources = gridCompactSources(entity([
    { source_id: "osm-region-europe", source_record_id: "1", source_name: "OSM Europe", license: { name: "ODbL" }, attribution: "Contributors", evidence_urls: ["https://osm.org/copyright"] },
    { source_id: "osm-region-europe", source_record_id: "2", source_name: "OSM Europe", license: { name: "Historic license" } },
    { source_id: "osm-region-asia", source_record_id: "3", source_name: "OSM Asia", license: { name: "ODbL" } },
    { source_id: "de-mastr-full-public-export", source_record_id: "SEE1", source_name: "German register", license: { name: "DL-DE-BY" } },
    { source_id: "other-official", source_record_id: "42", source_name: "Other register" },
  ]), {}, []);
  assert.deepEqual(sources.map((source) => source.label), ["OpenStreetMap", "MaStR", "Other register"]);
  assert.deepEqual(sources[0].source_ids, ["osm-region-europe", "osm-region-asia"]);
  assert.match(sources[0].title, /Historic license/);
  assert.match(sources[0].title, /ODbL/);
  assert.match(sources[1].title, /DL-DE-BY/);
});

test("tile-only network credits resolve all IDs from the shared registry and unknown sources remain named", () => {
  const sources = gridCompactSources(undefined, { source_ids: '["enedis-mv","unknown"]' }, [{ id: "enedis-mv", name: "Enedis MV", license: { name: "Open" }, attribution: "Enedis", evidence_urls: ["https://provider.example/data.csv", "https://provider.example/catalog"] }]);
  assert.deepEqual(sources.map((source) => source.label), ["Enedis MV", "unknown"]);
  assert.equal(sources[0].href, "https://provider.example/catalog");
  assert.match(sources[0].title, /Open/);
});

test("source URLs cannot turn retained provider data into executable links", () => {
  const sources = gridCompactSources(entity([{ source_id: "provider", source_record_id: "1", evidence_urls: ["javascript:alert(1)", "https://name:secret@example.org/"] }]), {}, []);
  assert.equal(sources[0].href, null);
});

test("the user's wind example localizes source values and resolves the manufacturer catalog safely", () => {
  const input = { capacity_kw: 5700, technology: "wind", status_source: "In Betrieb", fuel_source: "Wind", operator: "Operator",
    hub_height_m: 164, rotor_diameter_m: 149.1, commissioning_date: "2026-09-01T00:00:00Z", manufacturer_source: "1628", model_source: "N149/5.X TCS164" };
  const en = new Map(gridTechnicalRows(input, "en").map((row) => [row.key, row]));
  assert.equal(en.get("status")?.value, "In operation");
  assert.equal(en.get("technology")?.value, "Wind");
  assert.equal(en.get("manufacturer")?.value, "Nordex SE");
  assert.equal(new Map(gridTechnicalRows({ manufacturer: 1628 }, "en").map((row) => [row.key, row])).get("manufacturer")?.value, "Nordex SE");
  assert.equal(en.get("start_date")?.value, "01/09/2026");
  assert.equal(en.get("rotor_diameter_m")?.value, "149.1 m");
  assert.equal(en.get("hub_height_m")?.label, "Hub height");
  assert.equal(rows(input).get("start_date")?.value, "01.09.2026");
  assert.equal(input.status_source, "In Betrieb", "source records must remain unchanged");
});

test("German fuel/status values and common technical labels follow each active locale", () => {
  const input = { status_source: "In Betrieb", fuel_source: "Solare Strahlungsenergie", technology: "solar", hub_height_m: 120 };
  for (const locale of ["en", "fr", "nl"] as const) {
    const localized = new Map(gridTechnicalRows(input, locale).map((row) => [row.key, row]));
    assert.notEqual(localized.get("status")?.value, "In Betrieb");
    assert.notEqual(localized.get("fuel")?.value, "Solare Strahlungsenergie");
    assert.notEqual(localized.get("hub_height_m")?.label, "Nabenhöhe");
  }
});

test("commissioning years stay plain years and apparent transformer power stays distinct from MW", () => {
  assert.equal(rows({ commissioning_year: 1998 }).get("start_date")?.value, "1998");
  assert.equal(rows({ rated_kva: 2500 }).get("capacity_kva")?.value, "2,5 MVA");
  assert.equal(rows({ nominal_power_mva: 100 }).get("capacity_kva")?.value, "100 MVA");
  assert.equal(rows({ rated_kva: 2500 }).has("capacity_kw"), false);
  assert.equal(rows({ manufacturer_source: "2495" }).get("manufacturer")?.value, "2495", "a fuel catalog ID must not become a manufacturer name");
  assert.equal(rows({ manufacturer: 2495 }).get("manufacturer")?.value, "2495");
});

test("the explicit LANUK inventory uses a compact provider label without truncating unknown sources", () => {
  const id = "de-nrw-lanuk-operating-wind-authority-inventory";
  const name = "LANUK NRW operating wind authority inventory – complete original dataset name";
  const sources = gridCompactSources(undefined, { source_ids: [id, "unknown-provider"] }, [
    { id, name, evidence_urls: [] }, { id: "unknown-provider", name: "Other complete original provider name", evidence_urls: [] },
  ]);
  assert.equal(sources[0].label, "LANUK NRW");
  assert.match(sources[0].title, new RegExp(name));
  assert.deepEqual(sources[0].source_ids, [id]);
  assert.equal(sources[1].label, "Other complete original provider name");
});
