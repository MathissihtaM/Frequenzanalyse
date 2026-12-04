import { create, all, type MathNode } from "mathjs";

import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { SeriesPoint } from "@/lib/operator-registry";

const math = create(all, {});

/** Symbols mathjs treats as constants/globals — allowed in formulas without being explorer variables. */
const MATHJS_BUILTIN_SYMBOLS = new Set([
  "pi",
  "tau",
  "e",
  "phi",
  "i",
  "LN2",
  "LN10",
  "LOG2E",
  "LOG10E",
  "SQRT2",
  "SQRT1_2",
  "version",
  "null",
  "true",
  "false",
]);

/** Names users must not use as series variables (would clash with builtins). */
export const EXPLORER_FORBIDDEN_VARIABLE_NAMES = new Set([
  ...MATHJS_BUILTIN_SYMBOLS,
  "Infinity",
  "NaN",
  "undefined",
]);

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function collectVarNames(node: MathNode, out: Set<string>): void {
  node.traverse((n, _path, parent) => {
    // Function names are evaluated by mathjs, not supplied as data series.
    if (parent?.type === "FunctionNode" && "fn" in parent && parent.fn === n) return;
    if (n.type === "SymbolNode" && "name" in n) {
      const name = (n as { name: string }).name;
      if (IDENT_RE.test(name)) out.add(name);
    }
  });
}

/** Empty string → invalid; otherwise null if ok or localized error message. */
export function validateExplorerVariableName(
  name: string,
  locale?: SupportedLocale,
): string | null {
  const loc = locale ?? getClientLocale();
  const n = name.trim();
  if (!n) return translate("validation.variableNameEmpty", loc);
  if (!IDENT_RE.test(n)) return translate("validation.variableNameInvalid", loc);
  if (EXPLORER_FORBIDDEN_VARIABLE_NAMES.has(n))
    return translate("validation.variableNameReserved", loc, { name: n });
  return null;
}

/**
 * Identifier symbols appearing in the expression (excluding only malformed tokens).
 */
export function variablesInFormula(expr: string): string[] {
  const e = expr.trim();
  if (!e) return [];
  try {
    const node = math.parse(e) as MathNode;
    const s = new Set<string>();
    collectVarNames(node, s);
    return [...s].sort();
  } catch {
    return [];
  }
}

/**
 * Validate expression; returns error message or null if ok.
 */
export function validateFormula(
  expr: string,
  availableVariables: readonly string[],
  locale?: SupportedLocale,
): string | null {
  const loc = locale ?? getClientLocale();
  const e = expr.trim();
  if (!e) return null;
  const avail = new Set(availableVariables);
  let node: MathNode;
  try {
    node = math.parse(e) as MathNode;
  } catch {
    return translate("validation.invalidExpression", loc);
  }
  const used = new Set<string>();
  collectVarNames(node, used);
  for (const v of used) {
    if (!avail.has(v) && !MATHJS_BUILTIN_SYMBOLS.has(v)) {
      return translate("validation.unknownVariable", loc, { name: v });
    }
  }
  const scope: Record<string, number> = {};
  for (const v of used) {
    if (avail.has(v)) scope[v] = 1;
  }
  for (const v of avail) {
    if (!(v in scope)) scope[v] = 1;
  }
  try {
    node.compile().evaluate(scope);
  } catch {
    return translate("validation.evaluationFailed", loc);
  }
  return null;
}

/**
 * Evaluates formula at one point. Missing or non-finite inputs -> null.
 */
export function evaluateFormulaAt(
  expr: string,
  values: Record<string, number | null | undefined>,
): number | null {
  const e = expr.trim();
  if (!e) return null;
  let node: MathNode;
  try {
    node = math.parse(e) as MathNode;
  } catch {
    return null;
  }
  const used = new Set<string>();
  collectVarNames(node, used);
  const scope: Record<string, number> = {};
  for (const v of used) {
    if (MATHJS_BUILTIN_SYMBOLS.has(v)) continue;
    const x = values[v];
    if (x == null || !Number.isFinite(x)) return null;
    scope[v] = x;
  }
  try {
    const y = node.compile().evaluate(scope) as unknown;
    if (typeof y === "number" && Number.isFinite(y)) return y;
    if (typeof y === "object" && y != null && "re" in (y as { re: number })) {
      const c = y as { re: number; im?: number };
      if (Number.isFinite(c.re) && (c.im === undefined || c.im === 0)) return c.re;
    }
    return null;
  } catch {
    return null;
  }
}

