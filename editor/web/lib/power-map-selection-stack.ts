/** One rendered entity may appear in several style layers or tile fragments.
 * Preserve every distinct canonical identity, including colocated assets with
 * identical names, coordinates and technology. Noncanonical legacy features
 * are handled by the existing single-selection path.
 */
export function uniqueCanonicalSelections<T>(
  selections: readonly T[],
  canonicalId: (selection: T) => string | null,
): T[] {
  const seen = new Set<string>();
  return selections.filter((selection) => {
    const id = canonicalId(selection);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Removing the first card naturally promotes the next without stale extras. */
export function removeCanonicalSelection<T>(
  selections: readonly T[],
  removedId: string,
  canonicalId: (selection: T) => string | null,
): T[] {
  return selections.filter((selection) => canonicalId(selection) !== removedId);
}

export const SELECTION_DETAIL_PAGE_SIZE = 5;

export type SelectionDetailsState<T> = {
  selections: T[];
  visibleCount: number;
};

export function initialSelectionDetails<T>(): SelectionDetailsState<T> {
  return { selections: [], visibleCount: SELECTION_DETAIL_PAGE_SIZE };
}

/** Refreshes/reordering of the same candidates keep an explicitly opened page.
 * A genuinely different selection starts small before its first render, so no
 * hidden detail components or full-route requests can mount for one frame.
 */
export function replaceSelectionDetails<T>(
  current: SelectionDetailsState<T>,
  selections: readonly T[],
  canonicalId: (selection: T) => string | null,
): SelectionDetailsState<T> {
  const ids = new Set(current.selections.map(canonicalId));
  const sameCandidates = current.selections.length === selections.length && !ids.has(null)
    && ids.size === selections.length && selections.every((selection) => ids.has(canonicalId(selection)));
  return { selections: [...selections],
    visibleCount: sameCandidates ? current.visibleCount : SELECTION_DETAIL_PAGE_SIZE };
}

/** Closing a card fills its place without resetting the user's opened pages. */
export function closeSelectionDetails<T>(
  current: SelectionDetailsState<T>,
  removedId: string,
  canonicalId: (selection: T) => string | null,
): SelectionDetailsState<T> {
  const selections = removeCanonicalSelection(current.selections, removedId, canonicalId);
  return selections.length === current.selections.length ? current : { ...current, selections };
}

export function revealSelectionDetails<T>(current: SelectionDetailsState<T>): SelectionDetailsState<T> {
  const visibleCount = Math.min(current.selections.length, current.visibleCount + SELECTION_DETAIL_PAGE_SIZE);
  return visibleCount <= current.visibleCount ? current : { ...current, visibleCount };
}
