import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import { favoriteIdForHref } from "@/lib/user-data";
import {
  getStatisticsPageNavEntry,
  sectionLabel,
  type StatisticsDashboardSection,
} from "@/lib/statistics-sidebar-nav";

export type RecentStatVisit = {
  id: string;
  href: string;
  label: string;
  section: StatisticsDashboardSection;
  visitedAt: string;
};

const MAX_RECENT = 8;

function recentCol(uid: string) {
  const db = getFirestoreDb();
  if (!db) throw new Error("Firestore nicht verfügbar");
  return collection(db, "users", uid, "recent_visits");
}

function normalizeRecent(id: string, data: Record<string, unknown>): RecentStatVisit {
  const section = data.section as StatisticsDashboardSection;
  return {
    id,
    href: typeof data.href === "string" ? data.href : "",
    label: typeof data.label === "string" ? data.label : id,
    section: section ?? "markt",
    visitedAt:
      typeof data.visitedAt === "string" ? data.visitedAt : new Date(0).toISOString(),
  };
}

export async function recordRecentStatVisit(
  uid: string,
  href: string,
  label: string,
): Promise<void> {
  const db = getFirestoreDb();
  if (!db || !href.startsWith("/statistics")) return;

  const nav = getStatisticsPageNavEntry(href);
  const section = nav?.section ?? "markt";
  const id = favoriteIdForHref(href);
  await setDoc(
    doc(recentCol(uid), id),
    {
      href,
      label,
      section,
      visitedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export function subscribeRecentStatVisits(
  uid: string,
  cb: (items: RecentStatVisit[]) => void,
): Unsubscribe {
  const db = getFirestoreDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  return onSnapshot(query(recentCol(uid), orderBy("visitedAt", "desc")), (snap) => {
    cb(
      snap.docs
        .map((d) => normalizeRecent(d.id, d.data()))
        .filter((v) => v.href.startsWith("/statistics"))
        .slice(0, MAX_RECENT),
    );
  });
}

export function recentVisitSectionTag(section: StatisticsDashboardSection): string {
  return sectionLabel(section);
}
