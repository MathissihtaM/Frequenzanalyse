/** Festes internes Ziel — niemals aus User-Input ableiten. */
export const ROOT_REDIRECT_DESTINATION = "/dashboard" as const;

/**
 * Hängt den eingehenden Query-String an ein internes Pfad-Ziel.
 * Kein Open Redirect: Zielpfad ist konstant, kein ?next= / ?redirect= auswertbar.
 */
export function appendSearchToPath(
  path: typeof ROOT_REDIRECT_DESTINATION,
  search: string,
): string {
  if (!search || search === "?") return path;
  const normalized = search.startsWith("?") ? search : `?${search}`;
  if (/^[?][^/\\]*$/.test(normalized) === false) return path;
  return `${path}${normalized}`;
}
