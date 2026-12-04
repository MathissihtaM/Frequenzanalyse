/**
 * ENTSO-E „Actual Generation per Plant“ (DE-LU): Index + Zeitreihen aus GCS-Blobs.
 * Verknüpfung zur Karte erfolgt per Namens-Matching (MaStR-Name ↔ ENTSO-E plant_name),
 * siehe PowerGridMap / README.
 */

import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { seriesPointsFromDoc } from "@/lib/entsoe-series";
import { ENTSOE_EIC_ALIASES } from "@/lib/entsoe-plant-aliases";
import { PLANT_DEFAULT_ZONE, plantBlobPath } from "@/lib/plant-zones";

/** Logischer Pfad unter dem Storage-Prefix (ohne „data/“). */
export const ENTSOE_PLANT_INDEX_PATH = "generation/per_plant/_index.json";

export type PlantIndexMeta = {
  plant_eic?: string;
  plant_name?: string;
  last_seen?: string;
};

/** JSON-Dokument des Per-Plant-Index (Sync schreibt Metadaten unter `data`). */
export type PlantIndexDoc = {
  data?: Record<string, PlantIndexMeta | unknown>;
  details?: { last_fetch_end?: string; data_schema?: string };
};

export type PlantNameMatch = {
  eic: string;
  plant_name: string;
};

const indexCache = new Map<string, { doc: PlantIndexDoc; fetchedAt: number }>();
const INDEX_TTL_MS = 5 * 60 * 1000;

export function normalizePlantName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lädt `generation/per_plant/_index.json` via Next-Proxy `/api/entsoe/blob`.
 * Kurzzeitig im Modul gecacht (Browser).
 */
export async function fetchPlantIndex(options?: { force?: boolean; zone?: string }): Promise<
  | { ok: true; doc: PlantIndexDoc }
  | { ok: false; error: string; hint?: string }
