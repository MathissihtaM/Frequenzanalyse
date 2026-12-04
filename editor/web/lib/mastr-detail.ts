import { doc, getDoc } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import { isPypsaFirestoreDoc, isPypsaPlantId } from "@/lib/pypsa-detail-display";

export type MastrFirestoreDetailRow = {
  unitId: string;
  data: Record<string, unknown> | null;
  loadErr?: string;
};

const CLUSTER_TILE_ID_PREFIXES = ["c:", "wf:", "sf:"] as const;

/** Einzelne MaStR-Einheit aus Tile-Cluster-IDs (c:/wf:/sf:) ableiten. */
export function normalizeMastrUnitId(raw: string | undefined | null): string | null {
  const id = String(raw ?? "").trim();
  if (!id) return null;
  const lower = id.toLowerCase();
  if (CLUSTER_TILE_ID_PREFIXES.some((prefix) => lower.startsWith(prefix))) return null;
  if (lower === "c" || lower === "wf" || lower === "sf") return null;
  return id;
}

/** energy_type aus PMTiles / MaStR-Summary → Firestore-Collection (siehe mastr_firestore.py). */
const ENERGY_TYPE_TO_COLLECTION: Record<string, string> = {
  wind: "mastr_wind",
  pv: "mastr_pv",
  /** ältere/alternative Tile-Bezeichnungen */
  solar: "mastr_pv",
  photovoltaic: "mastr_pv",
  photovoltaik: "mastr_pv",
  biomass: "mastr_biomass",
  hydro: "mastr_hydro",
  combustion: "mastr_combustion",
  storage: "mastr_storage",
  gsgk: "mastr_gsgk",
  nuclear: "mastr_nuclear",
};

/**
 * Lädt ein MaStR-Dokument (Dokument-ID = EinheitMastrNummer).
 * Cluster-Tiles (`id` beginnt mit `c:`) haben keine einzelne Firestore-Zeile.
 */
export async function fetchMastrFirestoreDetail(
  energyType: string | undefined,
  unitId: string | undefined,
): Promise<Record<string, unknown> | null> {
  if (!energyType || !unitId) return null;
  const id = normalizeMastrUnitId(unitId);
  if (!id) return null;

  const key = String(energyType).toLowerCase().trim().replace(/\s+/g, "_").replace(/-/g, "_");
  const collectionId = ENERGY_TYPE_TO_COLLECTION[key];
  if (!collectionId) return null;

  const db = getFirestoreDb();
  if (!db) return null;

  const snap = await getDoc(doc(db, collectionId, id));
  if (!snap.exists()) return null;
  return snap.data() as Record<string, unknown>;
}

const DEFAULT_BATCH_CONCURRENCY = 8;
const DEFAULT_BATCH_MAX_UNITS = 48;

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
  isCancelled?: () => boolean,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      if (isCancelled?.()) return;
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await fn(items[index]!, index);
    }
  }

  const workers = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

/** Mehrere MaStR-Einheiten laden (Windpark-/Standort-Cluster). Begrenzt Parallelität und Anzahl. */
export async function fetchMastrFirestoreDetailBatch(
  energyType: string,
  unitIds: string[],
  options?: {
    concurrency?: number;
    maxUnits?: number;
    isCancelled?: () => boolean;
  },
): Promise<{ rows: MastrFirestoreDetailRow[]; totalUnitIds: number; truncated: boolean }> {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of unitIds) {
    const id = normalizeMastrUnitId(raw);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    normalized.push(id);
  }

  const maxUnits = options?.maxUnits ?? DEFAULT_BATCH_MAX_UNITS;
  const truncated = normalized.length > maxUnits;
  const toLoad = normalized.slice(0, maxUnits);

  const rows = await mapWithConcurrency(
    toLoad,
    options?.concurrency ?? DEFAULT_BATCH_CONCURRENCY,
    async (unitId) => {
      if (options?.isCancelled?.()) {
        return { unitId, data: null };
      }
      try {
        const doc = await fetchMastrFirestoreDetail(energyType, unitId);
        return { unitId, data: doc };
      } catch (e: unknown) {
        return {
          unitId,
          data: null,
          loadErr: e instanceof Error ? e.message : String(e),
        };
      }
    },
    options?.isCancelled,
  );

  return { rows, totalUnitIds: normalized.length, truncated };
}

const MASTR_DOC_META_KEYS = new Set([
  "pypsa",
  "linkedPypsaId",
  "syncedAt",
  "searchTokens",
  "nameLower",
  "source",
  "exportZip",
]);

/** MaStR-Sync-Dokument mit fachlichen Feldern (nicht nur PyPSA-Verknüpfung / Metadaten). */
export function hasMastrRegisterFields(doc: Record<string, unknown> | null | undefined): boolean {
  if (!doc || isPypsaFirestoreDoc(doc)) return false;
  return Object.keys(doc).some((k) => {
    if (MASTR_DOC_META_KEYS.has(k)) return false;
    const v = doc[k];
    if (v == null || v === "") return false;
    if (typeof v === "string" && !v.trim()) return false;
    return true;
  });
}

/** Lädt PyPSA-Zusatzinfos aus MaStR-Doc (eingebettet) oder verknüpftem ppm:-Doc. */
export async function fetchLinkedPypsaDetail(
  mastrDoc: Record<string, unknown> | null | undefined,
  energyType: string | undefined,
): Promise<Record<string, unknown> | null> {
  if (!mastrDoc) return null;
  const embedded = mastrDoc.pypsa;
  if (embedded && typeof embedded === "object" && !Array.isArray(embedded)) {
    return embedded as Record<string, unknown>;
  }
  const linked = mastrDoc.linkedPypsaId;
  if (typeof linked !== "string" || !linked.trim()) return null;
  return fetchMastrFirestoreDetail(energyType, linked.trim());
}

export { isPypsaPlantId };
