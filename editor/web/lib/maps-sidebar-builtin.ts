/** Eingebaute Karten unter „Maps“ (keine MaStR-Vorlagen). */

export const MAPS_BUILTIN_PREFIX = "builtin:";

export type MapsBuiltinEntry = {
  id: string;
  slug: string;
  name: string;
  href: string;
};

export const MAPS_BUILTIN_ENTRIES: readonly MapsBuiltinEntry[] = [
  {
    id: "builtin:redispatch",
    slug: "redispatch",
    name: "Redispatch-Karte",
    href: "/maps/redispatch",
  },
] as const;

export function builtinSidebarId(slug: string): string {
  return `${MAPS_BUILTIN_PREFIX}${slug}`;
}

export function isBuiltinSidebarId(id: string): boolean {
  return id.startsWith(MAPS_BUILTIN_PREFIX);
}

export function builtinSlugFromSidebarId(id: string): string | null {
  if (!isBuiltinSidebarId(id)) return null;
  return id.slice(MAPS_BUILTIN_PREFIX.length) || null;
}
