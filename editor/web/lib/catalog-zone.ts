import type { CatalogEntry } from "@/lib/data-catalog-types";
import { DEFAULT_ZONE, isSyncZone, ZONE_NEIGHBORS, zoneLabel, type SyncZoneCode } from "@/lib/zone-labels";

/** Blob paths available only for Germany/Luxembourg (Fraunhofer, SMARD, Netztransparenz — not ENTSO-E multi-zone). */
const DE_LU_ONLY_BLOB_PREFIXES = [
  "lokal/rl-",
  "lokal/rm-",
  "lokal/ep-",
  "lokal/ex-",
  "generation/per_plant/",
  "generation/public_power/",
  "generation/total_power/",
  "generation/uenb/",
  "generation/ee_",
  "generation/installed/",
  "generation/installed_power/",
  "generation/shares/",
  "generation/forecast/tso/",
  "generation/forecast/da_tso/",
  "load/smard/",
  "load/grid_load",
  "international/cbet/",
  "market/intraday_continuous",
  "market/gcc_",
  "market/market_premium",
  "market/marketing/",
  "market/prices/neighbors/",
  "market/prices/negative_hours",
  "market/prices/spot_price_ct",
  "market/prices/voaa",
  "grid/frequency",
  "grid/nrv_",
  "grid/rz_saldo",
  "grid/prl_germany",
  "grid/nrv_difference",
  "grid/srl_optimization",
  "grid/mrl_optimization",
  "grid/mfrr_satisfied",
  "grid/mol_deviations",
  "grid/capacity_reserve",
  "grid/activated_",
  "grid/redispatch",
  "grid/forecast_online",
] as const;

const DE_LU_ONLY_EXACT = new Set([
  "market/prices/aep_estimator.json",
  "market/prices/id_aep.json",
  "market/prices/rebap.json",
  "market/prices/rebap_over.json",
  "market/prices/rebap_imbalance.json",
  "market/prices/imbalance.json",
  "market/prices/imbalance_volume.json",
  "market/prices/net_position.json",
  "market/prices/day_ahead_renewables.json",
  "market/prices/negative_redispatch.json",
  "international/total_physical_flows.json",
  "international/total_imports.json",
  "international/imports_by_psr.json",
  "international/grenzfluesse.json",
]);

export function isDeLuOnlyBlobPath(blobPath: string): boolean {
  const p = blobPath.replace(/^\/+/, "");
  if (DE_LU_ONLY_EXACT.has(p)) return true;
  return DE_LU_ONLY_BLOB_PREFIXES.some((prefix) => p.startsWith(prefix));
}

/** Strip DE-only provider names from section hub copy (Fraunhofer, SMARD, Netztransparenz). */
export function stripDeLuOnlySourceMentions(text: string): string {
  let t = text
    .replace(/\bFraunhofer ISE(?:\s*\|\s*energy-charts\.info)?/gi, "")
    .replace(/\bNetztransparenz\.de(?:\s*\|\s*[^,.;]+)?/gi, "")
    .replace(/\bBundesnetzagentur\s*\|\s*SMARD\.de/gi, "")
    .replace(/\bSMARD(?:\.de)?/gi, "");
  t = t.replace(/,\s*and\s+/gi, ", ");
  t = t.replace(/,\s*,/g, ",");
  t = t.replace(/\s+and\s+(?=mostly|überwiegend|$)/gi, " ");
  t = t.replace(/Quellen:\s*ENTSO-E,\s*(?:,|and)\s*/gi, "Quellen: ENTSO-E, ");
  t = t.replace(/Sources:\s*ENTSO-E,\s*(?:,|and)\s*/gi, "Sources: ENTSO-E, ");
  return t.replace(/\s{2,}/g, " ").trim();
}

export function isCatalogEntryAvailableForZone(entry: CatalogEntry, zone: string): boolean {
  const counterpart = entry.blobPath.match(/^international\/(?:physical_flows|scheduled_exchanges)\/(?:export_to|import_from)_([A-Z0-9_]+)\.json$/)?.[1];
  if (counterpart && (!isSyncZone(zone) || !isSyncZone(counterpart) || !ZONE_NEIGHBORS[zone].includes(counterpart))) return false;
  if (zone === DEFAULT_ZONE) return true;
  return !isDeLuOnlyBlobPath(entry.blobPath);
}

