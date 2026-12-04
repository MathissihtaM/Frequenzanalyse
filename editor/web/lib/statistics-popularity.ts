import { doc, getDoc, onSnapshot, type Unsubscribe } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import {
  decodeWeeklyHrefKey,
  getStatisticsWeekKey,
  STATISTICS_WEEKLY_VIEWS_DOC,
} from "@/lib/statistics-popularity-shared";

export type WeeklyViewEntry = {
  href: string;
  count: number;
};

export type WeeklyViewsDoc = {
  weekKey: string;
  counts: Record<string, number>;
  updatedAt?: string;
};

export { STATISTICS_WEEKLY_VIEWS_DOC, getStatisticsWeekKey } from "@/lib/statistics-popularity-shared";

function countsToEntries(counts: Record<string, number>, limit: number): WeeklyViewEntry[] {
  return Object.entries(counts)
    .map(([key, count]) => ({ href: decodeWeeklyHrefKey(key), count }))
    .filter((e) => e.href.startsWith("/statistics") && e.href !== "/statistics")
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export async function fetchWeeklyPopularStats(limit = 4): Promise<WeeklyViewEntry[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const weekKey = getStatisticsWeekKey();
  const ref = doc(db, "app_config", STATISTICS_WEEKLY_VIEWS_DOC);
  const snap = await getDoc(ref);
  if (!snap.exists()) return [];
  const data = snap.data() as WeeklyViewsDoc;
  if (data.weekKey !== weekKey || !data.counts) return [];
  return countsToEntries(data.counts, limit);
}

export function subscribeWeeklyPopularStats(
  cb: (entries: WeeklyViewEntry[]) => void,
  limit = 4,
): Unsubscribe {
  const db = getFirestoreDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  const weekKey = getStatisticsWeekKey();
  const ref = doc(db, "app_config", STATISTICS_WEEKLY_VIEWS_DOC);
  return onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      cb([]);
      return;
    }
    const data = snap.data() as WeeklyViewsDoc;
    if (data.weekKey !== weekKey || !data.counts) {
      cb([]);
      return;
    }
    cb(countsToEntries(data.counts, limit));
  }, () => cb([]));
}

export async function recordStatisticsPageView(href: string): Promise<void> {
  if (!href.startsWith("/statistics") || href === "/statistics") return;
  try {
    await fetch("/api/statistics/record-visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ href }),
    });
  } catch {
    /* optional when API unavailable on static hosting */
  }
}
