import { zoneFromCatalogId } from "@/lib/catalog-zone";
import type { ExplorerVariableSource } from "@/lib/explorer-types";

export type ExplorerSourceRef = {
  catalogId: string;
  zone: string;
};

export function sourceZone(catalogId: string, zone?: string): string {
  return zone?.trim() || zoneFromCatalogId(catalogId);
}

/** Stable cache/fetch key for one catalog source in a bidding zone. */
export function explorerSourceKey(catalogId: string, zone?: string): string {
  const z = sourceZone(catalogId, zone);
  return `${z}\0${catalogId}`;
}

export function uniqueExplorerSources(
  sources: readonly ExplorerVariableSource[],
): ExplorerSourceRef[] {
  const seen = new Set<string>();
  const out: ExplorerSourceRef[] = [];
  for (const s of sources) {
    const zone = sourceZone(s.catalogId, s.zone);
    const key = explorerSourceKey(s.catalogId, zone);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ catalogId: s.catalogId, zone });
  }
  return out;
}
