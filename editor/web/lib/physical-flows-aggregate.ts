/**
 * Gemeinsame Logik für physikalische Grenzflüsse (Export/Import) — Nutzung im API-Route und optional clientseitig.
 */

import type { GermanyNeighborFlow, NeighborIso3 } from "@/figures/types";
import type { EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { latestSeriesPoint, seriesPointsFromDoc } from "@/lib/entsoe-series";
import {
  DEFAULT_ZONE,
  SYNC_ZONE_CODES,
  ZONE_NEIGHBORS,
  type SyncZoneCode,
} from "@/lib/zone-registry.generated";

/** Storage path for pre-aggregated Europe border-flow snapshot. */
export const EUROPE_BORDER_FLOWS_SNAPSHOT_PATH =
  "international/europe_border_flows_map.json";

/** Gerichteter Grenzfluss (Fokuszone ↔ Nachbarzone). */
export type BorderFlow = {
  counterpart: SyncZoneCode;
  value: number;
  valueAt?: string;
  isStale?: boolean;
};

export type ZonePhysicalFlowsResult = {
  focusZone: SyncZoneCode;
  exportFlows: BorderFlow[];
  importFlows: BorderFlow[];
  updatedAt?: string;
  valueAt?: string;
  valueAtEnd?: string;
  valueAtOldest?: string;
  valueAtNewest?: string;
  staleBorders?: number;
  missingBorders?: string[];
  referenceMode?: "latest_per_border";
  warnings: string[];
};

export type EuropeBorderPair = {
  a: SyncZoneCode;
  b: SyncZoneCode;
  /** Physikalischer Fluss A → B (MW), Betrag. */
  exportAB: number;
  /** Physikalischer Fluss B → A (MW), Betrag. */
  importAB: number;
  /** Vorzeichenbehafteter Fluss A → B (MW); positiv = A → B. */
  netFlowAB?: number;
  valueAt?: string;
  isStale?: boolean;
};

export type EuropeZoneTotals = {
  exportTotal: number;
  importTotal: number;
};

export type EuropeBorderFlowsSnapshot = {
  updatedAt?: string;
  valueAt?: string;
  borders: EuropeBorderPair[];
  zones: Partial<Record<SyncZoneCode, EuropeZoneTotals>>;
};

export type EuropePhysicalFlowsResult = {
  scope: "europe";
  borders: EuropeBorderPair[];
  zoneTotals: Partial<Record<SyncZoneCode, EuropeZoneTotals>>;
  updatedAt?: string;
  valueAt?: string;
  valueAtEnd?: string;
  valueAtOldest?: string;
  valueAtNewest?: string;
  staleBorders?: number;
  missingBorders?: string[];
  referenceMode?: "latest_per_border";
  warnings: string[];
};

/** Legacy-Alias für DE-LU-Karte (ISO-3-Nachbarländer). */
export type GermanyNeighborPhysicalFlowsResult = {
  exportFlows: GermanyNeighborFlow[];
  importFlows: GermanyNeighborFlow[];
  updatedAt?: string;
  valueAt?: string;
  valueAtEnd?: string;
  valueAtOldest?: string;
  valueAtNewest?: string;
  staleBorders?: number;
  missingBorders?: string[];
  referenceMode?: "latest_per_border";
  warnings: string[];
};

export const ENTSO_NEIGHBOR_ZONE_GROUPS: {
  neighbor: NeighborIso3;
  entsoeZones: string[];
}[] = [
  { neighbor: "AUT", entsoeZones: ["AT"] },
  { neighbor: "BEL", entsoeZones: ["BE"] },
  { neighbor: "CHE", entsoeZones: ["CH"] },
  { neighbor: "CZE", entsoeZones: ["CZ"] },
  { neighbor: "DNK", entsoeZones: ["DK_1", "DK_2"] },
  { neighbor: "FRA", entsoeZones: ["FR"] },
  { neighbor: "NLD", entsoeZones: ["NL"] },
  { neighbor: "POL", entsoeZones: ["PL"] },
];

export function blobPathPhysicalExport(zone: string): string {
  return `international/physical_flows/export_to_${zone}.json`;
}

export function blobPathPhysicalImport(zone: string): string {
  return `international/physical_flows/import_from_${zone}.json`;
}

function magnitudeMw(mw: number): number {
  return Math.abs(mw);
}

/** Zeitraum-Modus Karte: „Aktuell“ = synchronisierter Messzeitpunkt (90 % Zonenabdeckung). */
export type MapTimeMode = "current" | "range";

/**
 * Kennzahl aus den **im Zeitraum** summierten Randserien (pro Nachbar/Zone-Gruppe).
 * `max_export` / `max_import`: extremer Wert **pro Verbindung**; die Gegenrichtung = Mittelwert.
 * `max_export_gesamt` / `max_import_gesamt`: Extremwert **über alle Verbindungen summiert**; Karte zeigt
 * pro Nachbarn die Anteile zum Zeitpunkt des Gesamtwerts, die Gegenrichtung = Mittelwert je Verbindung.
 */
export type MapStatMode =
  | "mean"
  | "median"
  | "max_export"
  | "max_import"
  | "max_export_gesamt"
  | "max_import_gesamt";

function meanOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Pro Zeitstempel: Summe der zugehörigen Zonen-Flüsse. */
export function mergeByTimestampSum(
  perZone: { t: number; mw: number }[][],
): { t: number; mw: number }[] {
  const m = new Map<number, number>();
  for (const s of perZone) {
    for (const p of s) {
      m.set(p.t, (m.get(p.t) ?? 0) + p.mw);
    }
  }
  return Array.from(m.entries())
    .map(([t, mw]) => ({ t, mw }))
    .sort((a, b) => a.t - b.t);
}

/** ISO-3-Nachbarn, für die im ENTSO-E-Storage physischer Fluss je Zone existiert. */
export const NEIGHBORS_WITH_PHYSICAL_FLOWS: NeighborIso3[] =
  ENTSO_NEIGHBOR_ZONE_GROUPS.map((g) => g.neighbor);

export function entsoeNeighborGroupByIso(
  neighbor: NeighborIso3,
): (typeof ENTSO_NEIGHBOR_ZONE_GROUPS)[number] | undefined {
  return ENTSO_NEIGHBOR_ZONE_GROUPS.find((g) => g.neighbor === neighbor);
}

/** Alle Blob-Pfade (Export + Import) für die Zonengruppe des Nachbarn, für `fetchEntsoeBlobs`. */
export function physicalFlowBlobPathsForNeighbor(neighbor: NeighborIso3): string[] {
  const g = entsoeNeighborGroupByIso(neighbor);
  if (!g) return [];
  const paths: string[] = [];
  for (const zone of g.entsoeZones) {
    paths.push(blobPathPhysicalExport(zone), blobPathPhysicalImport(zone));
  }
  return paths;
}

/**
 * Aus per-Pfad abgerufenen Blobs: Export- und Import-Zeitreihe je Nachbarn, Zonen
 * pro Richtung nach Zeitstempel summiert (wie auf der Karte).
 */
export function mergedPhysicalFlowSeriesFromBlobEntries(
  neighbor: NeighborIso3,
  entries: EntsoeBlobFetchEntry[],
): { export: { t: number; mw: number }[]; import: { t: number; mw: number }[]; updatedAt?: string } {
  const g = entsoeNeighborGroupByIso(neighbor);
  if (!g) {
    return { export: [], import: [] };
  }
  const byPath = new Map(
    entries.filter((e) => e.ok).map((e) => [e.path, e] as const),
  );
  const exZones: { t: number; mw: number }[][] = [];
  const imZones: { t: number; mw: number }[][] = [];
  let maxUpdated = "";
  for (const zone of g.entsoeZones) {
    const pe = byPath.get(blobPathPhysicalExport(zone));
    if (pe?.ok && pe.json) {
      exZones.push(seriesPointsFromDoc(pe.json));
    }
    const pi = byPath.get(blobPathPhysicalImport(zone));
    if (pi?.ok && pi.json) {
      imZones.push(seriesPointsFromDoc(pi.json));
    }
    for (const row of [pe, pi]) {
      const u = row?.json && typeof row.json.updatedAt === "string" ? row.json.updatedAt : undefined;
      if (u && (!maxUpdated || new Date(u) >= new Date(maxUpdated))) maxUpdated = u;
    }
  }
  const hasAny = exZones.length > 0 || imZones.length > 0;
  return {
    export: mergeByTimestampSum(exZones.filter((s) => s.length > 0)),
    import: mergeByTimestampSum(imZones.filter((s) => s.length > 0)),
    updatedAt: hasAny ? (maxUpdated || undefined) : undefined,
  };
}

/**
 * Summe aller physischen Export- bzw. Import-Zeitreihen (je Nachbarn, Zonen pro Richtung
 * intern summiert) — Gesamtgrenzabgang / -eingang DE-LU zu allen in `ENTSO_NEIGHBOR_ZONE_GROUPS` erfassten
 * Nachbarn, pro Zeitstempel addiert.
 */
/** Summe aller Grenzflüsse einer Fokuszone (alle Nachbarn). */
export function mergedPhysicalFlowGesamtForZoneFromBlobEntries(
  focusZone: SyncZoneCode,
  entries: EntsoeBlobFetchEntry[],
): { export: { t: number; mw: number }[]; import: { t: number; mw: number }[]; updatedAt?: string } {
  const exList: { t: number; mw: number }[][] = [];
  const imList: { t: number; mw: number }[][] = [];
  let maxUpdated = "";
  for (const nb of ZONE_NEIGHBORS[focusZone] ?? []) {
    const byPath = new Map(entries.filter((e) => e.ok).map((e) => [e.path, e] as const));
    const exZones: { t: number; mw: number }[][] = [];
    const imZones: { t: number; mw: number }[][] = [];
    const pe = byPath.get(blobPathPhysicalExport(nb));
    if (pe?.ok && pe.json) exZones.push(seriesPointsFromDoc(pe.json));
    const pi = byPath.get(blobPathPhysicalImport(nb));
    if (pi?.ok && pi.json) imZones.push(seriesPointsFromDoc(pi.json));
    const mergedExp = mergeByTimestampSum(exZones);
    const mergedImp = mergeByTimestampSum(imZones);
    if (mergedExp.length) exList.push(mergedExp);
    if (mergedImp.length) imList.push(mergedImp);
    for (const row of [pe, pi]) {
      const u = row?.json && typeof row.json.updatedAt === "string" ? row.json.updatedAt : undefined;
      if (u && (!maxUpdated || new Date(u) >= new Date(maxUpdated))) maxUpdated = u;
    }
  }
  const hasAny = exList.length > 0 || imList.length > 0;
  return {
    export: mergeByTimestampSum(exList),
    import: mergeByTimestampSum(imList),
    updatedAt: hasAny ? (maxUpdated || undefined) : undefined,
  };
}

export function physicalFlowBlobPathsForCounterpart(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
): string[] {
  return [blobPathPhysicalExport(counterpart), blobPathPhysicalImport(counterpart)];
}

export function mergedPhysicalFlowSeriesForCounterpart(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
  entries: EntsoeBlobFetchEntry[],
): { export: { t: number; mw: number }[]; import: { t: number; mw: number }[]; updatedAt?: string } {
  const byPath = new Map(entries.filter((e) => e.ok).map((e) => [e.path, e] as const));
  const exPts = byPath.get(blobPathPhysicalExport(counterpart));
  const imPts = byPath.get(blobPathPhysicalImport(counterpart));
  let maxUpdated = "";
  const ex = exPts?.ok && exPts.json ? seriesPointsFromDoc(exPts.json) : [];
  const im = imPts?.ok && imPts.json ? seriesPointsFromDoc(imPts.json) : [];
  for (const row of [exPts, imPts]) {
    const u = row?.json && typeof row.json.updatedAt === "string" ? row.json.updatedAt : undefined;
    if (u && (!maxUpdated || new Date(u) >= new Date(maxUpdated))) maxUpdated = u;
  }
  return {
    export: ex,
    import: im,
    updatedAt: maxUpdated || undefined,
  };
}

export function mergedPhysicalFlowGesamtDeFromBlobEntries(
  entries: EntsoeBlobFetchEntry[],
): { export: { t: number; mw: number }[]; import: { t: number; mw: number }[]; updatedAt?: string } {
  const exList: { t: number; mw: number }[][] = [];
  const imList: { t: number; mw: number }[][] = [];
  let maxUpdated = "";
  for (const n of NEIGHBORS_WITH_PHYSICAL_FLOWS) {
    const r = mergedPhysicalFlowSeriesFromBlobEntries(n, entries);
    if (r.export.length) exList.push(r.export);
    if (r.import.length) imList.push(r.import);
    if (r.updatedAt && (!maxUpdated || new Date(r.updatedAt) >= new Date(maxUpdated))) {
      maxUpdated = r.updatedAt;
    }
  }
  const hasAny = exList.length > 0 || imList.length > 0;
  return {
    export: mergeByTimestampSum(exList),
    import: mergeByTimestampSum(imList),
    updatedAt: hasAny ? (maxUpdated || undefined) : undefined,
  };
}

const PHYSICAL_FLOW_NEIGHBOR_SET = new Set<NeighborIso3>(NEIGHBORS_WITH_PHYSICAL_FLOWS);

export function isPhysicalFlowNeighbor(iso: NeighborIso3): boolean {
  return PHYSICAL_FLOW_NEIGHBOR_SET.has(iso);
}

export function neighborFromUrlSegment(segment: string): NeighborIso3 | null {
  const u = segment.trim().toUpperCase();
  if (u.length !== 3) return null;
  if (PHYSICAL_FLOW_NEIGHBOR_SET.has(u as NeighborIso3)) return u as NeighborIso3;
  return null;
}

export function neighborToUrlSegment(neighbor: NeighborIso3): string {
  return neighbor.toLowerCase();
}

/** Zeitpunkt des größten |mw| in der (Summen-)Serie. */
function tOfMaxAbs(series: { t: number; mw: number }[]): number | null {
  if (series.length === 0) return null;
  let bestT = series[0]!.t;
  let bestA = Math.abs(series[0]!.mw);
  for (const p of series) {
    const a = Math.abs(p.mw);
    if (a > bestA) {
      bestA = a;
      bestT = p.t;
    }
  }
  return bestT;
}

/** Wert in einer Zeitreihe zum (oder zum nächsten) Zeitstempel. */
export function valueAtNearestTime(
  points: { t: number; mw: number }[],
  tTarget: number | null,
): number {
  if (tTarget === null || points.length === 0) return 0;
  let bestP = points[0]!;
  let bestD = Math.abs(points[0]!.t - tTarget);
  for (const p of points) {
    const d = Math.abs(p.t - tTarget);
    if (d < bestD) {
      bestD = d;
      bestP = p;
    }
  }
  return bestP.mw;
}

/** Mindest-Anteil der Grenzverbindungen mit vollständigen Daten für „Aktuell“. */
export const MAP_CURRENT_BORDER_COVERAGE = 0.9;

/** @deprecated Use MAP_CURRENT_BORDER_COVERAGE */
export const MAP_CURRENT_ZONE_COVERAGE = MAP_CURRENT_BORDER_COVERAGE;

export function firstSeriesTimestamp(
  points: { t: number; mw: number }[],
): number | null {
  return points.length > 0 ? points[0]!.t : null;
}

export function latestSeriesTimestamp(points: { t: number; mw: number }[]): number | null {
  return points.length ? points[points.length - 1]!.t : null;
}

/** Latest timestamp supported by at least `coverage` of the available series. */
export function latestCoveredTimestamp(timestamps: number[], coverage = MAP_CURRENT_BORDER_COVERAGE): number | null {
  const sorted = timestamps.filter(Number.isFinite).sort((a, b) => b - a);
  if (!sorted.length) return null;
  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(coverage * sorted.length) - 1));
  return sorted[index]!;
}

