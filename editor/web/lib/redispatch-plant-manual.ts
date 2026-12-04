/**
 * Manuelles Redispatch-Anlagen-Matching (1.105 Einträge aus Netztransparenz-Archiv 2013–2026).
 * Generiert: `python3 scripts/build-redispatch-plant-manual-match.py`
 */

import manualDoc from "@/lib/redispatch-plant-manual-match.generated.json";
import { normalizePlantName } from "@/lib/entsoe-plant";

export type ManualPlantEntry = {
  plantName: string;
  lat: number;
  lon: number;
  energyType?: string;
  siteKey?: string;
  matchSource?: string;
  matchHow?: string;
  eventCount?: number;
};

type ManualDoc = {
  version: number;
  stats?: {
    uniquePlants: number;
    mappedPlants: number;
    mappedEvents: number;
    totalEvents: number;
  };
  entries: Record<string, ManualPlantEntry>;
};

const doc = manualDoc as ManualDoc;

export const REDISPATCH_MANUAL_MATCH_STATS = doc.stats;

export function lookupManualRedispatchPlant(plantName: string): ManualPlantEntry | null {
  const key = normalizePlantName(plantName);
  if (!key) return null;
  const entry = doc.entries[key];
  if (!entry || typeof entry.lat !== "number" || typeof entry.lon !== "number") return null;
  return entry;
}

/** Koordinaten-Lookup für Dev-Fixture / Blob-Fallback — ersetzt veraltete STATIC coords. */
export function manualCoordsForPlant(plantName: string): {
  lat: number;
  lon: number;
  energyType?: string;
} | null {
  const hit = lookupManualRedispatchPlant(plantName);
  if (!hit) return null;
  return { lat: hit.lat, lon: hit.lon, energyType: hit.energyType };
}
