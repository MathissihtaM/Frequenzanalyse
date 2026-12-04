"use client";

import { doc, getFirestore, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";

import { getFirebaseApp } from "@/lib/firebase";
import { STATISTICS_NAV_HIDDEN_FIRESTORE_DOC } from "@/lib/statistics-nav-blob-requirements";

/**
 * Liest die aus Firestore gepflegte Liste kaputter/leerer Statistik-Routen.
 * Ohne Firebase-Konfiguration oder bei Lesefehler: leeres Set (alle Einträge sichtbar).
 */
export function useStatisticsNavHiddenHrefs(): {
  hidden: ReadonlySet<string>;
  loaded: boolean;
} {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const app = getFirebaseApp();
    if (!app) {
      setLoaded(true);
      return;
    }

    const db = getFirestore(app);
    const ref = doc(
      db,
      STATISTICS_NAV_HIDDEN_FIRESTORE_DOC.collectionId,
      STATISTICS_NAV_HIDDEN_FIRESTORE_DOC.documentId,
    );

    const unsub = onSnapshot(
      ref,
      (snap) => {
        const raw = snap.data()?.hiddenHrefs;
        const next = new Set<string>();
        if (Array.isArray(raw)) {
          for (const h of raw) {
            if (typeof h === "string" && h.startsWith("/statistics")) next.add(h);
          }
        }
        setHidden(next);
        setLoaded(true);
      },
      () => {
        setHidden(new Set());
        setLoaded(true);
      },
    );

    return () => unsub();
  }, []);

  return { hidden, loaded };
}
