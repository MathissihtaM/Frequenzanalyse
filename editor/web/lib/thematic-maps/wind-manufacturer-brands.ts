/**
 * Kuratierte Marken-Registry für Wind-Hersteller (Katalog-IDs aus MaStR).
 * Jede Marke fasst alle zugehörigen Firmen-Einträge mit ihren IDs zusammen,
 * damit Filter-Constraints korrekt als "in"-Query aufgebaut werden können.
 */
import type { ThematicConstraint } from "@/lib/thematic-maps/types";

export type WindManufacturerBrand = {
  key: string;
  label: string;
  defaultColor: string;
  /**
   * MaStR-Katalog-IDs aller zugehörigen Firmen.
   * In Firestore/PMTiles als String gespeichert (nicht _INT_FIELDS in mastr_firestore.py).
   */
  catalogIds: number[];
  /** Dieselben IDs als Strings — für PMTiles-Filter und match-Expressions. */
  catalogIdStrings: string[];
};

function brand(
  key: string,
  label: string,
  defaultColor: string,
  ids: number[],
): WindManufacturerBrand {
  return { key, label, defaultColor, catalogIds: ids, catalogIdStrings: ids.map(String) };
}

export const WIND_MANUFACTURER_BRANDS: readonly WindManufacturerBrand[] = [
  brand("enercon",  "Enercon",           "#16a34a", [1586]),
  brand("nordex",   "Nordex",            "#2563eb", [1627, 1628, 1001682]),
  brand("siemens",  "Siemens / Gamesa",  "#7c3aed", [1646, 1001679, 1001699]),
  brand("vestas",   "Vestas",            "#dc2626", [1660, 2929]),
  brand("senvion",  "Senvion / REpower", "#ea580c", [1645, 2888]),
  brand("ge",       "GE Wind",           "#0891b2", [1597]),
] as const;

export const WIND_MANUFACTURER_BRANDS_MAP: ReadonlyMap<string, WindManufacturerBrand> = new Map(
  WIND_MANUFACTURER_BRANDS.map((b) => [b.key, b]),
);

/** Standard-Farbe für Hersteller, die nicht in der Liste sind. */
export const WIND_MANUFACTURER_OTHER_COLOR = "#737373";
export const WIND_MANUFACTURER_OTHER_LABEL = "Sonstige";

/**
 * Erzeugt einen `in`-Filter-Constraint für die gewählten Marken.
 * Gibt undefined zurück, wenn keine Marken gewählt.
 */
export function brandFilterConstraint(
  brandKeys: string[],
): ThematicConstraint | undefined {
  const idStrings: string[] = [];
  for (const key of brandKeys) {
    const b = WIND_MANUFACTURER_BRANDS_MAP.get(key);
    if (b) idStrings.push(...b.catalogIdStrings);
  }
  if (idStrings.length === 0) return undefined;
  // Hersteller ist in PMTiles als String gespeichert → String-Werte im `in`-Filter
  return { field: "hersteller", operator: "in", value: idStrings };
}
