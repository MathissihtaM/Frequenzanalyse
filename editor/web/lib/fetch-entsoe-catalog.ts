/**
 * ENTSO-E API: Metadaten-Katalog (alle StaticSeries inkl. `blob_path` + `title`).
 * Proxied lokal über GET /api/entsoe/catalog (siehe route.ts).
 */

export type EntsoeCatalogMetaRow = {
  blob_path: string;
  title: string;
  /** Sync fetch horizon beyond now (hours); 0 = no future data. */
  lookahead_hours?: number;
};

export const ENTSOE_CATALOG_CACHE_TTL_MS = 60 * 60_000;
type CatalogCache = { rows?: EntsoeCatalogMetaRow[]; expiresAt: number; pending?: Promise<EntsoeCatalogMetaRow[] | null> };
let caches = new WeakMap<typeof fetch, Map<string, CatalogCache>>();

function isCatalogRow(x: unknown): x is EntsoeCatalogMetaRow {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (typeof o.blob_path !== "string" || typeof o.title !== "string") return false;
  if (o.lookahead_hours !== undefined && typeof o.lookahead_hours !== "number") return false;
  return true;
}

/** Drop unused descriptions/locations even when talking to an older API deployment. */
export function parseEntsoeChartCatalog(data: unknown): EntsoeCatalogMetaRow[] | null {
  if (!Array.isArray(data)) return null;
  return data.filter(isCatalogRow).map(({ blob_path, title, lookahead_hours }) => ({
    blob_path, title, ...(lookahead_hours === undefined ? {} : { lookahead_hours }),
  }));
}

export async function fetchEntsoeCatalog(): Promise<EntsoeCatalogMetaRow[] | null> { return [];
}

export function clearEntsoeCatalogCacheForTests(): void {
  caches = new WeakMap();
}
