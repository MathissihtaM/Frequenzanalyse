import type { EntsoeBlobFetchEntry } from "./fetch-entsoe-blobs";
import { scalarPointsFromDoc } from "./hourly-merge";
import { dashboardAvailability, DASHBOARD_SLOT_MS } from "./dashboard-completeness";
import { OVERVIEW_LOAD_PATH, OVERVIEW_STORAGE_PATH, overviewPhysicalPaths } from "./dashboard-overview";
import type { SyncZoneCode } from "./zone-labels";

export const BALANCE_GENERATION_PATH = "generation/actual/total.json";
export function electricityBalancePaths(zone: SyncZoneCode) {
  return [BALANCE_GENERATION_PATH, OVERVIEW_LOAD_PATH, OVERVIEW_STORAGE_PATH, ...overviewPhysicalPaths(zone)];
}

/** Same physical balance as the dashboard, computed before chart downsampling. */
export function electricityBalanceRows(entries: EntsoeBlobFetchEntry[], zone: SyncZoneCode, now = Date.now()) {
  const paths = electricityBalancePaths(zone);
  const series = new Map(entries.filter(e => e.ok).map(e => [e.path, scalarPointsFromDoc(e.json).sort((a, b) => a.t - b.t)]));
  const available = dashboardAvailability(series, paths, now);
  const sources = new Map(available.sources.map(source => [source.path, source]));
  const first = Math.min(...available.sources.filter(source => source.points.length).map(source => source.points[0].t));
  const last = Math.min(now, Math.max(...available.sources.filter(source => source.points.length).map(source => source.points.at(-1)!.t)));
  const rows: ({ t: number } & Record<string, number | undefined>)[] = [];
  let hasValues = false;
  for (let t = first; t <= last; t += DASHBOARD_SLOT_MS) {
    const row: { t: number } & Record<string, number | undefined> = { t };
    if (available.completeAt(t)) {
      const value = (path: string) => sources.get(path)?.at(t)?.v;
      const total = (inputs: string[]) => {
        const values = inputs.map(value);
        return values.length && values.every(v => v != null) ? values.reduce<number>((sum, v) => sum + v!, 0) : undefined;
      };
      const generation = value(BALANCE_GENERATION_PATH), load = value(OVERVIEW_LOAD_PATH), storage = value(OVERVIEW_STORAGE_PATH);
      const exports = total(paths.filter(path => path.includes("/export_to_")));
      const imports = total(paths.filter(path => path.includes("/import_from_")));
      const netImport = imports != null && exports != null ? imports - exports : undefined;
      const difference = load != null && generation != null && netImport != null && storage != null ? load - (generation + netImport - storage) : undefined;
      for (const [key, v] of Object.entries({ generation, load, storage, netImport, difference })) {
        if (v != null) row[key] = v / 1000;
      }
      hasValues = true;
    }
    rows.push(row);
  }
  return hasValues ? rows : [];
}
