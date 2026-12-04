import assert from "node:assert/strict";
import test from "node:test";
import { buildFormulaSeries, evaluateFormulaAt, validateFormula } from "./series-formula";
import { normalizeSourceFormula, sourceFormulaForEditing, sourceFormulaLetter, sourceFormulaNameToken, uniqueSourceFormulaNames } from "./explorer-source-formula";
import { formulaAfterRemovingSource } from "./explorer-source-edit";
import { decodeExplorationConfig, encodeExplorationConfig } from "./explorer-share-link";
import { getDefaultExplorationById } from "./explorer-defaults";

const names = ["Ist-Erzeugung gesamt", "Solar (DE-LU)", "Wind [Onshore]"];

test("letters, source names and legacy references can be mixed and evaluated", () => {
  for (const expression of ["a + b", "[Ist-Erzeugung gesamt] + [Solar (DE-LU)]", "a + [Solar (DE-LU)]", "s0 + s1"]) {
    const formula = normalizeSourceFormula(expression, names);
    assert.equal(validateFormula(formula, ["s0", "s1", "s2"], "de"), null, expression);
    assert.equal(evaluateFormulaAt(formula, { s0: 10, s1: 4 }), 14, expression);
  }
  assert.equal(evaluateFormulaAt(normalizeSourceFormula("[Wind [Onshore]] - b", names), { s1: 4, s2: 9 }), 5);
});

test("functions, constants and source time alignment retain their meaning", () => {
  const formula = normalizeSourceFormula("max(a, b) + e + pi", names);
  assert.equal(evaluateFormulaAt(formula, { s0: 10, s1: 4 }), 10 + Math.E + Math.PI);
  const fiveNames = [...names, "Last", "Preis"];
  assert.equal(evaluateFormulaAt(normalizeSourceFormula("e + f", fiveNames), { s4: 2 }), Math.E + 2);
  assert.equal(sourceFormulaLetter(4), "f");
  assert.deepEqual(buildFormulaSeries(normalizeSourceFormula("a + [Solar (DE-LU)]", names), {
    s0: [{ t: 1, mw: 10 }, { t: 2, mw: 20 }],
    s1: [{ t: 2, mw: 4 }, { t: 3, mw: 5 }],
  }, ["s0", "s1"]), [{ t: 2, mw: 24 }]);
});

test("duplicate and overlapping source titles remain unambiguous", () => {
  const unique = uniqueSourceFormulaNames(["Solar", "Solar", "Solar (2)", "Sol"]);
  assert.deepEqual(unique, ["Solar", "Solar (3)", "Solar (2)", "Sol"]);
  assert.equal(evaluateFormulaAt(normalizeSourceFormula("[Solar (3)] - [Solar] + [Sol]", unique), { s0: 2, s1: 8, s3: 1 }), 7);
  assert.equal(sourceFormulaNameToken("Solar"), "[Solar]");
  const savedNames = uniqueSourceFormulaNames(["Solar", "Solar"]);
  assert.deepEqual(uniqueSourceFormulaNames([...savedNames, "Solar (2)"]), ["Solar", "Solar (2)", "Solar (2) (2)"]);
});

test("editing legacy references and removing sources cannot silently retarget a formula", () => {
  assert.equal(sourceFormulaForEditing("s0 + s1 + [Name s0]"), "a + b + [Name s0]");
  const kept = formulaAfterRemovingSource("[Ist-Erzeugung gesamt] + c", 1, names);
  assert.equal(evaluateFormulaAt(normalizeSourceFormula(kept, [names[0]!, names[2]!]), { s0: 10, s1: 9 }), 19);
  const removed = formulaAfterRemovingSource("a + [Solar (DE-LU)]", 1, names);
  assert.notEqual(validateFormula(normalizeSourceFormula(removed, [names[0]!, names[2]!]), ["s0", "s1"], "de"), null);
});

test("unknown names and letters fail validation", () => {
  for (const expression of ["[Missing source] + a", "z + a", "[Solar (DE-LU)] + ("]) {
    assert.notEqual(validateFormula(normalizeSourceFormula(expression, names), ["s0", "s1", "s2"], "de"), null);
  }
});

test("sharing and reopening preserve source names and the selected formula spelling", () => {
  const config = getDefaultExplorationById("messung-residuallast")!.config;
  const item = config.series[0]!;
  item.sources = [{ ...item.sources[0]!, formulaName: "Preis · Börse (DE-LU)" }, { ...item.sources[0]!, formulaName: "Preis Frankreich" }];
  item.sourceFormula = "[Preis · Börse (DE-LU)] - b";
  const reopened = decodeExplorationConfig(encodeExplorationConfig(config))!.series[0]!;
  assert.deepEqual(reopened.sources, item.sources);
  assert.equal(reopened.sourceFormula, item.sourceFormula);
  assert.equal(evaluateFormulaAt(normalizeSourceFormula(reopened.sourceFormula, reopened.sources.map((s) => s.formulaName!)), { s0: 30, s1: 10 }), 20);
});

