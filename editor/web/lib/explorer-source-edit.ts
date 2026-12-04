import { math } from "@/lib/series-formula";
import { normalizeSourceFormula, sourceFormulaForEditing } from "@/lib/explorer-source-formula";

/** Keep slot references tied to their original source when a source is removed. */
export function formulaAfterRemovingSource(formula: string, removedIndex: number, sourceNames?: readonly string[]): string {
  if (!formula.trim()) return formula;
  try {
    const normalized = sourceNames ? normalizeSourceFormula(formula, sourceNames) : formula;
    const result = math.parse(normalized).transform((node) => {
      if (node.type !== "SymbolNode" || !("name" in node)) return node;
      const match = /^s(\d+)$/.exec(String(node.name));
      if (!match) return node;
      const index = Number(match[1]);
      if (index < removedIndex) return node;
      // Leave a visibly invalid reference for a removed input. Reusing its slot
      // would silently change the calculation to a different data source.
      return new math.SymbolNode(index === removedIndex ? `removed_s${index}` : `s${index - 1}`);
    }).toString();
    return sourceNames ? sourceFormulaForEditing(result) : result;
  } catch {
    // Preserve an expression currently being edited, including its validation error.
    return formula;
  }
}