/** Zone-scoped catalog id, e.g. AT.gen.B16 */
export function catalogIdForZone(baseId: string, zone: string): string {
  if (zone === DEFAULT_ZONE) return baseId;
  if (baseId.startsWith(`${zone}.`)) return baseId;
  return `${zone}.${baseId}`;
}

/** Bidding zone encoded in a composite catalog id (`AT.gen.B16` → `AT`). */
export function zoneFromCatalogId(catalogId: string): SyncZoneCode {
  const dot = catalogId.indexOf(".");
  if (dot > 0) {
    const prefix = catalogId.slice(0, dot);
    if (isSyncZone(prefix)) return prefix;
  }
  return DEFAULT_ZONE;
}

/** Strip zone prefix from composite catalog id. */
export function baseCatalogId(catalogId: string, zone?: string): string {
  if (zone && catalogId.startsWith(`${zone}.`)) {
    return catalogId.slice(zone.length + 1);
  }
  const dot = catalogId.indexOf(".");
  if (dot > 0 && dot <= 8) {
    const prefix = catalogId.slice(0, dot);
    if (/^[A-Z]{2}(_[A-Z0-9]+)*$/.test(prefix)) {
      return catalogId.slice(dot + 1);
    }
  }
  return catalogId;
}

export function scopeCatalogEntry(entry: CatalogEntry, zone: string): CatalogEntry {
  const baseId = baseCatalogId(entry.id, entry.zone);
  return {
    ...entry,
    zone,
    id: catalogIdForZone(baseId, zone),
  };
}

/**
 * Sources whose files were empty in every zone checked on 2026-11-16 (their statistics pages were removed).
 * Kept out of the chart picker so nobody adds a series that can only stay blank.
 */
export const RETIRED_BLOB_PATHS: ReadonlySet<string> = new Set([
  "generation/forecast/tso/solar.json",
  "generation/forecast/tso/wind.json",
  "environment/water_reservoir_hydro_storage.json",
  "generation/shares/wind_onshore_share.json",
  "grid/forecast_online/wind_onshore.json",
  "grid/capacity_reserve.json",
  "market/balancing/activated_balancing_energy_prices.json",
  "market/balancing/imbalance_volumes.json",
  "market/intraday_continuous.json",
]);

export function catalogForZone(entries: readonly CatalogEntry[], zone: string): CatalogEntry[] {
  const scoped = entries
    .filter((e) => !RETIRED_BLOB_PATHS.has(e.blobPath))
    .filter((e) => isCatalogEntryAvailableForZone(e, zone))
    .map((e) => scopeCatalogEntry(e, zone));
  // Border series are published for the selected zone's neighbours. The
  // original catalog contains a few German examples, not a global border list.
  const physicalPath = /^international\/physical_flows\/(export_to|import_from)_[A-Z0-9_]+\.json$/;
  const borderTemplates = new Map<string, CatalogEntry>();
  for (const entry of entries) {
    const direction = entry.blobPath.match(physicalPath)?.[1];
    if (direction && !borderTemplates.has(direction)) borderTemplates.set(direction, entry);
  }
  if (!borderTemplates.size) return scoped;
  const borders: CatalogEntry[] = [];
  for (const neighbor of isSyncZone(zone) ? ZONE_NEIGHBORS[zone] : []) {
    for (const [direction, template] of borderTemplates) {
      const exporting = direction === "export_to";
      borders.push(scopeCatalogEntry({
        ...template,
        id: exporting ? `if.${neighbor}` : `if.import.${neighbor}`,
        blobPath: `international/physical_flows/${direction}_${neighbor}.json`,
        label: `${exporting ? "Export nach" : "Import aus"} ${zoneLabel(neighbor, "de")}`,
        shortLabel: `${exporting ? "Export" : "Import"}_${neighbor}`,
      }, zone));
    }
  }
  return [...scoped.filter((entry) => !physicalPath.test(entry.blobPath)), ...borders];
}

export function getCatalogByIdForZone(
  entries: readonly CatalogEntry[],
  id: string,
  zone: string,
): CatalogEntry | undefined {
  const scoped = catalogForZone(entries, zone);
  return scoped.find((e) => e.id === id || e.id === catalogIdForZone(id, zone));
}

export function catalogEntryById(
  entries: readonly CatalogEntry[],
  catalogId: string,
  zone?: string,
): CatalogEntry | undefined {
  const z = zone ?? zoneFromCatalogId(catalogId);
  return getCatalogByIdForZone(entries, catalogId, z);
}
