/**
 * Zuordnung Netztransparenz `BETROFFENE_ANLAGE` → MaStR-Koordinaten.
 * Nutzt MaStR-Suche, ENTSO-E Per-Plant-Index und manuelle Aliase.
 */

import { fetchPlantIndex, matchPlantByName, normalizePlantName } from "@/lib/entsoe-plant";
import { searchMastrPlants, type MastrPlantSearchHit } from "@/lib/mastr-plant-search";
import { fetchRedispatchPlantRegistry } from "@/lib/redispatch-firestore";
import { lookupManualRedispatchPlant } from "@/lib/redispatch-plant-manual";
import {
  parseRedispatchDirection,
  type RedispatchEvent,
} from "@/lib/redispatch-events";
import {
  REDISPATCH_NON_PLANT_NAMES,
  REDISPATCH_PLANT_ALIASES,
  REDISPATCH_PLANT_COORDS,
} from "@/lib/redispatch-plant-aliases";

export type RedispatchPlantLocation = {
  plantName: string;
  lat: number;
  lon: number;
  mastrId?: string;
  energyType?: string;
  matchSource: "alias" | "mastr" | "entsoe+mastr";
};

const locationCache = new Map<string, RedispatchPlantLocation | null>();

export function normalizeRedispatchPlantKey(name: string): string {
  return normalizePlantName(name);
}

export function isRedispatchNonPlant(name: string): boolean {
  const key = normalizeRedispatchPlantKey(name);
  if (!key) return true;
  if (REDISPATCH_NON_PLANT_NAMES.has(key)) return true;
  if (key === "börse" || key.startsWith("börse ")) return true;
  return false;
}

/** Sync-Check: erscheint die Anlage auf der Redispatch-Karte? */
export function isRedispatchPlantOnMap(plantName: string): boolean {
  const trimmed = plantName.trim();
  if (!trimmed || isRedispatchNonPlant(trimmed)) return false;
  if (lookupManualRedispatchPlant(trimmed)) return true;
  const key = normalizeRedispatchPlantKey(trimmed);
  return staticCoordForPlant(key) !== null;
}

function aliasSearchTerms(plantName: string): string[] {
  const key = normalizeRedispatchPlantKey(plantName);
  const terms = new Set<string>([plantName.trim()]);
  const aliases = REDISPATCH_PLANT_ALIASES[key];
  if (aliases) {
    for (const a of aliases) terms.add(a);
  }
  for (const [aliasKey, aliasList] of Object.entries(REDISPATCH_PLANT_ALIASES)) {
    if (key.includes(aliasKey) || aliasKey.includes(key)) {
      terms.add(aliasKey);
      for (const a of aliasList) terms.add(a);
    }
  }
  return [...terms].filter((t) => t.length >= 2);
}

