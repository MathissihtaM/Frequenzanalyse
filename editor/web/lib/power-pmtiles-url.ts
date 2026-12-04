import { firebaseStoragePmtilesUrl } from "@/lib/pmtiles-storage-url";
import { getGridDataBaseUrl } from "@/lib/grid-data";

/**
 * PMTiles-URL für die Stromnetz-Vektorkarte.
 * Standard: Firebase Storage (Range-GET + CORS). Override: NEXT_PUBLIC_POWER_PMTILES_URL.
 * `/api/pmtiles/power` über Hosting funktioniert nicht — der CDN-Rewrite entfernt Range-Header.
 */
export function getPowerPmtilesUrl(): string {
  const gridBase = getGridDataBaseUrl();
  if (gridBase) return `${gridBase}/tiles/power.pmtiles`;
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_POWER_PMTILES_URL) {
    return process.env.NEXT_PUBLIC_POWER_PMTILES_URL;
  }
  return firebaseStoragePmtilesUrl("tiles/power.pmtiles");
}

/**
 * Globale OSM-Weltkarte (grobe Übertragungsnetze + OSM-Kraftwerke).
 * Override: NEXT_PUBLIC_POWER_WORLD_PMTILES_URL.
 */
export function getPowerWorldPmtilesUrl(): string | null {
  if (getGridDataBaseUrl()) return null;
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_POWER_WORLD_PMTILES_URL) {
    const v = process.env.NEXT_PUBLIC_POWER_WORLD_PMTILES_URL.trim();
    return v || null;
  }
  return firebaseStoragePmtilesUrl("tiles/power-world.pmtiles");
}
