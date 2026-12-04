/**
 * Redispatch-Karten-Cache in Firestore (`redispatch_cache`).
 * Wird vom Netztransparenz-Sync befüllt — gematchte Events inkl. lat/lon.
 */

import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import type { RedispatchEvent } from "@/lib/redispatch-events";
import type { MatchedRedispatchEvent } from "@/lib/redispatch-plant-match";

export const REDISPATCH_CACHE_COLLECTION = "redispatch_cache";

export type RedispatchCacheMeta = {
  refreshedAt: string;
  days: string[];
  totalEvents: number;
  skippedUnmatched?: number;
  unmatchedPlants?: string[];
  matchedPlants?: number;
  source?: string;
  timezone?: string;
};

export type RedispatchPlantRegistryEntry = {
  plantKey: string;
  plantName: string;
  lat: number;
  lon: number;
  mastrId?: string;
  energyType?: string;
  matchSource?: string;
};

export type RedispatchDayDoc = {
  dayKey: string;
  events: RedispatchFirestoreEvent[];
  eventCount: number;
  refreshedAt: string;
};

/** Event wie in Firestore gespeichert (bereits mit Koordinaten). */
export type RedispatchFirestoreEvent = RedispatchEvent & {
  lat: number;
  lon: number;
  mastrId?: string;
  locEnergyType?: string;
  plantName?: string;
};

export function firestoreEventToMatched(ev: RedispatchFirestoreEvent): MatchedRedispatchEvent {
  return {
    begin: ev.begin,
    end: ev.end,
    plant: ev.plant,
    direction: ev.direction,
    reason: ev.reason,
    meanMw: ev.meanMw,
    maxMw: ev.maxMw,
    energyMwh: ev.energyMwh,
    instructingTso: ev.instructingTso,
    requestingTso: ev.requestingTso,
    energyType: ev.energyType,
    loc: {
      plantName: ev.plantName ?? ev.plant,
      lat: ev.lat,
      lon: ev.lon,
      mastrId: ev.mastrId,
      energyType: ev.locEnergyType,
      matchSource: "mastr",
    },
  };
}

export async function fetchRedispatchCacheMeta(): Promise<RedispatchCacheMeta | null> {
  const db = getFirestoreDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, REDISPATCH_CACHE_COLLECTION, "meta"));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!Array.isArray(data.days)) return null;
    return {
      refreshedAt: String(data.refreshedAt ?? ""),
      days: data.days.map(String),
      totalEvents: Number(data.totalEvents ?? 0),
      skippedUnmatched: data.skippedUnmatched != null ? Number(data.skippedUnmatched) : undefined,
      unmatchedPlants: Array.isArray(data.unmatchedPlants)
        ? data.unmatchedPlants.map(String)
        : undefined,
      matchedPlants: data.matchedPlants != null ? Number(data.matchedPlants) : undefined,
      source: typeof data.source === "string" ? data.source : undefined,
      timezone: typeof data.timezone === "string" ? data.timezone : undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchRedispatchDayFromFirestore(
  dayKey: string,
): Promise<RedispatchDayDoc | null> {
  const db = getFirestoreDb();
  if (!db) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return null;
  try {
    const snap = await getDoc(
      doc(db, REDISPATCH_CACHE_COLLECTION, "days", "items", dayKey),
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    const events = Array.isArray(data.events) ? (data.events as RedispatchFirestoreEvent[]) : [];
    return {
      dayKey,
      events,
      eventCount: Number(data.eventCount ?? events.length),
      refreshedAt: String(data.refreshedAt ?? ""),
    };
  } catch {
    return null;
  }
}

/** Lädt die neuesten N Tage parallel (Fallback wenn Meta fehlt). */
export async function fetchRedispatchPlantRegistry(
  plantKey: string,
): Promise<RedispatchPlantRegistryEntry | null> {
  const db = getFirestoreDb();
  if (!db) return null;
  const key = plantKey.trim().toLowerCase();
  if (!key) return null;
  try {
    const snap = await getDoc(
      doc(db, REDISPATCH_CACHE_COLLECTION, "plants", "items", key),
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    const lat = Number(data.lat);
    const lon = Number(data.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      plantKey: key,
      plantName: String(data.plantName ?? plantKey),
      lat,
      lon,
      mastrId: typeof data.mastrId === "string" ? data.mastrId : undefined,
      energyType: typeof data.energyType === "string" ? data.energyType : undefined,
      matchSource: typeof data.matchSource === "string" ? data.matchSource : undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchRecentRedispatchDays(maxDays = 90): Promise<RedispatchDayDoc[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  try {
    const q = query(
      collection(db, REDISPATCH_CACHE_COLLECTION, "days", "items"),
      orderBy("dayKey", "desc"),
      limit(maxDays),
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      const events = Array.isArray(data.events) ? (data.events as RedispatchFirestoreEvent[]) : [];
      return {
        dayKey: d.id,
        events,
        eventCount: Number(data.eventCount ?? events.length),
        refreshedAt: String(data.refreshedAt ?? ""),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAllMatchedEventsFromFirestore(maxDays = 90): Promise<{
  meta: RedispatchCacheMeta | null;
  matched: MatchedRedispatchEvent[];
}> {
  const meta = await fetchRedispatchCacheMeta();
  const dayKeys = meta?.days?.slice(0, maxDays) ?? [];
  const matched: MatchedRedispatchEvent[] = [];

  if (dayKeys.length > 0) {
    const docs = await Promise.all(dayKeys.map((dk) => fetchRedispatchDayFromFirestore(dk)));
    for (const dayDoc of docs) {
      if (!dayDoc) continue;
      for (const ev of dayDoc.events) {
        if (typeof ev.lat !== "number" || typeof ev.lon !== "number") continue;
        matched.push(firestoreEventToMatched(ev));
      }
    }
    return { meta, matched };
  }

  const recent = await fetchRecentRedispatchDays(maxDays);
  for (const dayDoc of recent) {
    for (const ev of dayDoc.events) {
      if (typeof ev.lat !== "number" || typeof ev.lon !== "number") continue;
      matched.push(firestoreEventToMatched(ev));
    }
  }
  return { meta, matched };
}