function staticCoordForPlant(key: string) {
  if (REDISPATCH_PLANT_COORDS[key]) return REDISPATCH_PLANT_COORDS[key];
  for (const [k, v] of Object.entries(REDISPATCH_PLANT_COORDS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return null;
}

function pickBestMastrHit(hits: MastrPlantSearchHit[], plantName: string): MastrPlantSearchHit | null {
  if (!hits.length) return null;
  const key = normalizeRedispatchPlantKey(plantName);
  const scored = hits.map((h) => {
    const hn = normalizePlantName(h.name);
    let score = h.bruttoKw ?? 0;
    if (hn === key) score += 1_000_000;
    else if (hn.includes(key) || key.includes(hn)) score += 100_000;
    return { hit: h, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.hit ?? null;
}

async function mastrLocationForTerms(terms: string[]): Promise<MastrPlantSearchHit | null> {
  for (const term of terms) {
    const hits = await searchMastrPlants(term, { maxResults: 8 });
    const best = pickBestMastrHit(hits, term);
    if (best) return best;
  }
  return null;
}

export async function resolveRedispatchPlantLocation(
  plantName: string,
  allowRemote = true,
): Promise<RedispatchPlantLocation | null> {
  const trimmed = plantName.trim();
  if (!trimmed || isRedispatchNonPlant(trimmed)) return null;

  const cacheKey = normalizeRedispatchPlantKey(trimmed);
  if (locationCache.has(cacheKey)) return locationCache.get(cacheKey) ?? null;

  const manualHit = lookupManualRedispatchPlant(trimmed);
  if (manualHit) {
    const loc: RedispatchPlantLocation = {
      plantName: trimmed,
      lat: manualHit.lat,
      lon: manualHit.lon,
      energyType: manualHit.energyType,
      matchSource: "alias",
    };
    locationCache.set(cacheKey, loc);
    return loc;
  }

  const staticCoord = staticCoordForPlant(cacheKey);
  if (staticCoord) {
    const loc: RedispatchPlantLocation = {
      plantName: trimmed,
      lat: staticCoord.lat,
      lon: staticCoord.lon,
      energyType: staticCoord.energyType,
      matchSource: "alias",
    };
    locationCache.set(cacheKey, loc);
    return loc;
  }

  if (!allowRemote) return null;

  const registryHit = await fetchRedispatchPlantRegistry(cacheKey);
  if (registryHit) {
    const loc: RedispatchPlantLocation = {
      plantName: trimmed,
      lat: registryHit.lat,
      lon: registryHit.lon,
      mastrId: registryHit.mastrId,
      energyType: registryHit.energyType,
      matchSource: "mastr",
    };
    locationCache.set(cacheKey, loc);
    return loc;
  }

  const terms = aliasSearchTerms(trimmed);

  const indexRes = await fetchPlantIndex();
  if (indexRes.ok) {
    for (const term of terms) {
      const { matches } = matchPlantByName(term, indexRes.doc);
      if (matches.length === 1) {
        const mastrHit = await mastrLocationForTerms([matches[0]!.plant_name, ...terms]);
        if (mastrHit) {
          const loc: RedispatchPlantLocation = {
            plantName: trimmed,
            lat: mastrHit.lat,
            lon: mastrHit.lon,
            mastrId: mastrHit.id,
            energyType: mastrHit.energyType,
            matchSource: "entsoe+mastr",
          };
          locationCache.set(cacheKey, loc);
          return loc;
        }
      }
    }
  }

  const mastrHit = await mastrLocationForTerms(terms);
  if (mastrHit) {
    const loc: RedispatchPlantLocation = {
      plantName: trimmed,
      lat: mastrHit.lat,
      lon: mastrHit.lon,
      mastrId: mastrHit.id,
      energyType: mastrHit.energyType,
      matchSource: terms.length > 1 ? "alias" : "mastr",
    };
    locationCache.set(cacheKey, loc);
    return loc;
  }

  locationCache.set(cacheKey, null);
  return null;
}

export type RedispatchPlantAggregate = {
  plantName: string;
  lat: number;
  lon: number;
  mastrId?: string;
  energyType?: string;
  eventCount: number;
  totalMwh: number;
  increaseMwh: number;
  decreaseMwh: number;
  netDirection: "increase" | "decrease" | "mixed";
  /** `mw`: Stundenwiedergabe (mittl. Leistung); sonst MWh gesamt. */
  metric?: "mwh" | "mw";
};

export type MatchedRedispatchEvent = RedispatchEvent & {
  loc: RedispatchPlantLocation;
};

export async function matchRedispatchEvents(events: RedispatchEvent[], options: { allowRemote?: boolean } = {}): Promise<{
  matched: MatchedRedispatchEvent[];
  unmatchedPlants: string[];
}> {
  const matched: MatchedRedispatchEvent[] = [];
  const unmatched = new Set<string>();

  for (const ev of events) {
    const plant = ev.plant.trim();
    if (!plant || isRedispatchNonPlant(plant)) continue;
    const loc = await resolveRedispatchPlantLocation(plant, options.allowRemote ?? true);
    if (!loc) {
      unmatched.add(plant);
      continue;
    }
    matched.push({ ...ev, loc });
  }

  return {
    matched,
    unmatchedPlants: [...unmatched].sort((a, b) => a.localeCompare(b, "de")),
  };
}

export async function aggregateRedispatchByPlant(events: RedispatchEvent[]): Promise<{
  aggregates: RedispatchPlantAggregate[];
  unmatchedPlants: string[];
  matchedCount: number;
}> {
  const byPlant = new Map<
    string,
    {
      loc: RedispatchPlantLocation;
      eventCount: number;
      totalMwh: number;
      increaseMwh: number;
      decreaseMwh: number;
    }
  >();
  const unmatched = new Set<string>();
  let matchedCount = 0;

  for (const ev of events) {
    const plant = ev.plant.trim();
    if (!plant || isRedispatchNonPlant(plant)) continue;

    const loc = await resolveRedispatchPlantLocation(plant);
    if (!loc) {
      unmatched.add(plant);
      continue;
    }
    matchedCount += 1;

    const key = normalizeRedispatchPlantKey(plant);
    const cell = byPlant.get(key) ?? {
      loc,
      eventCount: 0,
      totalMwh: 0,
      increaseMwh: 0,
      decreaseMwh: 0,
    };
    cell.eventCount += 1;
    const mwh = typeof ev.energyMwh === "number" && Number.isFinite(ev.energyMwh) ? ev.energyMwh : 0;
    cell.totalMwh += mwh;
    const dir = parseRedispatchDirection(ev.direction);
    if (dir === "increase") cell.increaseMwh += mwh;
    else if (dir === "decrease") cell.decreaseMwh += mwh;
    byPlant.set(key, cell);
  }

  const aggregates: RedispatchPlantAggregate[] = [...byPlant.values()].map((cell) => {
    let netDirection: RedispatchPlantAggregate["netDirection"] = "mixed";
    if (cell.increaseMwh > cell.decreaseMwh * 1.05) netDirection = "increase";
    else if (cell.decreaseMwh > cell.increaseMwh * 1.05) netDirection = "decrease";
    return {
      plantName: cell.loc.plantName,
      lat: cell.loc.lat,
      lon: cell.loc.lon,
      mastrId: cell.loc.mastrId,
      energyType: cell.loc.energyType,
      eventCount: cell.eventCount,
      totalMwh: cell.totalMwh,
      increaseMwh: cell.increaseMwh,
      decreaseMwh: cell.decreaseMwh,
      netDirection,
    };
  });

  aggregates.sort((a, b) => b.totalMwh - a.totalMwh);
  return {
    aggregates,
    unmatchedPlants: [...unmatched].sort((a, b) => a.localeCompare(b, "de")),
    matchedCount,
  };
}
