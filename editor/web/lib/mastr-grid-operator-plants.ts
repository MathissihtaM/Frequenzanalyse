/**
 * Netzbetreiber-Loader für die thematische Karte.
 *
 * Strategie:
 * 1. Die 4 Übertragungsnetzbetreiber (ÜNB) direkt über das `regelzone`-Feld abrufen.
 * 2. Andere Netzbetreiber: MaStR-Nummern via `mastr_marktakteure` aufgelöst,
 *    dann gezielt per `netzbetreiberMastrNummer in batch` geladen.
 *
 * Beide Wege nutzen automatische Single-Field-Indizes (kein Composite nötig).
 */
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import {
  firestoreTokens,
  filterWords,
  matchesOperatorName,
  normalizeOperatorQuery,
} from "@/lib/mastr-operator-utils";
import { plantFromDocForGrid, type GridPlantPoint } from "@/lib/mastr-grid-plant-from-doc";

export type { GridPlantPoint };

/** ÜNB-Regelzonen-Labels wie im MaStR denormalisiert. */
const UENB_REGELZONE_LABELS: Record<string, string> = {
  "50hertz": "50Hertz",
  amprion: "Amprion",
  tennet: "TenneT",
  transnetbw: "TransnetBW",
};

const FIRESTORE_IN_MAX = 30;
const MAX_PER_BATCH = 2000;

const COLLECTIONS: readonly { collectionId: string; energyType: string }[] = [
  { collectionId: "mastr_wind", energyType: "wind" },
  { collectionId: "mastr_pv", energyType: "pv" },
  { collectionId: "mastr_biomass", energyType: "biomass" },
  { collectionId: "mastr_hydro", energyType: "hydro" },
  { collectionId: "mastr_combustion", energyType: "combustion" },
  { collectionId: "mastr_storage", energyType: "storage" },
  { collectionId: "mastr_gsgk", energyType: "gsgk" },
  { collectionId: "mastr_nuclear", energyType: "nuclear" },
];

function normalizeQuery(q: string): string {
  return normalizeOperatorQuery(q);
}

function findUenbLabel(q: string): string | undefined {
  const norm = normalizeQuery(q).replace(/[^a-z0-9]/g, "");
  for (const [key, label] of Object.entries(UENB_REGELZONE_LABELS)) {
    if (norm.includes(key.replace(/[^a-z0-9]/g, ""))) return label;
  }
  return undefined;
}

async function loadByRegelzone(
  regelzone: string,
): Promise<{ points: GridPlantPoint[]; capped: boolean }> {
  const db = getFirestoreDb();
  if (!db) return { points: [], capped: false };

  let capped = false;
  const tasks = COLLECTIONS.map(async ({ collectionId, energyType }) => {
    try {
      const snap = await getDocs(
        query(
          collection(db, collectionId),
          where("regelzone", "==", regelzone),
          limit(MAX_PER_BATCH),
        ),
      );
      if (snap.size >= MAX_PER_BATCH) capped = true;
      const pts: GridPlantPoint[] = [];
      snap.forEach((d) => {
        const pt = plantFromDocForGrid(d.id, d.data(), energyType);
        if (pt) pts.push(pt);
      });
      return pts;
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[loadByRegelzone] ${collectionId}`, err);
      }
      return [] as GridPlantPoint[];
    }
  });

  const nested = await Promise.all(tasks);
  return { points: nested.flat(), capped };
}

async function loadByNetzbetreiberMastrNummern(
  mastrNummern: string[],
): Promise<{ points: GridPlantPoint[]; capped: boolean }> {
  const db = getFirestoreDb();
  const unique = [...new Set(mastrNummern.filter(Boolean))];
  if (!db || unique.length === 0) return { points: [], capped: false };

  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += FIRESTORE_IN_MAX) {
    batches.push(unique.slice(i, i + FIRESTORE_IN_MAX));
  }

  let capped = false;
  const tasks = COLLECTIONS.flatMap(({ collectionId, energyType }) =>
    batches.map(async (batch) => {
      try {
        const snap = await getDocs(
          query(
            collection(db, collectionId),
            where("netzbetreiberMastrNummer", "in", batch),
            limit(MAX_PER_BATCH),
          ),
        );
        if (snap.size >= MAX_PER_BATCH) capped = true;
        const pts: GridPlantPoint[] = [];
        snap.forEach((d) => {
          const pt = plantFromDocForGrid(d.id, d.data(), energyType);
          if (pt) pts.push(pt);
        });
        return pts;
      } catch (err) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[loadByNetzbetreiberMastrNummern] ${collectionId}`, err);
        }
        return [] as GridPlantPoint[];
      }
    }),
  );

  const nested = await Promise.all(tasks);
  return { points: nested.flat(), capped };
}

async function resolveNetzbetreiberMastrNummern(rawQuery: string): Promise<string[]> {
  const db = getFirestoreDb();
  if (!db) return [];

  const tokens = firestoreTokens(rawQuery);
  if (tokens.length === 0) return [];

  const filterWs = filterWords(rawQuery);
  try {
    const snap = await getDocs(
      query(
        collection(db, "mastr_marktakteure"),
        where("searchTokens", "array-contains-any", tokens),
        limit(200),
      ),
    );
    const ids: string[] = [];
    snap.forEach((d) => {
      const x = d.data();
      const nl =
        typeof x.nameLower === "string" && x.nameLower
          ? x.nameLower
          : normalizeOperatorQuery(String(x.firmenname ?? ""));
      if (!matchesOperatorName(nl, filterWs)) return;
      ids.push(d.id);
    });
    return ids;
  } catch {
    return [];
  }
}

/**
 * Lädt Anlagen für einen Netzbetreiber.
 * ÜNB werden per `regelzone` geladen, andere per MaStR-Nummern-Auflösung.
 */
export async function loadGridOperatorPlants(
  rawQuery: string,
): Promise<{ points: GridPlantPoint[]; capped: boolean }> {
  const q = rawQuery.trim();
  if (q.length < 2) return { points: [], capped: false };

  const uenbLabel = findUenbLabel(q);
  if (uenbLabel) {
    return loadByRegelzone(uenbLabel);
  }

  const mastrNummern = await resolveNetzbetreiberMastrNummern(q);
  if (mastrNummern.length === 0) return { points: [], capped: false };
  return loadByNetzbetreiberMastrNummern(mastrNummern);
}