/** Union of all timestamps, sorted ascending. */
function unionTimestamps(series: Record<string, SeriesPoint[]>): number[] {
  const s = new Set<number>();
  for (const pts of Object.values(series)) {
    for (const p of pts) s.add(p.t);
  }
  return [...s].sort((a, b) => a - b);
}

type RowM = { t: number; [k: string]: number | null | undefined };

function mwLookupForSeries(pts: SeriesPoint[]): Map<number, number | null> {
  const m = new Map<number, number | null>();
  for (const p of pts) m.set(p.t, p.mw);
  return m;
}

function mwAtTime(lookup: Map<number, number | null>, t: number): number | null {
  if (!lookup.has(t)) return null;
  return lookup.get(t)!;
}

/**
 * Merged table: union of t; for each key, value at t or null.
 */
export function mergeSeriesUnionForMulti(series: Record<string, SeriesPoint[]>): RowM[] {
  const keys = Object.keys(series);
  const ts = unionTimestamps(series);
  const lookups = new Map<string, Map<number, number | null>>();
  for (const key of keys) {
    lookups.set(key, mwLookupForSeries(series[key] ?? []));
  }
  return ts.map((t) => {
    const row: RowM = { t };
    for (const key of keys) {
      row[key] = mwAtTime(lookups.get(key)!, t);
    }
    return row;
  });
}

/** Intersection: timestamps that exist in all series. */
export function intersectionTimestamps(series: Record<string, SeriesPoint[]>): number[] {
  const keys = Object.keys(series);
  if (keys.length === 0) return [];
  let common: Set<number> | null = null;
  for (const k of keys) {
    const s = new Set(series[k]!.map((p) => p.t));
    if (common === null) {
      common = s;
    } else {
      common = new Set([...common].filter((t: number) => s.has(t)));
    }
  }
  if (!common || common.size === 0) return [];
  return [...common].sort((a, b) => a - b);
}

/**
 * With formula: one `mw` per timestamp; uses intersection of timestamps and requires finite values
 * for every **used** explorer variable in the formula.
 */
export function buildFormulaSeries(
  expr: string,
  series: Record<string, SeriesPoint[]>,
  variableNamesInOrder: readonly string[],
): SeriesPoint[] {
  const e = expr.trim();
  if (!e) return [];
  const usedSymbols = new Set(variablesInFormula(e));
  const used = new Set([...usedSymbols].filter((v) => !MATHJS_BUILTIN_SYMBOLS.has(v)));
  if ([...used].some((v) => !Array.isArray(series[v]))) return [];
  if (used.size === 0) {
    if (variableNamesInOrder.length === 0) return [];
    const timeline = series[variableNamesInOrder[0]!] ?? [];
    return timeline.map((p) => ({ t: p.t, mw: evaluateFormulaAt(e, {}) }));
  }
  const need: Record<string, SeriesPoint[]> = Object.fromEntries(
    [...used].map((l) => [l, series[l]!] as [string, SeriesPoint[]]),
  );
  const times = intersectionTimestamps(need);
  if (times.length === 0) return [];

  const lookups = new Map<string, Map<number, number | null>>();
  for (const l of used) {
    lookups.set(l, mwLookupForSeries(series[l] ?? []));
  }

  return times.map((t) => {
    const vals: Record<string, number | null | undefined> = {};
    for (const l of used) {
      vals[l] = mwAtTime(lookups.get(l)!, t);
    }
    return { t, mw: evaluateFormulaAt(e, vals) };
  });
}

export { math };