> {
  const zone = options?.zone ?? PLANT_DEFAULT_ZONE;
  const cached = indexCache.get(zone);
  if (!options?.force && cached && Date.now() - cached.fetchedAt < INDEX_TTL_MS) {
    return { ok: true, doc: cached.doc };
  }

  const base =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost:3000";
  const u = new URL("/api/entsoe/blob", base);
  u.searchParams.set("path", plantBlobPath(zone, ENTSOE_PLANT_INDEX_PATH));

  let res: Response;
  try {
    res = await fetch(u.toString(), { method: "GET", headers: { Accept: "application/json" } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    return { ok: false, error: msg };
  }

  const json = (await res.json()) as { error?: string; hint?: string; data?: unknown };

  if (!res.ok) {
    return {
      ok: false,
      error: typeof json.error === "string" ? json.error : `http_${res.status}`,
      hint: typeof json.hint === "string" ? json.hint : undefined,
    };
  }

  const doc = json as PlantIndexDoc;
  indexCache.set(zone, { doc, fetchedAt: Date.now() });
  return { ok: true, doc };
}

/**
 * Case-insensitive Substring-Match: Tile-Name vs. ENTSO-E `plant_name` (bidirektional).
 *
 * Matching-Regeln:
 * - `pn.includes(tn)`: ENTSO-E-Name enthält den Tile-Namen → immer ein Match (spezifischer Name).
 * - `tn.includes(pn)`: Tile-Name enthält den ENTSO-E-Namen → nur wenn pn mindestens
 *   MIN_CONTAINS_RATIO des Tile-Namens ausmacht. Verhindert, dass kurze Aggregate-Namen
 *   (z. B. „Weisweiler") fälschlicherweise einzelne Blöcke matchen und damit dieselbe
 *   Zeitreihe für mehrere Cluster-Einheiten geladen und aufsummiert wird.
 * - Alias-Treffer: exakte bidirektionale Substring-Prüfung ohne Ratio-Einschränkung.
 */
const MIN_CONTAINS_RATIO = 0.9;

export function matchPlantByName(tileName: string, indexDoc: PlantIndexDoc): {
  matches: PlantNameMatch[];
} {
  const raw = indexDoc.data;
  if (!raw || typeof raw !== "object") return { matches: [] };

  const tn = normalizePlantName(tileName);
  if (tn.length < 2) return { matches: [] };

  const out: PlantNameMatch[] = [];
  for (const [key, meta] of Object.entries(raw)) {
    if (!meta || typeof meta !== "object") continue;
    const m = meta as PlantIndexMeta;
    const plantNameRaw = typeof m.plant_name === "string" ? m.plant_name : "";
    const pn = normalizePlantName(plantNameRaw);
    if (pn.length < 2) continue;

    const eic = typeof m.plant_eic === "string" && m.plant_eic ? m.plant_eic : key;
    let aliasHit = false;
    const aliases = ENTSOE_EIC_ALIASES[eic];
    if (aliases) {
      for (const al of aliases) {
        const an = normalizePlantName(al);
        if (an.length >= 2 && tn.length >= 2 && (tn.includes(an) || an.includes(tn))) {
          aliasHit = true;
          break;
        }
      }
    }

    const lenRatioOk = pn.length >= tn.length * MIN_CONTAINS_RATIO;
    if (pn.includes(tn) || (tn.includes(pn) && lenRatioOk) || aliasHit) {
      out.push({
        eic,
        plant_name: plantNameRaw || eic,
      });
    }
  }

  const seen = new Set<string>();
  const deduped = out.filter((row) => {
    if (seen.has(row.eic)) return false;
    seen.add(row.eic);
    return true;
  });
  deduped.sort((a, b) => a.plant_name.localeCompare(b.plant_name, "de"));
  return { matches: deduped };
}

/** OSM-Tag `ref:EU:ENTSOE_EIC` oder vorbereitetes Tile-Feld `entsoe_eic`. */
export function extractEntsoeEicFromProps(
  props: Record<string, unknown> | null | undefined,
): string | null {
  if (!props) return null;
  const direct = props.entsoe_eic ?? props["ref:EU:ENTSOE_EIC"];
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  return null;
}

/** Direkter Treffer per ENTSO-E EIC (bevorzugt gegenüber Namens-Matching). */
export function matchPlantByEic(
  eic: string,
  indexDoc: PlantIndexDoc,
): PlantNameMatch | null {
  const norm = eic.trim().toUpperCase();
  if (norm.length < 4) return null;
  const raw = indexDoc.data;
  if (!raw || typeof raw !== "object") return null;

  const direct = raw[norm] ?? raw[eic.trim()];
  if (direct && typeof direct === "object") {
    const m = direct as PlantIndexMeta;
    const plantNameRaw = typeof m.plant_name === "string" ? m.plant_name : "";
    const resolvedEic =
      typeof m.plant_eic === "string" && m.plant_eic ? m.plant_eic : norm;
    return { eic: resolvedEic, plant_name: plantNameRaw || resolvedEic };
  }

  for (const [key, meta] of Object.entries(raw)) {
    if (!meta || typeof meta !== "object") continue;
    const m = meta as PlantIndexMeta;
    const peic =
      typeof m.plant_eic === "string" && m.plant_eic
        ? m.plant_eic.trim().toUpperCase()
        : "";
    if (peic === norm || key.trim().toUpperCase() === norm) {
      const plantNameRaw = typeof m.plant_name === "string" ? m.plant_name : "";
      return {
        eic: typeof m.plant_eic === "string" && m.plant_eic ? m.plant_eic : key,
        plant_name: plantNameRaw || key,
      };
    }
  }
  return null;
}

/**
 * EIC aus Tile-Properties, sonst Namens-Matching.
 */
export function matchPlantForTile(
  tileName: string,
  indexDoc: PlantIndexDoc,
  props?: Record<string, unknown> | null,
): { matches: PlantNameMatch[] } {
  const eic = extractEntsoeEicFromProps(props);
  if (eic) {
    const hit = matchPlantByEic(eic, indexDoc);
    if (hit) return { matches: [hit] };
  }
  return matchPlantByName(tileName, indexDoc);
}

export type HourlyMwPoint = { t: number; mw: number };

/** Aggregiert Messpunkte zu Stundenmitteln (UTC-Stunden). */
export function aggregateToHourlyMw(points: { t: number; mw: number }[]): HourlyMwPoint[] {
  if (!points.length) return [];
  const byHour = new Map<number, { sum: number; n: number }>();
  for (const p of points) {
    const hourStart = Math.floor(p.t / 3_600_000) * 3_600_000;
    const cell = byHour.get(hourStart) ?? { sum: 0, n: 0 };
    cell.sum += p.mw;
    cell.n += 1;
    byHour.set(hourStart, cell);
  }
  return [...byHour.entries()]
    .map(([t, { sum, n }]) => ({ t, mw: sum / Math.max(n, 1) }))
    .sort((a, b) => a.t - b.t);
}

/**
 * Lädt eine Einheit `generation/per_plant/{eic}.json` mit optionalem Zeitraumfilter.
 */
export async function fetchPlantTimeSeries(
  eic: string,
  fromIso: string,
  toIso: string,
): Promise<
  | { ok: true; doc: EntsoeScalarSeriesDoc; hourly: HourlyMwPoint[] }
  | { ok: false; error: string }
> {
  const safeEic = eic.trim();
  if (!safeEic) return { ok: false, error: "missing_eic" };

  const path = `generation/per_plant/${safeEic}.json`;
  const entries = await fetchEntsoeBlobs([path], { from: fromIso, to: toIso });
  const entry = entries[0];
  if (!entry?.ok) {
    const err =
      entry?.json && typeof (entry.json as { error?: string }).error === "string"
        ? (entry.json as { error: string }).error
        : "blob_fetch_failed";
    return { ok: false, error: err };
  }

  const doc = entry.json as EntsoeScalarSeriesDoc;
  const rawPoints = seriesPointsFromDoc(doc);
  const hourly = aggregateToHourlyMw(rawPoints);
  return { ok: true, doc, hourly };
}