/** nearest-rank: Index ceil(coverage × n) − 1 auf aufsteigend sortierten Zeitstempeln. */
export function percentileTimestamp(
  timestamps: number[],
  coverage = MAP_CURRENT_BORDER_COVERAGE,
): number | null {
  if (!timestamps.length) return null;
  const sorted = [...timestamps].sort((a, b) => a - b);
  const idx = Math.ceil(coverage * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))] ?? null;
}

/** Latest common timestamp for the available directions of a border. */
export function completenessEndPerBorderPair(
  byZonePath: Map<string, BlobRow>,
  a: SyncZoneCode,
  b: SyncZoneCode,
): number | null {
  const rowAB = byZonePath.get(zoneBlobRowKey(a, blobPathPhysicalExport(b)));
  const rowBA = byZonePath.get(zoneBlobRowKey(b, blobPathPhysicalExport(a)));
  const tAB = rowAB?.ok ? latestSeriesTimestamp(seriesPointsFromDoc(rowAB.doc)) : null;
  const tBA = rowBA?.ok ? latestSeriesTimestamp(seriesPointsFromDoc(rowBA.doc)) : null;
  if (tAB == null) return tBA;
  if (tBA == null) return tAB;
  return Math.min(tAB, tBA);
}

/** @deprecated Use completenessEndPerBorderPair. */
export const completenessStartPerBorderPair = completenessEndPerBorderPair;

