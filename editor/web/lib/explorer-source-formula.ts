import { math } from "@/lib/series-formula";

// Leave mathjs constants e and i available in expressions.
const LETTERS = ["a", "b", "c", "d", "f", "g", "h", "j"];

export function sourceFormulaLetter(index: number): string {
  return LETTERS[index] ?? `s${index}`;
}

export function sourceFormulaNameToken(name: string): string {
  return `[${name}]`;
}

/** Follow renamed display titles without changing which source an existing formula uses. */
export function renameSourceFormulaReferences(formula: string, before: readonly string[], after: readonly string[]): string {
  const replacements = new Map(before.map((name, index) => [sourceFormulaNameToken(name), sourceFormulaNameToken(after[index] ?? name)]));
  const tokens = [...replacements.keys()].sort((a, b) => b.length - a.length)
    .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return tokens.length ? formula.replace(new RegExp(tokens.join("|"), "g"), (token) => replacements.get(token)!) : formula;
}

/** Duplicate source titles (e.g. with different operators) need distinct references. */
export function uniqueSourceFormulaNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name, index) => {
    const base = name.trim() || sourceFormulaLetter(index);
    let result = base;
    let suffix = 2;
    while (used.has(result) || (result !== base && names.includes(result))) result = `${base} (${suffix++})`;
    used.add(result);
    return result;
  });
}

/** Resolve full source names and letters to the existing stable evaluation slots. */
export function normalizeSourceFormula(formula: string, names: readonly string[]): string {
  if (!formula.trim()) return formula;
  const references = new Map(names.map((name, index) => [sourceFormulaNameToken(name), `s${index}`]));
  const alternatives = [...references.keys()].sort((a, b) => b.length - a.length)
    .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const resolved = alternatives.length
    ? formula.replace(new RegExp(alternatives.join("|"), "g"), (token) => references.get(token)!)
    : formula;
  try {
    return math.parse(resolved).transform((node, _path, parent) => {
      if (parent?.type === "FunctionNode" && "fn" in parent && parent.fn === node) return node;
      if (node.type !== "SymbolNode" || !("name" in node)) return node;
      const index = names.findIndex((_, index) => sourceFormulaLetter(index) === node.name);
      return index < 0 ? node : new math.SymbolNode(`s${index}`);
    }).toString();
  } catch {
    // Keep incomplete input available to the normal syntax validation.
    return resolved;
  }
}

/** Present older saved formulas with letters, without touching quoted source names. */
export function sourceFormulaForEditing(formula: string): string {
  return formula.replace(/\[[\s\S]*?\]|\bs(\d+)\b/g, (token, index: string | undefined) =>
    index === undefined ? token : sourceFormulaLetter(Number(index)),
  );
}
