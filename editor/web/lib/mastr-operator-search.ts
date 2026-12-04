import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import {
  filterWords,
  firestoreTokens,
  hasOperatorPlants,
  matchesOperatorName,
  normalizeOperatorQuery,
  operatorStatsAnzahl,
  operatorStatsSummeKw,
  wordsFromNorm,
} from "@/lib/mastr-operator-utils";

export type OperatorSearchHit = {
  mastrNummer: string;
  firmenname: string;
  ort: string;
  anzahl: number;
  summeKw: number;
  byType: Record<string, number>;
};

const MAX_RESULTS = 15;
const PER_QUERY_LIMIT = 20;

/**
 * Sucht Betreiber in der Firestore-Collection mastr_marktakteure.
 * Nutzt denselben searchTokens-Mechanismus wie die Anlagensuche.
 */
export async function searchOperators(rawQuery: string): Promise<OperatorSearchHit[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  const db = getFirestoreDb();
  if (!db) return [];

  const tokens = firestoreTokens(q);
  const filterWs = filterWords(q);
  const norm = normalizeOperatorQuery(q);
  const words = wordsFromNorm(norm);
  const prefix = tokens.length === 0 ? (words.find((w) => w.length >= 3) ?? "") : "";

  if (tokens.length === 0 && prefix.length < 3) return [];

  try {
    let snap;
    if (tokens.length > 0) {
      snap = await getDocs(
        query(
          collection(db, "mastr_marktakteure"),
          where("searchTokens", "array-contains-any", tokens),
          limit(PER_QUERY_LIMIT),
        ),
      );
    } else {
      snap = await getDocs(
        query(
          collection(db, "mastr_marktakteure"),
          orderBy("nameLower"),
          where("nameLower", ">=", prefix),
          where("nameLower", "<=", `${prefix}\uf8ff`),
          limit(PER_QUERY_LIMIT),
        ),
      );
    }

    const hits: OperatorSearchHit[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const nameLower: string =
        typeof d.nameLower === "string" && d.nameLower
          ? d.nameLower
          : normalizeOperatorQuery(String(d.firmenname ?? ""));

      if (!matchesOperatorName(nameLower, filterWs)) return;
      if (!hasOperatorPlants(d)) return;

      hits.push({
        mastrNummer: docSnap.id,
        firmenname: String(d.firmenname ?? ""),
        ort: String(d.ort ?? ""),
        anzahl: operatorStatsAnzahl(d),
        summeKw: operatorStatsSummeKw(d),
        byType: typeof d.byType === "object" && d.byType ? (d.byType as Record<string, number>) : {},
      });
    });

    hits.sort((a, b) => b.summeKw - a.summeKw);
    return hits.slice(0, MAX_RESULTS);
  } catch {
    return [];
  }
}
