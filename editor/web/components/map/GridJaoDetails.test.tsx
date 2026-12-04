import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GridJaoProfiles, gridJaoRows, requestGridJaoDetails } from "./GridJaoDetails";
import type { GridJaoDetails, GridJaoProfile } from "@/lib/grid-jao-details";

const A = `jao_202603_v1_${"a".repeat(32)}`;
const profile = (overrides: Partial<GridJaoProfile> = {}): GridJaoProfile => ({ canonical_id: A, profile_id: "original:1", schema_version: 1,
  release_id: "release", entity_type: "line", name: "Station A – Station B", model_reference: "2026-03", properties: {}, ...overrides });
const details = (profiles: GridJaoProfile[]): GridJaoDetails => ({ canonical_id: "g_station", profiles, total_profiles: profiles.length, offset: 0,
  index: { canonical_id: "jao_index_202603_v1", schema_version: 1, release_id: "release", model_reference: "2026-03",
    source_url: "https://www.jao.eu/static-grid-model", by_entity: { g_station: profiles.map(item => item.canonical_id) } } });

test("signed PST tap and model angle values survive while missing values stay absent and real zeros stay visible", () => {
  const value = profile({ entity_type: "transformer", properties: { conductance_us: 0, reactance_ohm: -0.2, current_fixed_a: null },
    pst: { is_pst: true, taps_raw: "-16 / +16", tap_min: -16, tap_max: 16, theta_deg: -12.5, symmetry: "Asymmetrical", phase_regulation_percent: 0 } });
  const rows = gridJaoRows(value, "de");
  assert.deepEqual(rows.ratings, []);
  assert.ok(rows.electrical.some(row => row.value === "0 µS"));
  assert.ok(rows.electrical.some(row => row.value === "-0,2 Ω"));
  assert.ok(rows.pst.some(row => row.value === "-16"));
  assert.ok(rows.pst.some(row => row.value === "-12,5 °" && row.label.includes("Modellwert")));
  assert.ok(rows.pst.some(row => row.value === "0 %"));
  const zero = gridJaoRows(profile({ rating_modes: ["range"], pst: { taps_raw: 0 } }), "en");
  assert.ok(zero.pst.some(row => row.label === "Tap range (RAO, original)" && row.value === "0"));
  assert.ok(zero.ratings.some(row => row.value === "Temperature-dependent range"));
});

test("season labels come only from explicit operator period metadata", () => {
  const value = profile({ rating_modes: ["seasonal", "dlr"], properties: { current_period_1_a: 1250, current_period_2_a: 1400, dlr_min_a: 0, dlr_max_a: 2500 },
    seasonal_context: { description: "Summer and winter ratings vary", periods: [{ period: 2, label: "Winter", description: "November–March" }] } });
  const rows = gridJaoRows(value, "en").ratings;
  assert.ok(rows.some(row => row.label === "Period 1" && row.value === "1,250 A"));
  assert.ok(rows.some(row => row.label === "Period 2 (Winter · November–March)"));
  assert.equal(rows.some(row => row.label.includes("Summer")), false);
  assert.ok(rows.some(row => row.label === "DLR minimum (model)" && row.value === "0 A"));
  assert.equal(value.properties.current_period_1_a, 1250);
});

test("obviously excessive published ratings remain visible with a source-value check", () => {
  const rows = gridJaoRows(profile({ rating_modes: ["fixed"], properties: { current_fixed_a: 99999, current_period_6_a: 0 } }), "en").ratings;
  assert.ok(rows.some(row => row.label === "Rating information"));
  assert.ok(rows.some(row => row.value === "99,999 A · Check source value"));
  assert.ok(rows.some(row => row.label === "Period 6" && row.value === "0 A"));
});

test("electrical units and parameter scope remain model values rather than segment-derived values", () => {
  const value = profile({ properties: { voltage_v: 400000, length_m: 32000, resistance_ohm: 1.5, susceptance_us: 0.25,
    length_basis: "tso_share_until_border", endpoint_from_name: "Station A", endpoint_to_name: "Station B" } });
  const html = renderToStaticMarkup(createElement(GridJaoProfiles, { details: details([value]), locale: "de", entityType: "line" }));
  assert.match(html, /400 kV/); assert.match(html, /32 km/); assert.match(html, /1,5 Ω/); assert.match(html, /0,25 µS/);
  assert.match(html, /gesamten JAO-Modellzweigs/); assert.match(html, /TSO-Anteil bis zur Grenze/);
  assert.match(html, /keine aktuellen Betriebswerte/);
});