/**
 * Latest common display time covered by 90% of borders with data.
 */
export function findMapCurrentReferenceTimeFromBorders(
  byZonePath: Map<string, BlobRow>,
  coverage = MAP_CURRENT_BORDER_COVERAGE,
): number | null {
  const starts: number[] = [];
  for (const [a, b] of uniqueSyncBorderPairs()) {
    const t = completenessEndPerBorderPair(byZonePath, a, b);
    if (t != null) starts.push(t);
  }
  if (!starts.length) return null;
  return latestCoveredTimestamp(starts, coverage);
}

export function mapCurrentReferenceTimeFromIso(valueAt: string | undefined): number | null {
  if (!valueAt) return null;
  const ms = Date.parse(valueAt);
  return Number.isFinite(ms) ? ms : null;
}

/** True when two ISO map reference times denote the same instant (ms UTC). */
export function mapReferenceTimesMatch(
  a: string | undefined,
  b: string | undefined,
): boolean {
  const am = mapCurrentReferenceTimeFromIso(a);
  const bm = mapCurrentReferenceTimeFromIso(b);
  if (am == null || bm == null) return false;
  return am === bm;
}

export function resolveMapCurrentReferenceTime(
  byZonePath: Map<string, BlobRow>,
  override?: number | null,
): number | null {
  if (override != null) return override;
  return findMapCurrentReferenceTimeFromBorders(byZonePath);
}

/** Zone-scoped blob map → path-keyed map for one focus zone. */
export function zoneBlobMapForFocus(
  byZonePath: Map<string, BlobRow>,
  focusZone: SyncZoneCode,
): Map<string, BlobRow> {
  const out = new Map<string, BlobRow>();
  for (const nb of ZONE_NEIGHBORS[focusZone] ?? []) {
    for (const path of [blobPathPhysicalExport(nb), blobPathPhysicalImport(nb)]) {
      const row = byZonePath.get(zoneBlobRowKey(focusZone, path));
      if (row) out.set(path, row);
    }
  }
  return out;
}

export type BlobRow = { ok: boolean; doc: EntsoeScalarSeriesDoc };

/** Alle Storage-Pfade für Export + Import (ohne Duplikate) — DE-LU Legacy. */
export function allPhysicalFlowBlobPaths(): string[] {
  return physicalFlowBlobPathsForZone(DEFAULT_ZONE);
}

/** Blob-Pfade für eine Fokuszone (Export/Import je Nachbar). */
export function physicalFlowBlobPathsForZone(focusZone: SyncZoneCode): string[] {
  const paths: string[] = [];
  for (const nb of ZONE_NEIGHBORS[focusZone] ?? []) {
    paths.push(blobPathPhysicalExport(nb));
    paths.push(blobPathPhysicalImport(nb));
  }
  return paths;
}

export type EuropeZoneBlobFetch = { zone: SyncZoneCode; path: string };

export function zoneBlobRowKey(zone: SyncZoneCode, path: string): string {
  return `${zone}|${path}`;
}

/** Zone-scoped blob fetches for every undirected sync border (A→B export series). */
export function europeBorderBlobFetches(): EuropeZoneBlobFetch[] {
  const seen = new Set<string>();
  const out: EuropeZoneBlobFetch[] = [];
  for (const [a, b] of uniqueSyncBorderPairs()) {
    for (const entry of [
      { zone: a, path: blobPathPhysicalExport(b) },
      { zone: b, path: blobPathPhysicalExport(a) },
    ] as const) {
      const key = zoneBlobRowKey(entry.zone, entry.path);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
  }
  return out;
}

/** Path list for ENTSO-E lookahead (zone-agnostic paths, deduped). */
export function allEuropePhysicalFlowBlobPaths(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { path } of europeBorderBlobFetches()) {
    if (seen.has(path)) continue;
    seen.add(path);
    out.push(path);
  }
  return out;
}

