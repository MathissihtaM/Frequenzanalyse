import type { MastrPlantSearchHit } from "@/lib/mastr-plant-search";

/** MaStR collections that never hold an ENTSO-E per-plant unit (≥ 100 MW thermal/hydro). */
const SKIP_COLLECTIONS = new Set(["mastr_pv", "mastr_wind"]);

/** Site part of an ENTSO-E unit label: "Neurath, Block F" → "Neurath", "Datteln 4" → "Datteln 4". */
export function plantMapQuery(label: string): string {
  return label.split(",")[0]!.replace(/\(.*?\)/g, "").trim();
}

const PREFIX = /^(?:GTHKW|HKW|GKW|KKW|KW|IKS|GKM|GKB|GuD(?:-Anlage)?|Kmw|GT|DT|Gasturbine)[\s-]+/i;

/** Fallback search terms: site part, then without plant-type prefixes / block suffixes, then the longest word. */
export function plantMapQueries(label: string, site?: string | null): string[] {
  const first = plantMapQuery(label);
  let core = first;
  for (let i = 0; i < 3; i++) core = core.replace(PREFIX, "");
  core = core.replace(/\s+Block\s+\S+$/i, "").replace(/[\s-]+(?:\d+\w?|[A-Z]|GuD|Gesamt|BHKW|Hkv|Mkv)$/u, "").replace(/-/g, " ").trim();
  const siteCore = site ? site.replace(/\s*\([^)]*\)/g, "").replace(PREFIX, "").replace(/^Kraftwerk\s+/i, "").trim() : "";
  const longest = [...core.split(/\s+/)].sort((a, b) => b.length - a.length)[0] ?? "";
  return [...new Set([first, core, siteCore, longest.length >= 6 ? longest : ""].filter((q) => q.length >= 3))];
}

/** Block token of a unit label ("Neurath, Block F" → "f", "HKW-Niehl-3" → "3"), lower-case. */
function blockToken(label: string): string | null {
  const m = /\bblock\s+([\p{L}\p{N}]+)/iu.exec(label) ?? /[\s-]([\p{L}]?\d+[\p{L}]?|[A-Z])\s*$/u.exec(label);
  return m ? m[1]!.toLowerCase() : null;
}

/**
 * Best MaStR unit for an ENTSO-E unit: skip PV/wind, prefer a name with the same block token,
 * then the gross power closest to the ENTSO-E nominal power.
 */
export function pickPlantMapHit(
  label: string,
  nominalMw: number | null,
  hits: readonly MastrPlantSearchHit[],
): MastrPlantSearchHit | null {
  const block = blockToken(label);
  // ENTSO-E units are ≥ 100 MW: drop small units (BHKW, PV roofs) that only share the site name.
  const minKw = nominalMw ? nominalMw * 200 : 50_000;
  const candidates = hits.filter(
    (h) => !SKIP_COLLECTIONS.has(h.collectionId) && Number.isFinite(h.lat) && Number.isFinite(h.lon) && (h.bruttoKw ?? 0) >= minKw,
  );
  if (!candidates.length) return null;
  const words = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  const score = (h: MastrPlantSearchHit) => {
    const blockHit = block && words(h.name).includes(block) ? 0 : 1;
    const mw = (h.bruttoKw ?? 0) / 1000;
    const powerGap = nominalMw ? Math.abs(mw - nominalMw) / nominalMw : -mw / 1e6;
    return blockHit * 10 + powerGap;
  };
  return [...candidates].sort((a, b) => score(a) - score(b))[0]!;
}

export type PlantCoord = { name: string; lat: number; lon: number; mastr: string };

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * ENTSO-E units located within `maxKm` of a map feature, best first:
 * same block token as the feature name ("Block G" ↔ "Neurath, Block G"), then distance.
 */
export function nearbyPlantUnits(
  coords: Record<string, PlantCoord>,
  lngLat: readonly [number, number],
  featureName: string,
  maxKm = 2,
): { eic: string; name: string; km: number }[] {
  const block = blockToken(featureName);
  return Object.entries(coords)
    .map(([eic, c]) => ({ eic, name: c.name, km: distanceKm(lngLat[1], lngLat[0], c.lat, c.lon), match: block != null && blockToken(c.name) === block }))
    .filter((u) => u.km <= maxKm)
    .sort((a, b) => Number(b.match) - Number(a.match) || a.km - b.km || a.name.localeCompare(b.name))
    .map(({ eic, name, km }) => ({ eic, name, km }));
}

let coordsPromise: Promise<Record<string, PlantCoord>> | null = null;
/** Unit locations built by scripts/build-plant-coords.ts (public/data/plant-coords.json), cached per page. */
export function loadPlantCoords(): Promise<Record<string, PlantCoord>> {
  coordsPromise ??= fetch("/data/plant-coords.json")
    .then((r) => (r.ok ? r.json() : { plants: {} }))
    .then((d: { plants?: Record<string, PlantCoord> }) => d.plants ?? {})
    .catch(() => ({}));
  return coordsPromise;
}
