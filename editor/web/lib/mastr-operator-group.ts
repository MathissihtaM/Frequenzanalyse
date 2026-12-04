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
  isGenericBrandKey,
  matchesOperatorName,
  normalizeOperatorQuery,
  operatorStatsAnzahl,
  operatorStatsSummeKw,
  wordsFromNorm,
} from "@/lib/mastr-operator-utils";
import type { OperatorSearchHit } from "@/lib/mastr-operator-search";
import { FEATURED_OPERATOR_BRANDS } from "@/lib/featured-operator-brands";

export type OperatorGroup = {
  /** Normalisierter Suchbegriff (URL-Slug). */
  id: string;
  /** Anzeigename (vom Nutzer eingegeben). */
  label: string;
  /** Original-Suchbegriff für Anlagen-Laden und Links. */
  query: string;
  mastrNummern: string[];
  firmenCount: number;
  anzahl: number;
  summeKw: number;
  byType: Record<string, number>;
};

const COLLECTION_GRUPPEN = "mastr_betreiber_gruppen";
const RAW_FETCH_LIMIT = 200;
const SEARCH_RESULT_LIMIT = 15;
const TOP_DEFAULT = 20;
/** Zusätzliche Gruppen laden, um generische Marken herauszufiltern. */
const TOP_FETCH_BUFFER = 40;

function mergeByType(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

function parseByType(raw: unknown): Record<string, number> {
  if (typeof raw !== "object" || !raw) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function groupDocToOperatorGroup(data: Record<string, unknown>, docId: string): OperatorGroup {
  const brandKey = String(data.brandKey ?? docId);
  const label = String(data.label ?? brandKey);
  const mastrNummern = Array.isArray(data.mastrNummern)
    ? data.mastrNummern.filter((x): x is string => typeof x === "string")
    : [];

  return {
    id: brandKey,
    label,
    query: label,
    mastrNummern,
    firmenCount: typeof data.firmenCount === "number" ? data.firmenCount : mastrNummern.length,
    anzahl: typeof data.anzahl === "number" ? data.anzahl : 0,
    summeKw: typeof data.summeKw === "number" ? data.summeKw : 0,
    byType: parseByType(data.byType),
  };
}

function aggregateGroup(rawQuery: string, hits: OperatorSearchHit[]): OperatorGroup {
  const q = rawQuery.trim();
  const norm = normalizeOperatorQuery(q);
  let anzahl = 0;
  let summeKw = 0;
  let byType: Record<string, number> = {};
  const mastrNummern: string[] = [];

  for (const h of hits) {
    anzahl += h.anzahl;
    summeKw += h.summeKw;
    byType = mergeByType(byType, h.byType);
    mastrNummern.push(h.mastrNummer);
  }

  return {
    id: norm,
    label: q,
    query: q,
    mastrNummern,
    firmenCount: hits.length,
    anzahl,
    summeKw,
    byType,
  };
}

function matchesGroupQuery(data: Record<string, unknown>, filterWs: string[]): boolean {
  if (filterWs.length === 0) return true;
  const nameLower =
    typeof data.nameLower === "string" && data.nameLower
      ? data.nameLower
      : normalizeOperatorQuery(String(data.brandKey ?? ""));
  const labelLower = normalizeOperatorQuery(String(data.label ?? ""));
  return filterWs.every((w) => nameLower.includes(w) || labelLower.includes(w));
}

async function searchFromGruppenIndex(rawQuery: string): Promise<OperatorGroup[]> {
  const q = rawQuery.trim();
  const db = getFirestoreDb();
  if (!db || q.length < 2) return [];

  const tokens = firestoreTokens(q);
  const filterWs = filterWords(q);
  if (tokens.length === 0) return [];

  const snap = await getDocs(
    query(
      collection(db, COLLECTION_GRUPPEN),
      where("searchTokens", "array-contains-any", tokens),
      orderBy("summeKw", "desc"),
      limit(SEARCH_RESULT_LIMIT),
    ),
  );

  const groups: OperatorGroup[] = [];
  snap.forEach((docSnap) => {
    if (docSnap.id === "_meta") return;
    const d = docSnap.data();
    if (!matchesGroupQuery(d, filterWs)) return;
    if (isGenericBrandKey(docSnap.id)) return;
    if (!hasOperatorPlants(d)) return;
    groups.push(groupDocToOperatorGroup(d, docSnap.id));
  });
  return groups;
}

async function fetchOperatorHits(rawQuery: string): Promise<OperatorSearchHit[]> {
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
          limit(RAW_FETCH_LIMIT),
        ),
      );
    } else {
      snap = await getDocs(
        query(
          collection(db, "mastr_marktakteure"),
          orderBy("nameLower"),
          where("nameLower", ">=", prefix),
          where("nameLower", "<=", `${prefix}\uf8ff`),
          limit(RAW_FETCH_LIMIT),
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
        byType: parseByType(d.byType),
      });
    });

    hits.sort((a, b) => b.summeKw - a.summeKw);
    return hits;
  } catch {
    return [];
  }
}

