import { doc, getDoc } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import type { StatSnapshot, StatSnapshotMap } from "@/lib/statistics-snapshot";
import type { RangePresetId } from "@/lib/time-range-filter";

export const STATS_CACHE_COLLECTION = "statistics_overview_cache";

/** Entspricht stündlichem Cloud-Function-Refresh (+ Puffer). */
export const CACHE_MAX_AGE_MS = 70 * 60 * 1000;

/** Snapshot-Row wie im Firestore-Dokument (ohne `loading`). */
export type CachedSnapshotRow = Omit<StatSnapshot, "loading">;

export type StatisticsCacheDoc = {
  preset: RangePresetId;
  refreshedAt: string;
  snapshots: Record<string, CachedSnapshotRow>;
};

/**
 * Liest ein Cache-Dokument aus Firestore.
 * Gibt `null` zurück wenn Firebase nicht konfiguriert oder Dokument fehlt.
 */
export async function readStatisticsOverviewCache(
  preset: RangePresetId,
): Promise<{ data: StatisticsCacheDoc; fresh: boolean } | null> {
  const db = getFirestoreDb();
  if (!db) return null;
  try {
    const ref = doc(db, STATS_CACHE_COLLECTION, preset);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as StatisticsCacheDoc;
    const ageMs = Date.now() - Date.parse(data.refreshedAt);
    return { data, fresh: ageMs < CACHE_MAX_AGE_MS };
  } catch {
    return null;
  }
}

/** Konvertiert ein Cache-Dokument in eine StatSnapshotMap. */
export function cacheDocToSnapshotMap(
  cacheDoc: StatisticsCacheDoc,
  filterIds?: Set<string>,
): StatSnapshotMap {
  const out: StatSnapshotMap = new Map();
  for (const [id, row] of Object.entries(cacheDoc.snapshots)) {
    if (!filterIds || filterIds.has(id)) {
      out.set(id, { ...row, loading: false });
    }
  }
  return out;
}
