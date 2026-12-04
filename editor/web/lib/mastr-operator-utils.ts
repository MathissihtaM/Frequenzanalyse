export function normalizeOperatorQuery(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss");
}

export function wordsFromNorm(norm: string): string[] {
  return norm.split(/[^a-z0-9]+/).filter(Boolean);
}

export function firestoreTokens(raw: string): string[] {
  const norm = normalizeOperatorQuery(raw);
  const uniq = [...new Set(wordsFromNorm(norm).filter((w) => w.length >= 3))];
  return uniq.slice(0, 10);
}

export function filterWords(raw: string): string[] {
  return wordsFromNorm(normalizeOperatorQuery(raw)).filter((w) => w.length >= 2);
}

export function matchesOperatorName(nameLower: string, filterWs: string[]): boolean {
  if (filterWs.length === 0) return true;
  return filterWs.every((w) => nameLower.includes(w));
}

/** Generische Begriffe — keine echten Marken/Konzerne (Gruppen-Index-Artefakte). */
export const GENERIC_BRAND_KEYS = new Set([
  "windenergie",
  "windkraft",
  "windpark",
  "burgerwind",
  "burgerwindpark",
  "buergersolarpark",
  "solarpark",
  "solarkraftwerk",
  "solaranlage",
  "solar",
  "photovoltaik",
  "photovoltaikpark",
  "energiepark",
  "energie",
  "regenerativ",
  "regenerative",
  "kraftwerk",
  "anlage",
  "projekt",
  "erzeugung",
  "strom",
  "park",
  "wind",
  "pv",
]);

export function isGenericBrandKey(key: string): boolean {
  return GENERIC_BRAND_KEYS.has(normalizeOperatorQuery(key));
}

export function operatorStatsAnzahl(data: { anzahl?: unknown }): number {
  return typeof data.anzahl === "number" && Number.isFinite(data.anzahl) ? data.anzahl : 0;
}

export function operatorStatsSummeKw(data: { summeKw?: unknown }): number {
  return typeof data.summeKw === "number" && Number.isFinite(data.summeKw) ? data.summeKw : 0;
}

export function hasOperatorPlants(data: { anzahl?: unknown }): boolean {
  return operatorStatsAnzahl(data) > 0;
}
