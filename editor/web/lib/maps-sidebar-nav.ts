import { THEMATIC_MAP_PRESETS_EXTENDED } from "@/lib/thematic-maps/presets";
import type { StatisticsNavItem } from "@/lib/statistics-sidebar-nav";

/** Abschnittsüberschrift unter „Maps“ (kein ausklappbarer Knoten). */
export const MAPS_SECTION_LABEL = "Karten";

export const mapsTemplateNavItems: StatisticsNavItem[] = THEMATIC_MAP_PRESETS_EXTENDED.map((p) => ({
  label: p.name,
  href: `/maps/templates/${p.slug}`,
}));

export type MapsNavAction = {
  label: string;
  href: string;
};

export const mapsNavActions: MapsNavAction[] = [
  { label: "Erstellen", href: "/maps/create" },
  { label: "Verwalten", href: "/maps/mine" },
];

/** Sidebar-Gruppe „Maps“. */
export const mapsNavRoot: StatisticsNavItem = {
  label: "Maps",
  children: mapsTemplateNavItems,
};