/** Undirected border pairs between sync zones (each pair once, sorted). */
export function uniqueSyncBorderPairs(): [SyncZoneCode, SyncZoneCode][] {
  const seen = new Set<string>();
  const out: [SyncZoneCode, SyncZoneCode][] = [];
  for (const zone of SYNC_ZONE_CODES) {
    for (const nb of ZONE_NEIGHBORS[zone] ?? []) {
      const key = [zone, nb].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      const pair = [zone, nb].sort() as [SyncZoneCode, SyncZoneCode];
      out.push(pair);
    }
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

export function zoneToUrlSegment(zone: SyncZoneCode): string {
  return zone.toLowerCase().replace(/_/g, "-");
}

export function zoneFromUrlSegment(segment: string): SyncZoneCode | null {
  const normalized = segment.trim().toUpperCase().replace(/-/g, "_");
  if ((SYNC_ZONE_CODES as readonly string[]).includes(normalized)) {
    return normalized as SyncZoneCode;
  }
  return null;
}

export function neighborsForZone(zone: SyncZoneCode): SyncZoneCode[] {
  // The upstream registry may name a border on only one side (e.g. PL → UA).
  // Map links and zone views must accept the same undirected pairs as the map.
  return uniqueSyncBorderPairs().flatMap(([a, b]) => a === zone ? [b] : b === zone ? [a] : []);
}

/** Detail chart for a directed border (focus zone perspective). */
export function borderFlowDetailHref(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
): string {
  const params = new URLSearchParams({
    zone: focusZone,
    counterpart,
  });
  return `/statistics/international/flows/border?${params.toString()}`;
}

export function parseBorderFlowDetailZones(
  zoneParam: string | null,
  counterpartParam: string | null,
): { focusZone: SyncZoneCode; counterpart: SyncZoneCode } | null {
  if (!zoneParam?.trim() || !counterpartParam?.trim()) return null;
  const focusZone =
    zoneFromUrlSegment(zoneParam.trim()) ??
    (SYNC_ZONE_CODES.includes(zoneParam.trim() as SyncZoneCode)
      ? (zoneParam.trim() as SyncZoneCode)
      : null);
  const counterpart =
    zoneFromUrlSegment(counterpartParam.trim()) ??
    (SYNC_ZONE_CODES.includes(counterpartParam.trim() as SyncZoneCode)
      ? (counterpartParam.trim() as SyncZoneCode)
      : null);
  if (!focusZone || !counterpart) return null;
  if (!neighborsForZone(focusZone).includes(counterpart)) return null;
  return { focusZone, counterpart };
}

type FlowsForGroupsResult = {
  flows: GermanyNeighborFlow[];
  /** Größter `t` aller im Aufbau verwendeten „letzten“ Datenpunkte (ms). */
  maxLatestT: number;
};

function flowsForGroups(
  byPath: Map<string, BlobRow>,
  getBlobPath: (zone: string) => string,
  warnings: string[],
  failLabel: string,
  tRef?: number | null,
): FlowsForGroupsResult {
  const flows: GermanyNeighborFlow[] = [];
  let maxLatestT = 0;

  for (const group of ENTSO_NEIGHBOR_ZONE_GROUPS) {
    let sumMw = 0;
    let any = false;

    for (const zone of group.entsoeZones) {
      const path = getBlobPath(zone);
      const row = byPath.get(path);
      if (!row) continue;
      if (!row.ok) {
        warnings.push(`${path}: nicht geladen`);
        continue;
      }
      const pts = seriesPointsFromDoc(row.doc);
      if (!pts.length) {
        warnings.push(`${path}: keine Datenpunkte`);
        continue;
      }
      const mw =
        tRef != null ? valueAtNearestTime(pts, tRef) : (latestSeriesPoint(row.doc)?.mw ?? 0);
      sumMw += mw;
      any = true;
      const tUsed =
        tRef != null
          ? pts.reduce(
              (best, p) =>
                Math.abs(p.t - tRef) < Math.abs(best - tRef) ? p.t : best,
              pts[0]!.t,
            )
          : pts[pts.length - 1]!.t;
      if (tUsed > maxLatestT) maxLatestT = tUsed;
    }

    if (any) {
      flows.push({
        neighbor: group.neighbor,
        value: magnitudeMw(sumMw),
      });
    } else {
      warnings.push(`${failLabel} (${group.neighbor}): keine gültige Zeitreihe`);
    }
  }

  return { flows, maxLatestT };
}

function pickRangeStatValues(
  mergedExp: { t: number; mw: number }[],
  mergedImp: { t: number; mw: number }[],
  stat: MapStatMode,
): { exportV: number; importV: number } {
  const ex = mergedExp.map((p) => p.mw);
  const im = mergedImp.map((p) => p.mw);
  const safeMean = (a: number[]) => (a.length ? meanOf(a) : 0);
  const safeMaxAbs = (a: number[]) => (a.length ? Math.max(...a.map((x) => Math.abs(x))) : 0);
  switch (stat) {
    case "mean":
      return { exportV: safeMean(ex), importV: safeMean(im) };
    case "median":
      return { exportV: medianOf(ex), importV: medianOf(im) };
    case "max_export":
      return { exportV: safeMaxAbs(ex), importV: safeMean(im) };
    case "max_import":
      return { exportV: safeMean(ex), importV: safeMaxAbs(im) };
    default:
      return { exportV: safeMean(ex), importV: safeMean(im) };
  }
}

type MergedGroupRow = {
  neighbor: NeighborIso3;
  mergedExp: { t: number; mw: number }[];
  mergedImp: { t: number; mw: number }[];
};

function mergedExportImportForGroup(
  group: (typeof ENTSO_NEIGHBOR_ZONE_GROUPS)[number],
  byPath: Map<string, BlobRow>,
  warnings: string[],
): MergedGroupRow | null {
  const exZones: { t: number; mw: number }[][] = [];
  const imZones: { t: number; mw: number }[][] = [];
  for (const zone of group.entsoeZones) {
    const pe = blobPathPhysicalExport(zone);
    const rowE = byPath.get(pe);
    if (rowE?.ok) {
      exZones.push(seriesPointsFromDoc(rowE.doc));
    } else if (rowE && !rowE.ok) {
      warnings.push(`${pe}: nicht geladen`);
    }
  }
  for (const zone of group.entsoeZones) {
    const pi = blobPathPhysicalImport(zone);
    const rowI = byPath.get(pi);
    if (rowI?.ok) {
      imZones.push(seriesPointsFromDoc(rowI.doc));
    } else if (rowI && !rowI.ok) {
      warnings.push(`${pi}: nicht geladen`);
    }
  }
  if (exZones.length === 0 && imZones.length === 0) {
    warnings.push(`Karte (${group.neighbor}): keine Zeitreihe für Export/Import`);
    return null;
  }
  const mergedExp = mergeByTimestampSum(exZones.filter((s) => s.length > 0));
  const mergedImp = mergeByTimestampSum(imZones.filter((s) => s.length > 0));
  if (mergedExp.length === 0 && mergedImp.length === 0) {
    warnings.push(`Karte (${group.neighbor}): keine Zeitpunkte im Zeitraum`);
    return null;
  }
  return { neighbor: group.neighbor, mergedExp, mergedImp };
}

/** Pro Nachbar: pro Zone Export/Import, summiert; Max **Gesamt-DE** an einem gemeinsamen Zeitstempel. */
function rangeExportImportGesamtDe(
  groups: MergedGroupRow[],
  stat: "max_export_gesamt" | "max_import_gesamt",
  warnings: string[],
): {
  exportFlows: GermanyNeighborFlow[];
  importFlows: GermanyNeighborFlow[];
  extremumT: number | null;
} {
  if (stat === "max_export_gesamt") {
    const forTotal = groups.map((g) => g.mergedExp).filter((s) => s.length > 0);
    if (forTotal.length === 0) {
      warnings.push("Karte (Gesamt-DE Export): keine Export-Zeitreihe");
      return { exportFlows: [], importFlows: [], extremumT: null };
    }
    const total = mergeByTimestampSum(forTotal);
    const tStar = tOfMaxAbs(total);
    return {
      extremumT: tStar,
      exportFlows: groups.map((g) => ({
        neighbor: g.neighbor,
        value: magnitudeMw(valueAtNearestTime(g.mergedExp, tStar)),
      })),
      importFlows: groups.map((g) => ({
        neighbor: g.neighbor,
        value: magnitudeMw(
          g.mergedImp.length ? meanOf(g.mergedImp.map((p) => p.mw)) : 0,
        ),
      })),
    };
  }
  const forTotal = groups.map((g) => g.mergedImp).filter((s) => s.length > 0);
  if (forTotal.length === 0) {
    warnings.push("Karte (Gesamt-DE Import): keine Import-Zeitreihe");
    return { exportFlows: [], importFlows: [], extremumT: null };
  }
  const total = mergeByTimestampSum(forTotal);
  const tStar = tOfMaxAbs(total);
  return {
    extremumT: tStar,
    importFlows: groups.map((g) => ({
      neighbor: g.neighbor,
      value: magnitudeMw(valueAtNearestTime(g.mergedImp, tStar)),
    })),
    exportFlows: groups.map((g) => ({
      neighbor: g.neighbor,
      value: magnitudeMw(g.mergedExp.length ? meanOf(g.mergedExp.map((p) => p.mw)) : 0),
    })),
  };
}

/** Pro Nachbar-Gruppe: pro Zone Export/Import-Zeitreihen, nach Zeitstempel summieren, Kennzahl. */
function isoForMs(ms: number): string {
  return new Date(ms).toISOString();
}

function rangeExportImportForAllGroups(
  byPath: Map<string, BlobRow>,
  warnings: string[],
  stat: MapStatMode,
): {
  exportFlows: GermanyNeighborFlow[];
  importFlows: GermanyNeighborFlow[];
  valueAt?: string;
  valueAtEnd?: string;
} {
  const rows: MergedGroupRow[] = [];
  for (const group of ENTSO_NEIGHBOR_ZONE_GROUPS) {
    const row = mergedExportImportForGroup(group, byPath, warnings);
    if (row) rows.push(row);
  }
  if (stat === "max_export_gesamt" || stat === "max_import_gesamt") {
    const { exportFlows, importFlows, extremumT } = rangeExportImportGesamtDe(
      rows,
      stat,
      warnings,
    );
    if (extremumT == null) {
      return { exportFlows, importFlows };
    }
    return {
      exportFlows,
      importFlows,
      valueAt: isoForMs(extremumT),
    };
  }
  const exportFlows: GermanyNeighborFlow[] = [];
  const importFlows: GermanyNeighborFlow[] = [];

  for (const g of rows) {
    const { exportV, importV } = pickRangeStatValues(g.mergedExp, g.mergedImp, stat);
    exportFlows.push({ neighbor: g.neighbor, value: magnitudeMw(exportV) });
    importFlows.push({ neighbor: g.neighbor, value: magnitudeMw(importV) });
  }

  if (stat === "max_export" || stat === "max_import") {
    const times: number[] = [];
    for (const g of rows) {
      const series = stat === "max_export" ? g.mergedExp : g.mergedImp;
      const t = tOfMaxAbs(series);
      if (t != null) times.push(t);
    }
    if (times.length) {
      const tMin = Math.min(...times);
      const tMax = Math.max(...times);
      const vAt = isoForMs(tMin);
      if (tMax === tMin) {
        return { exportFlows, importFlows, valueAt: vAt };
      }
      return { exportFlows, importFlows, valueAt: vAt, valueAtEnd: isoForMs(tMax) };
    }
  }

  return { exportFlows, importFlows };
}

const STAT_LIST: MapStatMode[] = [
  "mean",
  "median",
  "max_export",
  "max_import",
  "max_export_gesamt",
  "max_import_gesamt",
];
function parseStat(s: string | null): MapStatMode {
  if (!s) return "mean";
  const t = s.toLowerCase() as MapStatMode;
  return STAT_LIST.includes(t) ? t : "mean";
}

const TIME_LIST: MapTimeMode[] = ["current", "range"];
function parseTimeMode(s: string | null): MapTimeMode {
  if (!s) return "current";
  const t = s.toLowerCase() as MapTimeMode;
  return TIME_LIST.includes(t) ? t : "current";
}

export type AggregateMapOptions = {
  timeMode: MapTimeMode;
  stat: MapStatMode;
  /** Synchronisierter Referenzzeitpunkt (ms UTC) für `timeMode: "current"`. */
  tRef?: number | null;
};

/** Aus geladenen Blobs Export-/Import-Flows und Metadaten ableiten. */
export function aggregatePhysicalFlowsFromBlobMap(
  byPath: Map<string, BlobRow>,
  options?: AggregateMapOptions,
): GermanyNeighborPhysicalFlowsResult {
  const timeMode: MapTimeMode = options?.timeMode ?? "current";
  const stat: MapStatMode = options?.stat ?? "mean";
  const warnings: string[] = [];

  let latestMs = 0;
  for (const { ok, doc } of byPath.values()) {
    if (!ok) continue;
    const ut = typeof doc.updatedAt === "string" ? Date.parse(doc.updatedAt) : NaN;
    if (Number.isFinite(ut) && ut > latestMs) latestMs = ut;
  }
  const updatedAt = latestMs > 0 ? new Date(latestMs).toISOString() : undefined;

  if (timeMode === "current") {
    const tRef = options?.tRef ?? null;
    const { flows: exF } = flowsForGroups(
      byPath,
      blobPathPhysicalExport,
      warnings,
      "Export DE-LU →",
      tRef,
    );
    const { flows: imF } = flowsForGroups(
      byPath,
      blobPathPhysicalImport,
      warnings,
      "Import → DE-LU",
      tRef,
    );
    const valueAt = tRef != null && tRef > 0 ? isoForMs(tRef) : undefined;
    return { exportFlows: exF, importFlows: imF, updatedAt, valueAt, warnings };
  }

  const { exportFlows, importFlows, valueAt, valueAtEnd } = rangeExportImportForAllGroups(
    byPath,
    warnings,
    stat,
  );
  return { exportFlows, importFlows, updatedAt, valueAt, valueAtEnd, warnings };
}

export { parseStat, parseTimeMode, STAT_LIST as MAP_STAT_CHOICES, TIME_LIST as MAP_TIME_MODES };

// --- Generalized zone aggregation ---

type ZoneFlowsResult = {
  flows: BorderFlow[];
  maxLatestT: number;
};

function flowsForZoneNeighbors(
  focusZone: SyncZoneCode,
  byPath: Map<string, BlobRow>,
  getBlobPath: (neighbor: SyncZoneCode) => string,
  warnings: string[],
  failLabel: string,
  tRef?: number | null,
): ZoneFlowsResult {
  const flows: BorderFlow[] = [];
  let maxLatestT = 0;

  for (const nb of ZONE_NEIGHBORS[focusZone] ?? []) {
    const path = getBlobPath(nb);
    const row = byPath.get(path);
    if (!row) continue;
    if (!row.ok) {
      warnings.push(`${path}: nicht geladen`);
      continue;
    }
    const pts = seriesPointsFromDoc(row.doc);
    if (!pts.length) {
      warnings.push(`${path}: keine Datenpunkte`);
      continue;
    }
    const mw =
      tRef != null ? valueAtNearestTime(pts, tRef) : (latestSeriesPoint(row.doc)?.mw ?? 0);
    flows.push({ counterpart: nb, value: magnitudeMw(mw) });
    const tUsed =
      tRef != null
        ? pts.reduce(
            (best, p) => (Math.abs(p.t - tRef) < Math.abs(best - tRef) ? p.t : best),
            pts[0]!.t,
          )
        : pts[pts.length - 1]!.t;
    if (tUsed > maxLatestT) maxLatestT = tUsed;
  }

  if (flows.length === 0) {
    warnings.push(`${failLabel} (${focusZone}): keine gültige Zeitreihe`);
  }

  return { flows, maxLatestT };
}

type MergedZoneNeighborRow = {
  counterpart: SyncZoneCode;
  mergedExp: { t: number; mw: number }[];
  mergedImp: { t: number; mw: number }[];
};

function mergedExportImportForZoneNeighbor(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
  byPath: Map<string, BlobRow>,
  warnings: string[],
): MergedZoneNeighborRow | null {
  const pe = blobPathPhysicalExport(counterpart);
  const pi = blobPathPhysicalImport(counterpart);
  const rowE = byPath.get(pe);
  const rowI = byPath.get(pi);
  const exPts = rowE?.ok ? seriesPointsFromDoc(rowE.doc) : [];
  const imPts = rowI?.ok ? seriesPointsFromDoc(rowI.doc) : [];
  if (rowE && !rowE.ok) warnings.push(`${pe}: nicht geladen`);
  if (rowI && !rowI.ok) warnings.push(`${pi}: nicht geladen`);
  if (exPts.length === 0 && imPts.length === 0) {
    warnings.push(`Karte (${focusZone}↔${counterpart}): keine Zeitreihe`);
    return null;
  }
  return { counterpart, mergedExp: exPts, mergedImp: imPts };
}

function rangeExportImportGesamtForZone(
  rows: MergedZoneNeighborRow[],
  stat: "max_export_gesamt" | "max_import_gesamt",
  focusZone: SyncZoneCode,
  warnings: string[],
): {
  exportFlows: BorderFlow[];
  importFlows: BorderFlow[];
  extremumT: number | null;
} {
  const label = formatZoneCodeLabel(focusZone);
  if (stat === "max_export_gesamt") {
    const forTotal = rows.map((g) => g.mergedExp).filter((s) => s.length > 0);
    if (forTotal.length === 0) {
      warnings.push(`Karte (Gesamt-Export ${label}): keine Export-Zeitreihe`);
      return { exportFlows: [], importFlows: [], extremumT: null };
    }
    const total = mergeByTimestampSum(forTotal);
    const tStar = tOfMaxAbs(total);
    return {
      extremumT: tStar,
      exportFlows: rows.map((g) => ({
        counterpart: g.counterpart,
        value: magnitudeMw(valueAtNearestTime(g.mergedExp, tStar)),
      })),
      importFlows: rows.map((g) => ({
        counterpart: g.counterpart,
        value: magnitudeMw(
          g.mergedImp.length ? meanOf(g.mergedImp.map((p) => p.mw)) : 0,
        ),
      })),
    };
  }
  const forTotal = rows.map((g) => g.mergedImp).filter((s) => s.length > 0);
  if (forTotal.length === 0) {
    warnings.push(`Karte (Gesamt-Import ${label}): keine Import-Zeitreihe`);
    return { exportFlows: [], importFlows: [], extremumT: null };
  }
  const total = mergeByTimestampSum(forTotal);
  const tStar = tOfMaxAbs(total);
  return {
    extremumT: tStar,
    importFlows: rows.map((g) => ({
      counterpart: g.counterpart,
      value: magnitudeMw(valueAtNearestTime(g.mergedImp, tStar)),
    })),
    exportFlows: rows.map((g) => ({
      counterpart: g.counterpart,
      value: magnitudeMw(g.mergedExp.length ? meanOf(g.mergedExp.map((p) => p.mw)) : 0),
    })),
  };
}

function formatZoneCodeLabel(zone: SyncZoneCode): string {
  return zone.replace(/_/g, "-");
}

function rangeExportImportForZone(
  focusZone: SyncZoneCode,
  byPath: Map<string, BlobRow>,
  warnings: string[],
  stat: MapStatMode,
): {
  exportFlows: BorderFlow[];
  importFlows: BorderFlow[];
  valueAt?: string;
  valueAtEnd?: string;
} {
  const rows: MergedZoneNeighborRow[] = [];
  for (const nb of ZONE_NEIGHBORS[focusZone] ?? []) {
    const row = mergedExportImportForZoneNeighbor(focusZone, nb, byPath, warnings);
    if (row) rows.push(row);
  }
  if (stat === "max_export_gesamt" || stat === "max_import_gesamt") {
    const { exportFlows, importFlows, extremumT } = rangeExportImportGesamtForZone(
      rows,
      stat,
      focusZone,
      warnings,
    );
    if (extremumT == null) return { exportFlows, importFlows };
    return { exportFlows, importFlows, valueAt: isoForMs(extremumT) };
  }
  const exportFlows: BorderFlow[] = [];
  const importFlows: BorderFlow[] = [];
  for (const g of rows) {
    const { exportV, importV } = pickRangeStatValues(g.mergedExp, g.mergedImp, stat);
    exportFlows.push({ counterpart: g.counterpart, value: magnitudeMw(exportV) });
    importFlows.push({ counterpart: g.counterpart, value: magnitudeMw(importV) });
  }
  if (stat === "max_export" || stat === "max_import") {
    const times: number[] = [];
    for (const g of rows) {
      const series = stat === "max_export" ? g.mergedExp : g.mergedImp;
      const t = tOfMaxAbs(series);
      if (t != null) times.push(t);
    }
    if (times.length) {
      const tMin = Math.min(...times);
      const tMax = Math.max(...times);
      const vAt = isoForMs(tMin);
      if (tMax === tMin) return { exportFlows, importFlows, valueAt: vAt };
      return { exportFlows, importFlows, valueAt: vAt, valueAtEnd: isoForMs(tMax) };
    }
  }
  return { exportFlows, importFlows };
}

export type AggregateZoneMapOptions = AggregateMapOptions & {
  focusZone?: SyncZoneCode;
};

/** Aggregiert physische Grenzflüsse für eine beliebige Fokuszone. */
export function aggregatePhysicalFlowsForZone(
  byPath: Map<string, BlobRow>,
  focusZone: SyncZoneCode,
  options?: AggregateMapOptions,
): ZonePhysicalFlowsResult {
  const timeMode: MapTimeMode = options?.timeMode ?? "current";
  const stat: MapStatMode = options?.stat ?? "mean";
  const warnings: string[] = [];

  let latestMs = 0;
  for (const { ok, doc } of byPath.values()) {
    if (!ok) continue;
    const ut = typeof doc.updatedAt === "string" ? Date.parse(doc.updatedAt) : NaN;
    if (Number.isFinite(ut) && ut > latestMs) latestMs = ut;
  }
  const updatedAt = latestMs > 0 ? new Date(latestMs).toISOString() : undefined;
  const zoneLabel = formatZoneCodeLabel(focusZone);

  if (timeMode === "current") {
    const tRef = options?.tRef ?? null;
    const { flows: exF } = flowsForZoneNeighbors(
      focusZone,
      byPath,
      blobPathPhysicalExport,
      warnings,
      `Export ${zoneLabel} →`,
      tRef,
    );
    const { flows: imF } = flowsForZoneNeighbors(
      focusZone,
      byPath,
      blobPathPhysicalImport,
      warnings,
      `Import → ${zoneLabel}`,
      tRef,
    );
    const valueAt = tRef != null && tRef > 0 ? isoForMs(tRef) : undefined;
    return { focusZone, exportFlows: exF, importFlows: imF, updatedAt, valueAt, warnings };
  }

  const { exportFlows, importFlows, valueAt, valueAtEnd } = rangeExportImportForZone(
    focusZone,
    byPath,
    warnings,
    stat,
  );
  return { focusZone, exportFlows, importFlows, updatedAt, valueAt, valueAtEnd, warnings };
}

/** Europa-Übersicht aus vorberechnetem Snapshot. */
export function ensureEuropeBorderNetFlowAB(border: EuropeBorderPair): EuropeBorderPair {
  if (typeof border.netFlowAB === "number" && Number.isFinite(border.netFlowAB)) {
    return border;
  }
  const dir = dominantBorderDirection(border.exportAB, border.importAB);
  const magnitude = dir === "export" ? border.exportAB : border.importAB;
  return { ...border, netFlowAB: dir === "export" ? magnitude : -magnitude };
}

export function normalizeEuropeBorderFlowsSnapshot(
  snapshot: EuropeBorderFlowsSnapshot,
): EuropeBorderFlowsSnapshot {
  return {
    ...snapshot,
    borders: (snapshot.borders ?? []).map(ensureEuropeBorderNetFlowAB),
  };
}

/** Europa-Übersicht aus vorberechnetem Snapshot. */
export function aggregateEuropePhysicalFlowsFromSnapshot(
  snapshot: EuropeBorderFlowsSnapshot,
): EuropePhysicalFlowsResult {
  const normalized = normalizeEuropeBorderFlowsSnapshot(snapshot);
  return {
    scope: "europe",
    borders: normalized.borders,
    zoneTotals: normalized.zones ?? {},
    updatedAt: normalized.updatedAt,
    valueAt: normalized.valueAt,
    warnings: [],
  };
}

/** Zone detail (current) from cached Europe overview — avoids per-zone API round-trip. */
export function zonePhysicalFlowsFromEurope(
  europe: Pick<EuropePhysicalFlowsResult, "borders" | "updatedAt" | "valueAt">,
  focusZone: SyncZoneCode,
): ZonePhysicalFlowsResult {
  const exportFlows: BorderFlow[] = [];
  const importFlows: BorderFlow[] = [];

  for (const nb of neighborsForZone(focusZone)) {
    const border = europe.borders.find(
      (b) =>
        (b.a === focusZone && b.b === nb) || (b.a === nb && b.b === focusZone),
    );
    if (!border) continue;
    const flow = europeBorderFlowEndpoints(border);
    const row = { counterpart: nb, value: flow.value, valueAt: border.valueAt, isStale: border.isStale };
    if (flow.from === focusZone) exportFlows.push(row);
    else importFlows.push(row);
  }

  return {
    focusZone,
    exportFlows,
    importFlows,
    updatedAt: europe.updatedAt,
    valueAt: [...exportFlows, ...importFlows].map((row) => row.valueAt).filter((v): v is string => !!v).sort().at(-1) ?? europe.valueAt,
    staleBorders: [...exportFlows, ...importFlows].filter((row) => row.isStale).length,
    warnings: [],
  };
}

/** Dominante Richtung für eine Grenze (größerer |MW|-Wert). Legacy-Fallback ohne netFlowAB. */
export function dominantBorderDirection(
  exportAB: number,
  importAB: number,
): "export" | "import" {
  const ex = Math.abs(exportAB);
  const im = Math.abs(importAB);
  if (ex > im) return "export";
  if (im > ex) return "import";
  return "export";
}

/** Signed net flow A→B from directional export series (ENTSO-E: export_to = out of zone). */
export function netFlowABSigned(
  exportAbMw: number | null | undefined,
  exportBaMw: number | null | undefined,
): number | null {
  const ab = exportAbMw ?? null;
  const ba = exportBaMw ?? null;
  if (ab !== null && ba !== null) {
    if (Math.abs(ab) >= Math.abs(ba)) return ab;
    return -ba;
  }
  if (ab !== null) return ab;
  if (ba !== null) return -ba;
  return null;
}

/** From/to zones and |MW| for map arrows (uses netFlowAB when present). */
export function europeBorderFlowEndpoints(border: EuropeBorderPair): {
  from: SyncZoneCode;
  to: SyncZoneCode;
  value: number;
} {
  const net = border.netFlowAB;
  if (typeof net === "number" && Number.isFinite(net) && net !== 0) {
    const value = Math.abs(net);
    return net > 0
      ? { from: border.a, to: border.b, value }
      : { from: border.b, to: border.a, value };
  }
  const dir = dominantBorderDirection(border.exportAB, border.importAB);
  const value = dir === "export" ? border.exportAB : border.importAB;
  return dir === "export"
    ? { from: border.a, to: border.b, value }
    : { from: border.b, to: border.a, value };
}

function displayedEuropeBorderMw(value: number): boolean {
  return Number.isFinite(value) && Math.round(Math.abs(value)) > 0;
}

/**
 * Per-zone export/import sums that match the Europe map: one arrow per border,
 * export from `from`, import to `to` (same rules as `europeBorderFlowEndpoints`).
 */
export function zoneTotalsFromDisplayedEuropeBorders(
  borders: EuropeBorderPair[],
): Partial<Record<SyncZoneCode, EuropeZoneTotals>> {
  const totals: Partial<Record<SyncZoneCode, EuropeZoneTotals>> = {};

  const bump = (zone: SyncZoneCode, kind: "export" | "import", value: number) => {
    if (!displayedEuropeBorderMw(value)) return;
    const row = totals[zone] ?? { exportTotal: 0, importTotal: 0 };
    if (kind === "export") row.exportTotal += value;
    else row.importTotal += value;
    totals[zone] = row;
  };

  for (const border of borders) {
    const { from, to, value } = europeBorderFlowEndpoints(border);
    bump(from, "export", value);
    bump(to, "import", value);
  }

  return totals;
}

type MergedEuropeBorderRow = {
  a: SyncZoneCode;
  b: SyncZoneCode;
  mergedExpAB: { t: number; mw: number }[];
  mergedImpAB: { t: number; mw: number }[];
};

function mergedExportImportForEuropeBorder(
  a: SyncZoneCode,
  b: SyncZoneCode,
  byZonePath: Map<string, BlobRow>,
  warnings: string[],
): MergedEuropeBorderRow | null {
  const pathAB = blobPathPhysicalExport(b);
  const pathBA = blobPathPhysicalExport(a);
  const rowAB = byZonePath.get(zoneBlobRowKey(a, pathAB));
  const rowBA = byZonePath.get(zoneBlobRowKey(b, pathBA));
  const mergedExpAB = rowAB?.ok ? seriesPointsFromDoc(rowAB.doc) : [];
  const mergedImpAB = rowBA?.ok ? seriesPointsFromDoc(rowBA.doc) : [];
  if (rowAB && !rowAB.ok) warnings.push(`${pathAB} (${a}): nicht geladen`);
  if (rowBA && !rowBA.ok) warnings.push(`${pathBA} (${b}): nicht geladen`);
  if (mergedExpAB.length === 0 && mergedImpAB.length === 0) {
    warnings.push(`Karte (${a}↔${b}): keine Zeitreihe`);
    return null;
  }
  return { a, b, mergedExpAB, mergedImpAB };
}

function buildEuropeBorderFromMagnitudes(
  a: SyncZoneCode,
  b: SyncZoneCode,
  exportAB: number,
  importAB: number,
  signedAb?: number | null,
  signedBa?: number | null,
): EuropeBorderPair {
  const netFlowAB =
    signedAb !== undefined && signedBa !== undefined
      ? netFlowABSigned(signedAb, signedBa)
      : null;
  const border: EuropeBorderPair = {
    a,
    b,
    exportAB: magnitudeMw(exportAB),
    importAB: magnitudeMw(importAB),
    ...(netFlowAB != null ? { netFlowAB } : {}),
  };
  return ensureEuropeBorderNetFlowAB(border);
}

function signedMwAtTime(row: BlobRow | undefined, tRef: number | null): number | null {
  if (!row?.ok) return null;
  const pts = seriesPointsFromDoc(row.doc);
  if (!pts.length) return null;
  if (tRef == null) return latestSeriesPoint(row.doc)?.mw ?? null;
  const nearest = pts.reduce((best, point) => Math.abs(point.t - tRef) < Math.abs(best.t - tRef) ? point : best);
  return Math.abs(nearest.t - tRef) <= 3_600_000 ? nearest.mw : null;
}

function europeBordersAtReferenceTime(
  byZonePath: Map<string, BlobRow>,
  tRef: number | null,
): { borders: EuropeBorderPair[]; valueAt?: string } {
  const borders: EuropeBorderPair[] = [];
  for (const [a, b] of uniqueSyncBorderPairs()) {
    const rowAB = byZonePath.get(zoneBlobRowKey(a, blobPathPhysicalExport(b)));
    const rowBA = byZonePath.get(zoneBlobRowKey(b, blobPathPhysicalExport(a)));
    const signedAb = signedMwAtTime(rowAB, tRef);
    const signedBa = signedMwAtTime(rowBA, tRef);
    if (signedAb === null && signedBa === null) continue;
    const exportAB = signedAb !== null ? magnitudeMw(signedAb) : 0;
    const importAB = signedBa !== null ? magnitudeMw(signedBa) : 0;
    borders.push(
      buildEuropeBorderFromMagnitudes(a, b, exportAB, importAB, signedAb, signedBa),
    );
  }
  return {
    borders,
    valueAt: tRef != null && tRef > 0 ? isoForMs(tRef) : undefined,
  };
}

function rangeEuropeBordersFromBlobMap(
  byZonePath: Map<string, BlobRow>,
  stat: MapStatMode,
  warnings: string[],
): { borders: EuropeBorderPair[]; valueAt?: string; valueAtEnd?: string } {
  const rows: MergedEuropeBorderRow[] = [];
  for (const [a, b] of uniqueSyncBorderPairs()) {
    const row = mergedExportImportForEuropeBorder(a, b, byZonePath, warnings);
    if (row) rows.push(row);
  }

  if (stat === "max_export_gesamt" || stat === "max_import_gesamt") {
    const useExp = stat === "max_export_gesamt";
    const forTotal = rows
      .map((r) => (useExp ? r.mergedExpAB : r.mergedImpAB))
      .filter((s) => s.length > 0);
    if (!forTotal.length) {
      warnings.push(
        useExp ? "Karte (Gesamt-Export Europa): keine Export-Zeitreihe" : "Karte (Gesamt-Import Europa): keine Import-Zeitreihe",
      );
      return { borders: [] };
    }
    const total = mergeByTimestampSum(forTotal);
    const tStar = tOfMaxAbs(total);
    const borders = rows.map((r) => {
      const exportAB = useExp
        ? magnitudeMw(valueAtNearestTime(r.mergedExpAB, tStar))
        : magnitudeMw(
            r.mergedExpAB.length ? meanOf(r.mergedExpAB.map((p) => p.mw)) : 0,
          );
      const importAB = useExp
        ? magnitudeMw(r.mergedImpAB.length ? meanOf(r.mergedImpAB.map((p) => p.mw)) : 0)
        : magnitudeMw(valueAtNearestTime(r.mergedImpAB, tStar));
      return buildEuropeBorderFromMagnitudes(r.a, r.b, exportAB, importAB);
    });
    return { borders, valueAt: tStar != null ? isoForMs(tStar) : undefined };
  }

  const borders: EuropeBorderPair[] = [];
  for (const r of rows) {
    const { exportV, importV } = pickRangeStatValues(r.mergedExpAB, r.mergedImpAB, stat);
    borders.push(buildEuropeBorderFromMagnitudes(r.a, r.b, exportV, importV));
  }

  if (stat === "max_export" || stat === "max_import") {
    const times: number[] = [];
    for (const r of rows) {
      const series = stat === "max_export" ? r.mergedExpAB : r.mergedImpAB;
      const t = tOfMaxAbs(series);
      if (t != null) times.push(t);
    }
    if (times.length) {
      const tMin = Math.min(...times);
      const tMax = Math.max(...times);
      const vAt = isoForMs(tMin);
      if (tMax === tMin) return { borders, valueAt: vAt };
      return { borders, valueAt: vAt, valueAtEnd: isoForMs(tMax) };
    }
  }

  return { borders };
}

/** Europa-Übersicht aus zone-scoped physical_flows blobs (Zeitraum / Kennzahl). */
export function aggregateEuropePhysicalFlowsFromBlobMap(
  byZonePath: Map<string, BlobRow>,
  options?: AggregateMapOptions,
): EuropePhysicalFlowsResult {
  const timeMode: MapTimeMode = options?.timeMode ?? "range";
  const stat: MapStatMode = options?.stat ?? "mean";
  const warnings: string[] = [];

  let latestMs = 0;
  for (const { ok, doc } of byZonePath.values()) {
    if (!ok) continue;
    const ut = typeof doc.updatedAt === "string" ? Date.parse(doc.updatedAt) : NaN;
    if (Number.isFinite(ut) && ut > latestMs) latestMs = ut;
  }
  const updatedAt = latestMs > 0 ? new Date(latestMs).toISOString() : undefined;

  if (timeMode === "current") {
    const tRef = resolveMapCurrentReferenceTime(byZonePath, options?.tRef);
    const { borders, valueAt } = europeBordersAtReferenceTime(byZonePath, tRef);
    return {
      scope: "europe",
      borders,
      zoneTotals: zoneTotalsFromDisplayedEuropeBorders(borders),
      updatedAt,
      valueAt,
      warnings,
    };
  }

  const { borders, valueAt, valueAtEnd } = rangeEuropeBordersFromBlobMap(
    byZonePath,
    stat,
    warnings,
  );
  return {
    scope: "europe",
    borders,
    zoneTotals: zoneTotalsFromDisplayedEuropeBorders(borders),
    updatedAt,
    valueAt,
    valueAtEnd,
    warnings,
  };
}