async function fetchTopFromMarktakteure(limitN: number): Promise<OperatorGroup[]> {
  const db = getFirestoreDb();
  if (!db) return [];

  try {
    const snap = await getDocs(
      query(
        collection(db, "mastr_marktakteure"),
        orderBy("summeKw", "desc"),
        limit(limitN),
      ),
    );
    const groups: OperatorGroup[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!hasOperatorPlants(d)) return;
      const label = String(d.firmenname ?? docSnap.id);
      const firstWord = wordsFromNorm(normalizeOperatorQuery(label))[0] ?? "";
      if (isGenericBrandKey(firstWord)) return;
      groups.push({
        id: docSnap.id,
        label,
        query: label,
        mastrNummern: [docSnap.id],
        firmenCount: 1,
        anzahl: operatorStatsAnzahl(d),
        summeKw: operatorStatsSummeKw(d),
        byType: parseByType(d.byType),
      });
    });
    return groups;
  } catch {
    return [];
  }
}

/** Top-N Betreiber-Gruppen nach installierter Leistung (vorindiziert). */
export async function fetchTopOperatorGroups(limitN = TOP_DEFAULT): Promise<OperatorGroup[]> {
  const db = getFirestoreDb();
  if (!db) return [];

  try {
    const snap = await getDocs(
      query(
        collection(db, COLLECTION_GRUPPEN),
        orderBy("summeKw", "desc"),
        limit(limitN + TOP_FETCH_BUFFER + 1),
      ),
    );
    const groups: OperatorGroup[] = [];
    snap.forEach((docSnap) => {
      if (docSnap.id === "_meta") return;
      if (isGenericBrandKey(docSnap.id)) return;
      const data = docSnap.data();
      if (!hasOperatorPlants(data)) return;
      groups.push(groupDocToOperatorGroup(data, docSnap.id));
    });
    if (groups.length > 0) return groups.slice(0, limitN);
  } catch {
    /* Index/Collection noch nicht da */
  }

  return fetchTopFromMarktakteure(limitN);
}

/**
 * Top-Anlagenbetreiber: kuratierte Liste (Branchenrankings) + Live-Zahlen aus MaStR.
 */
export async function fetchFeaturedTopOperatorGroups(
  limitN = TOP_DEFAULT,
): Promise<OperatorGroup[]> {
  const brands = FEATURED_OPERATOR_BRANDS.slice(0, limitN);
  const resolved = await Promise.all(
    brands.map(async (brand) => {
      const groups = await searchOperatorGroups(brand.query);
      const best = groups[0];
      if (best && best.anzahl > 0) {
        return { ...best, label: brand.label, query: brand.query };
      }
      return null;
    }),
  );
  return resolved.filter((g): g is OperatorGroup => g != null);
}

/**
 * Sucht Betreiber-Gruppen (vorindiziert in mastr_betreiber_gruppen),
 * Fallback: Live-Aggregation aus mastr_marktakteure.
 */
function preferLiveAggregation(indexed: OperatorGroup[], aggregated: OperatorGroup[]): OperatorGroup[] {
  if (aggregated.length === 0) return indexed;
  if (indexed.length === 0) return aggregated;

  const live = aggregated[0]!;
  const bestIndexed = indexed.reduce((a, b) => (b.summeKw > a.summeKw ? b : a), indexed[0]!);

  const indexedLooksIncomplete =
    live.anzahl > bestIndexed.anzahl ||
    live.firmenCount > bestIndexed.firmenCount ||
    live.summeKw > bestIndexed.summeKw * 1.05;

  return indexedLooksIncomplete ? aggregated : indexed;
}

export async function searchOperatorGroups(rawQuery: string): Promise<OperatorGroup[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  const [indexed, hits] = await Promise.all([
    searchFromGruppenIndex(q).catch(() => [] as OperatorGroup[]),
    fetchOperatorHits(q),
  ]);

  const aggregated = hits.length > 0 ? [aggregateGroup(q, hits)] : [];

  const result = preferLiveAggregation(indexed, aggregated);
  return result.filter((group) => group.anzahl > 0);
}
