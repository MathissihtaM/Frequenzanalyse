import { THEMATIC_MAP_PRESETS_EXTENDED as THEMATIC_MAP_PRESETS } from "@/lib/thematic-maps/presets";
import type { SavedThematicMap } from "@/lib/thematic-maps/types";
import {
  MAPS_BUILTIN_ENTRIES,
  builtinSidebarId,
  builtinSlugFromSidebarId,
  isBuiltinSidebarId,
} from "@/lib/maps-sidebar-builtin";

export const MAPS_SIDEBAR_TEMPLATE_PREFIX = "tpl:";

export type MapsSidebarEntry =
  | {
      kind: "template";
      id: string;
      slug: string;
      name: string;
      href: string;
    }
  | {
      kind: "builtin";
      id: string;
      slug: string;
      name: string;
      href: string;
    }
  | {
      kind: "user";
      id: string;
      name: string;
      href: string;
      map: SavedThematicMap;
    };

export function templateSidebarId(slug: string): string {
  return `${MAPS_SIDEBAR_TEMPLATE_PREFIX}${slug}`;
}

export function isTemplateSidebarId(id: string): boolean {
  return id.startsWith(MAPS_SIDEBAR_TEMPLATE_PREFIX);
}

export function templateSlugFromSidebarId(id: string): string | null {
  if (!isTemplateSidebarId(id)) return null;
  return id.slice(MAPS_SIDEBAR_TEMPLATE_PREFIX.length) || null;
}

function userMapViewPath(ownerUid: string, mapId: string): string {
  return `/maps/view?id=${encodeURIComponent(mapId)}&owner=${encodeURIComponent(ownerUid)}`;
}

export function defaultMapsSidebarOrder(userMapIds: string[]): string[] {
  return [
    ...MAPS_BUILTIN_ENTRIES.map((b) => builtinSidebarId(b.slug)),
    ...THEMATIC_MAP_PRESETS.map((p) => templateSidebarId(p.slug)),
    ...userMapIds,
  ];
}

/** Normalisiert gespeicherte Reihenfolge (Legacy: nur User-Map-IDs → Vorlagen voranstellen). */
export function normalizeMapsSidebarOrder(
  order: string[],
  userMapIds: string[],
): string[] {
  if (order.length === 0) return defaultMapsSidebarOrder(userMapIds);
  if (!order.some(isTemplateSidebarId) && !order.some(isBuiltinSidebarId)) {
    const merged = [
      ...MAPS_BUILTIN_ENTRIES.map((b) => builtinSidebarId(b.slug)),
      ...THEMATIC_MAP_PRESETS.map((p) => templateSidebarId(p.slug)),
    ];
    for (const id of order) {
      if (!merged.includes(id)) merged.push(id);
    }
    return merged;
  }
  return order;
}

export function resolveMapsSidebarEntries(
  order: string[] | null,
  userMaps: SavedThematicMap[],
  ownerUid: string,
): MapsSidebarEntry[] {
  const presetsBySlug = new Map(THEMATIC_MAP_PRESETS.map((p) => [p.slug, p]));
  const builtinsBySlug = new Map(MAPS_BUILTIN_ENTRIES.map((b) => [b.slug, b]));
  const mapsById = new Map(userMaps.map((m) => [m.id, m]));
  const userMapIds = userMaps.map((m) => m.id);
  const effectiveOrder =
    order === null ? defaultMapsSidebarOrder(userMapIds) : normalizeMapsSidebarOrder(order, userMapIds);

  const entries: MapsSidebarEntry[] = [];
  const seen = new Set<string>();

  for (const id of effectiveOrder) {
    if (seen.has(id)) continue;
    const tplSlug = templateSlugFromSidebarId(id);
    if (tplSlug) {
      const preset = presetsBySlug.get(tplSlug);
      if (!preset) continue;
      seen.add(id);
      entries.push({
        kind: "template",
        id,
        slug: tplSlug,
        name: preset.name,
        href: `/maps/templates/${tplSlug}`,
      });
      continue;
    }
    const builtinSlug = builtinSlugFromSidebarId(id);
    if (builtinSlug) {
      const builtin = builtinsBySlug.get(builtinSlug);
      if (!builtin) continue;
      seen.add(id);
      entries.push({
        kind: "builtin",
        id,
        slug: builtinSlug,
        name: builtin.name,
        href: builtin.href,
      });
      continue;
    }
    const map = mapsById.get(id);
    if (!map) continue;
    seen.add(id);
    entries.push({
      kind: "user",
      id,
      name: map.name,
      href: userMapViewPath(ownerUid, map.id),
      map,
    });
  }

  for (const map of [...userMaps]
    .filter((m) => !seen.has(m.id))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))) {
    entries.push({
      kind: "user",
      id: map.id,
      name: map.name,
      href: userMapViewPath(ownerUid, map.id),
      map,
    });
  }

  return entries;
}

export function sidebarOrderFromEntries(entries: readonly MapsSidebarEntry[]): string[] {
  return entries.map((e) => e.id);
}

export function hiddenTemplatePresets(order: string[] | null) {
  if (order === null || order.length === 0) return [];
  if (!order.some(isTemplateSidebarId)) return [];
  const visible = new Set(order.filter(isTemplateSidebarId));
  return THEMATIC_MAP_PRESETS.filter((p) => !visible.has(templateSidebarId(p.slug)));
}

export function hiddenBuiltinMaps(order: string[] | null) {
  if (order === null || order.length === 0) return [];
  if (!order.some(isBuiltinSidebarId)) return [];
  const visible = new Set(order.filter(isBuiltinSidebarId));
  return MAPS_BUILTIN_ENTRIES.filter((b) => !visible.has(builtinSidebarId(b.slug)));
}

export function guestMapsSidebarEntries(): MapsSidebarEntry[] {
  return [
    ...MAPS_BUILTIN_ENTRIES.map((b) => ({
      kind: "builtin" as const,
      id: builtinSidebarId(b.slug),
      slug: b.slug,
      name: b.name,
      href: b.href,
    })),
    ...THEMATIC_MAP_PRESETS.map((p) => ({
      kind: "template" as const,
      id: templateSidebarId(p.slug),
      slug: p.slug,
      name: p.name,
      href: `/maps/templates/${p.slug}`,
    })),
  ];
}
