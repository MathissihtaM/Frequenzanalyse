import {
  collection,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";

/** MaStR-Sammlungen ↔ energy_type der Vektorkacheln */
const MASTR_COLLECTIONS: readonly { collectionId: string; energyType: string }[] = [
  { collectionId: "mastr_wind", energyType: "wind" },
  { collectionId: "mastr_pv", energyType: "pv" },
  { collectionId: "mastr_biomass", energyType: "biomass" },
  { collectionId: "mastr_hydro", energyType: "hydro" },
  { collectionId: "mastr_combustion", energyType: "combustion" },
  { collectionId: "mastr_storage", energyType: "storage" },
  { collectionId: "mastr_gsgk", energyType: "gsgk" },
  { collectionId: "mastr_nuclear", energyType: "nuclear" },
];

export type MastrPlantSearchHit = {
  id: string;
  collectionId: string;
  energyType: string;
  name: string;
  lat: number;
  lon: number;
  bruttoKw: number | null;
};

const MAX_RESULTS = 20;
const PER_COLLECTION_LIMIT = 24;

export type SearchMastrPlantsOptions = {
  /** Max. Firestore-Collection-Abfragen (Standard: alle Collections). */
  maxCollections?: number;
  /** Max. Treffer nach Sortierung (Standard: 20). */
  maxResults?: number;
};

export function normalizeMastrNameLower(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss");
}

function wordsFromNormalized(norm: string): string[] {
  return norm.split(/[^a-z0-9]+/).filter(Boolean);
}

/** Für array-contains-any (Firestore max. 10 Werte). */
function firestoreTokens(raw: string): string[] {
  const norm = normalizeMastrNameLower(raw);
  const uniq = [...new Set(wordsFromNormalized(norm).filter((w) => w.length >= 3))];
  return uniq.slice(0, 10);
}

/** Include block letters such as H in “Niederaußem H”. */
function filterWords(raw: string): string[] {
  const norm = normalizeMastrNameLower(raw);
  return wordsFromNormalized(norm);
}

function numKw(data: Record<string, unknown>): number | null {
  for (const k of ["bruttoleistungKw", "nettonennleistungKw"] as const) {
    const v = data[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim()) {
      const n = Number.parseFloat(v.replace(",", "."));
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function snapToHits(
  snap: Awaited<ReturnType<typeof getDocs>>,
  collectionId: string,
  energyType: string,
  filterWs: string[],
): MastrPlantSearchHit[] {
  const out: MastrPlantSearchHit[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    const rawName = String(d.nameStromerzeugungseinheit ?? "").trim();
    const nameLower =
      typeof d.nameLower === "string" && d.nameLower.trim()
        ? d.nameLower
        : normalizeMastrNameLower(rawName);
    if (!filterWs.every((w) => w.length === 1
      ? wordsFromNormalized(nameLower).includes(w)
      : nameLower.includes(w))) return;

    const lat = typeof d.lat === "number" ? d.lat : Number(d.lat);
    const lon = typeof d.lon === "number" ? d.lon : Number(d.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

    out.push({
      id: docSnap.id,
      collectionId,
      energyType,
      name: rawName || docSnap.id,
      lat,
      lon,
      bruttoKw: numKw(d),
    });
  });
  return out;
}

/**
 * Sucht Stromerzeugungseinheiten in allen MaStR-Collections.
 * Nutzt searchTokens (array-contains-any) und optional Präfix auf nameLower — echtes Substring-Matching per Filter.
 */
export async function searchMastrPlants(
  rawQuery: string,
  options?: SearchMastrPlantsOptions,
): Promise<MastrPlantSearchHit[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  const db = getFirestoreDb();
  if (!db) return [];

  const maxResults = options?.maxResults ?? MAX_RESULTS;
  const collections =
    options?.maxCollections != null && options.maxCollections > 0
      ? MASTR_COLLECTIONS.slice(0, options.maxCollections)
      : MASTR_COLLECTIONS;

  const tokens = firestoreTokens(q);
  const filterWs = filterWords(q);
  const norm = normalizeMastrNameLower(q);
  const exactId = /^SEE\d+$/i.test(q) ? q.toUpperCase() : null;
  const prefix = norm;

  const tasks = collections.map(async ({ collectionId, energyType }) => {
    try {
      if (exactId) {
        const snap = await getDocs(query(collection(db, collectionId), where(documentId(), "==", exactId)));
        return snapToHits(snap, collectionId, energyType, []);
      }
      const queries = [];
      if (tokens.length > 0) {
        queries.push(query(
          collection(db, collectionId),
          where("searchTokens", "array-contains-any", tokens),
          limit(PER_COLLECTION_LIMIT),
        ));
      }
      // Tokens match whole words. Always include the prefix query so partial
      // names (and two-character queries) work while the user is typing.
      queries.push(query(
        collection(db, collectionId),
        orderBy("nameLower"),
        where("nameLower", ">=", prefix),
        where("nameLower", "<=", `${prefix}\uf8ff`),
        limit(PER_COLLECTION_LIMIT),
      ));
      const snapshots = await Promise.allSettled(queries.map((qy) => getDocs(qy)));
      return snapshots.flatMap((result) => result.status === "fulfilled"
        ? snapToHits(result.value, collectionId, energyType, filterWs) : []);
    } catch {
      return [];
    }
  });

  const nested = await Promise.all(tasks);
  const merged = nested.flat();

  const dedupe = new Map<string, MastrPlantSearchHit>();
  for (const h of merged) {
    const key = `${h.collectionId}:${h.id}`;
    if (!dedupe.has(key)) dedupe.set(key, h);
  }

  const sorted = [...dedupe.values()].sort((a, b) => {
    const ak = a.bruttoKw ?? 0;
    const bk = b.bruttoKw ?? 0;
    if (bk !== ak) return bk - ak;
    return a.name.localeCompare(b.name, "de");
  });

  return sorted.slice(0, maxResults);
}
