import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFormulaSeries, evaluateFormulaAt, validateFormula, variablesInFormula } from "./series-formula";
import { formulaAfterRemovingSource } from "./explorer-source-edit";

test("documented math functions use series inputs without treating function names as variables", () => {
  for (const formula of ["max(s0, s1)", "min(s0, s1)", "mean(s0, s1)", "abs(s0)"]) {
    assert.equal(validateFormula(formula, ["s0", "s1"], "de"), null, formula);
  }
  assert.deepEqual(variablesInFormula("max(s0, s1)"), ["s0", "s1"]);
  assert.equal(evaluateFormulaAt("max(s0, s1)", { s0: 2, s1: 5 }), 5);
  assert.notEqual(validateFormula("missingFunction(s0)", ["s0"], "de"), null);
});

test("documented constants evaluate with both data inputs and constant-only timelines", () => {
  assert.equal(evaluateFormulaAt("s0 * pi", { s0: 2 }), 2 * Math.PI);
  assert.deepEqual(buildFormulaSeries("pi", { s0: [{ t: 1, mw: 7 }] }, ["s0"]), [{ t: 1, mw: Math.PI }]);
  assert.equal(evaluateFormulaAt("s0 + pi", { s0: null }), null);
});

test("invalid or stale formulas never crash chart rendering", () => {
  assert.equal(evaluateFormulaAt("(", {}), null);
  assert.deepEqual(buildFormulaSeries("s0 + s1", { s0: [{ t: 1, mw: 2 }] }, ["s0"]), []);
});

test("removing an unused middle source preserves the remaining formula meaning", () => {
  const formula = formulaAfterRemovingSource("s0 + 2 * s2", 1);
  assert.equal(validateFormula(formula, ["s0", "s1"], "de"), null);
  assert.equal(evaluateFormulaAt(formula, { s0: 2, s1: 5 }), 12);
});

test("removing a referenced source requires correction instead of silently reusing its slot", () => {
  const formula = formulaAfterRemovingSource("s0 - s1 + s2", 1);
  assert.ok(variablesInFormula(formula).includes("removed_s1"));
  assert.notEqual(validateFormula(formula, ["s0", "s1"], "de"), null);
  assert.deepEqual(buildFormulaSeries(formula, { s0: [{ t: 1, mw: 2 }], s1: [{ t: 1, mw: 5 }] }, ["s0", "s1"]), []);
  assert.ok(variablesInFormula(formulaAfterRemovingSource("s0 - s1", 1)).includes("removed_s1"));
});
