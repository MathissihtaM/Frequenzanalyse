import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import GridFieldComparisons from "./GridFieldComparisons";

test("comparison shows the chosen field and all named source values with original context", () => {
  const html = renderToStaticMarkup(createElement(GridFieldComparisons, { locale: "de", observations: [
    { source_id: "osm", source_record_id: "way/5", source_name: "OpenStreetMap" },
    { source_id: "mastr", source_record_id: "SEE42", source_name: "Marktstammdatenregister" },
  ], provenance: { capacity_kw: {
    value: 4200, source_id: "mastr", source_record_id: "SEE42", conflict: true, selection_reason: "authoritative_register", alternatives: [
      { value: 4000, source_id: "osm", source_record_id: "way/5", role: "baseline", selected: false, raw_field: "plant:output:electricity", raw_value: "4 MW" },
      { value: 4200, source_id: "mastr", source_record_id: "SEE42", role: "register", selected: true, context: { capacity_basis: "net" } },
      { value: 4100, source_id: "other", source_record_id: "extra/1", selected: false },
    ],
  } } }));
  for (const text of ["capacity_kw", "4200", "4000", "4100", "OpenStreetMap", "Marktstammdatenregister", "other", "way/5", "SEE42", "extra/1", "4 MW", "plant:output:electricity", "capacity_basis", "net", "Für die Karte ausgewählt"]) assert.ok(html.includes(text), text);
  assert.equal((html.match(/<li /g) ?? []).length, 3);
  assert.equal(html.includes("authoritative_register"), false);
});

test("an unresolved field shows every alternative without fabricating a selected map value", () => {
  const html = renderToStaticMarkup(createElement(GridFieldComparisons, { locale: "de", observations: [], provenance: {
    capacity_kw: { conflict: false, context_difference: true, selection_reason: "unresolved_equal_authority", alternatives: [
      { value: 100, source_id: "source-a", source_record_id: "a", selected: false },
      { value: 200, source_id: "source-b", source_record_id: "b", selected: false },
    ] },
  } }));
  assert.ok(html.includes("Kein eindeutiger Kartenwert ausgewählt"));
  assert.ok(html.includes("unterschiedliche Bezugsgrößen"));
  assert.ok(html.includes("100") && html.includes("200"));
  assert.equal(html.includes("Für die Karte ausgewählt"), false);
  assert.equal(html.includes("undefined"), false);
  assert.equal(renderToStaticMarkup(createElement(GridFieldComparisons, { locale: "de", observations: [], provenance: {} })), "");
});