test("a matched OSM section labels all ratings and electrical values as whole JAO branch data", () => {
  const value = profile({ name: "Hessen Ost 1", properties: { resistance_ohm: 1.5, reactance_ohm: 12.7, length_m: 32000,
    current_fixed_a: 2400, endpoint_from_name: "Station A", endpoint_to_name: "Station B" } });
  const data = details([value]);
  data.index.canonical_id = "jao_index_202603_v2";
  data.index.relations = { g_station: { [value.canonical_id]: { role: "model_branch_segment", method: "circuit_alias_and_connected_station_endpoints" } } };
  const before = JSON.stringify(value);
  for (const locale of ["de", "en"] as const) {
    const html = renderToStaticMarkup(createElement(GridJaoProfiles, { details: data, locale, entityType: "line" }));
    const summary = html.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? "";
    assert.match(summary, /Hessen Ost 1/);
    assert.match(summary, locale === "de" ? /ausgewählten Leitungsabschnitt/ : /selected line section/);
    assert.match(html, locale === "de" ? /Belastbarkeit des JAO-Modellzweigs/ : /Current ratings of the JAO model branch/);
    assert.match(html, locale === "de" ? /Elektrische Parameter des JAO-Modellzweigs/ : /Electrical parameters of the JAO model branch/);
    assert.match(html, locale === "de" ? /kein einzelner Stromkreis identifiziert/ : /does not identify an individual circuit on shared geometry/);
    assert.match(html, /R, X, B\/G/); assert.match(html, /32 km/);
    assert.match(html, locale === "de" ? /1,5 Ω/ : /1.5 Ω/);
    assert.match(html, locale === "de" ? /2\.400 A/ : /2,400 A/);
  }
  assert.equal(JSON.stringify(value), before);
});

test("station devices and connected branches appear separately with their actual relationship", () => {
  const transformer = profile({ entity_type: "transformer", name: "PST 1", pst: { is_pst: true, theta_deg: 0 },
    properties: { parameter_basis: "primary_side_neutral_tap" } });
  const line = profile({ canonical_id: `jao_202603_v1_${"b".repeat(32)}`, name: "Connection A – B" });
  const data = details([transformer, line]);
  data.index.relations = { g_station: { [transformer.canonical_id]: { role: "station_device", method: "station_name" },
    [line.canonical_id]: { role: "station_connection", method: "endpoint_name" } } };
  const html = renderToStaticMarkup(createElement(GridJaoProfiles, { details: data, locale: "de", entityType: "substation" }));
  assert.match(html, /Phasenschiebertransformator \(PST\)/);
  assert.match(html, /Gerät am zugeordneten Stationsstandort/); assert.match(html, /Angeschlossener JAO-Modellzweig/);
  assert.match(html, /Primärseite bei neutraler Tapstellung/);
  assert.equal((html.match(/<summary/g) ?? []).length, 2);
  assert.equal(html.includes("<details open"), false);
});

test("related remedial actions and model changes remain explicitly historical model notes", () => {
  const value = profile({ related_observations: [{ observation_id: "change:1", role: "model_change", name: "Changed tap range",
    description: "Published update", raw: { values: ["original update"] } }] });
  const html = renderToStaticMarkup(createElement(GridJaoProfiles, { details: details([value]), locale: "de" }));
  assert.match(html, /Maßnahmen und Modelländerungen/); assert.match(html, /Changed tap range/);
  assert.match(html, /kein Nachweis einer aktuell aktivierten Maßnahme/); assert.match(html, /original update/);
});

test("original source values remain readable and provider strings and links are inert", () => {
  const value = profile({ name: "<script>alert(1)</script>", source: { url: "javascript:alert(1)" },
    raw: { sheet: "Transformers", row: 12, headers: ["Unknown", "Fixed", "Missing"], values: ["<script>test</script>", 0, null] } });
  const data = details([value]); data.index.source_url = "javascript:alert(2)";
  const html = renderToStaticMarkup(createElement(GridJaoProfiles, { details: data, locale: "de" }));
  assert.equal(html.includes("<script>"), false); assert.equal(html.includes("href="), false);
  assert.match(html, /&lt;script&gt;/); assert.match(html, /Zeile 12/); assert.match(html, /Unknown/); assert.match(html, />0<\/td>/); assert.match(html, />—<\/td>/);
});

test("cancelled popup subscriptions reject late JAO results and failures cannot replace a later selection", async () => {
  let finish!: (value: GridJaoDetails | null) => void, signal: AbortSignal | undefined;
  const received: string[] = [];
  const cancel = requestGridJaoDetails("g_old", "release", value => received.push(value.canonicalId), async (_id, _release, input) => {
    signal = input; return new Promise(resolve => { finish = resolve; });
  });
  cancel(); assert.equal(signal?.aborted, true);
  const cancelNew = requestGridJaoDetails("g_new", "release", value => received.push(value.canonicalId), async () => null);
  await new Promise<void>(resolve => setImmediate(resolve)); finish(details([profile()]));
  await new Promise<void>(resolve => setImmediate(resolve)); cancelNew();
  assert.deepEqual(received, ["g_new"]);
});
