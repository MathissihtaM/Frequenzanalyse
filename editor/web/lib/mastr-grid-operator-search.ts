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
  matchesOperatorName,
  normalizeOperatorQuery,
  wordsFromNorm,
} from "@/lib/mastr-operator-utils";

export type GridOperatorSuggestion = {
  label: string;
  query: string;
};

const MAX_RESULTS = 8;

/** ÜNB-Regelzonen — statische Vorschläge. */
export const UENB_REGELZONE_SUGGESTIONS: GridOperatorSuggestion[] = [
  { label: "50Hertz", query: "50Hertz" },
  { label: "Amprion", query: "Amprion" },
  { label: "TenneT", query: "TenneT" },
  { label: "TransnetBW", query: "TransnetBW" },
];

/** Bekannte Verteilnetzbetreiber für schnelle Treffer (Markenname → Suchstring). */
const FEATURED_GRID_OPERATORS: GridOperatorSuggestion[] = [
  { label: "Westnetz", query: "Westnetz" },
  { label: "Avacon Netz", query: "Avacon" },
  { label: "E.DIS Netz", query: "E.DIS" },
  { label: "Bayernwerk Netz", query: "Bayernwerk" },
  { label: "Syna (enviaM)", query: "Syna" },
  { label: "EWE Netz", query: "EWE Netz" },
  { label: "Netze BW", query: "Netze BW" },
  { label: "Schleswig-Holstein Netz", query: "Schleswig-Holstein Netz" },
  { label: "Mitnetz", query: "Mitnetz" },
  { label: "Mitteldeutsche Netzgesellschaft", query: "Mitteldeutsche Netzgesellschaft" },
  { label: "Stromnetz Berlin", query: "Stromnetz Berlin" },
  { label: "Hamburger Energienetze", query: "Hamburger Energienetze" },
];

function matchesQuery(label: string, queryNorm: string, filterWs: string[]): boolean {
  const nameNorm = normalizeOperatorQuery(label);
  if (filterWs.length === 0) return true;
  return filterWs.every((w) => nameNorm.includes(w));
}

function scoreGridOperatorName(nameLower: string, filterWs: string[]): number {
  let score = 0;
  if (nameLower.includes("netz")) score += 4;
  if (nameLower.includes("netzgesellschaft")) score += 2;
  if (nameLower.includes("übertragungsnetz")) score += 3;
  for (const w of filterWs) {
    if (nameLower.startsWith(w)) score += 3;
    else if (nameLower.includes(w)) score += 1;
  }
  return score;
}

function dedupeSuggestions(items: GridOperatorSuggestion[]): GridOperatorSuggestion[] {
  const seen = new Set<string>();
  const out: GridOperatorSuggestion[] = [];
  for (const item of items) {
    const key = normalizeOperatorQuery(item.label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function staticMatches(rawQuery: string): GridOperatorSuggestion[] {
  const filterWs = filterWords(rawQuery);
  const queryNorm = normalizeOperatorQuery(rawQuery);
  if (queryNorm.length < 2) return [];

  const featured = FEATURED_GRID_OPERATORS.filter((s) => matchesQuery(s.label, queryNorm, filterWs));
  const uenb = UENB_REGELZONE_SUGGESTIONS.filter((s) => matchesQuery(s.label, queryNorm, filterWs));
  return dedupeSuggestions([...featured, ...uenb]);
}

async function searchMarktakteureGridOperators(rawQuery: string): Promise<GridOperatorSuggestion[]> {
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
    const snap =
      tokens.length > 0
        ? await getDocs(
            query(
              collection(db, "mastr_marktakteure"),
              where("searchTokens", "array-contains-any", tokens),
              limit(40),
            ),
          )
        : await getDocs(
            query(
              collection(db, "mastr_marktakteure"),
              orderBy("nameLower"),
              where("nameLower", ">=", prefix),
              where("nameLower", "<=", `${prefix}\uf8ff`),
              limit(40),
            ),
          );

    const hits: { label: string; query: string; score: number }[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const firmenname = String(d.firmenname ?? "").trim();
      if (!firmenname) return;

      const nameLower =
        typeof d.nameLower === "string" && d.nameLower
          ? d.nameLower
          : normalizeOperatorQuery(firmenname);

      if (!matchesOperatorName(nameLower, filterWs)) return;

      const score = scoreGridOperatorName(nameLower, filterWs);
      hits.push({ label: firmenname, query: firmenname, score });
    });

    hits.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, "de"));
    return hits.slice(0, MAX_RESULTS).map(({ label, query: value }) => ({ label, query: value }));
  } catch {
    return [];
  }
}

/** Autocomplete für Netzbetreiber-Filter (Verteilnetz + ÜNB). */
export async function searchGridOperators(rawQuery: string): Promise<GridOperatorSuggestion[]> {
  const staticHits = staticMatches(rawQuery);
  const remoteHits = await searchMarktakteureGridOperators(rawQuery);
  return dedupeSuggestions([...staticHits, ...remoteHits]).slice(0, MAX_RESULTS);
}

/** Autocomplete für Regelzone-Filter (nur die vier ÜNB). */
export function searchRegelzoneSuggestions(rawQuery: string): GridOperatorSuggestion[] {
  return staticMatches(rawQuery).filter((s) =>
    UENB_REGELZONE_SUGGESTIONS.some((u) => normalizeOperatorQuery(u.label) === normalizeOperatorQuery(s.label)),
  );
}

export function filterFieldHasAutocomplete(field: string): boolean {
  return field === "betreiberName" || field === "netzbetreiberName" || field === "regelzone";
}
