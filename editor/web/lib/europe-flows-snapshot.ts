/**
 * Build Europe-wide border-flow snapshot on demand (parity with Python europe_flows_snapshot.py).
 */

import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { seriesPointsFromDoc } from "@/lib/entsoe-series";
import {
  blobPathPhysicalExport,
  blobPathPhysicalImport,
  type BlobRow,
  europeBorderBlobFetches,
  findMapCurrentReferenceTimeFromBorders,
  type EuropeBorderFlowsSnapshot,
  netFlowABSigned,
  uniqueSyncBorderPairs,
  valueAtNearestTime,
  zoneBlobRowKey,
} from "@/lib/physical-flows-aggregate";
import { DEFAULT_ZONE, type SyncZoneCode } from "@/lib/zone-labels";
import { SYNC_ZONE_CODES, ZONE_NEIGHBORS } from "@/lib/zone-registry.generated";

export type LoadScalarFn = (
  zone: SyncZoneCode,
  rawPath: string,
) => Promise<EntsoeScalarSeriesDoc | null>;

function magnitudeMw(mw: number): number {
  return Math.abs(mw);
}

function isoForMs(ms: number): string {
  return new Date(ms).toISOString();
}

async function loadSeries(
  loadScalar: LoadScalarFn,
  zone: SyncZoneCode,
  rawPath: string,
): Promise<{ t: number; mw: number }[]> {
  const doc = await loadScalar(zone, rawPath);
  if (!doc) return [];
  return seriesPointsFromDoc(doc);
}

async function loadEuropeExportBlobMap(
  loadScalar: LoadScalarFn,
): Promise<Map<string, BlobRow>> {
  const entries = await mapWithConcurrency(europeBorderBlobFetches(), 8, async ({ zone, path }) => {
    const doc = await loadScalar(zone, path);
    const key = zoneBlobRowKey(zone, path);
    if (!doc) {
      return [key, { ok: false, doc: {} as EntsoeScalarSeriesDoc }] as const;
    }
    return [key, { ok: true, doc }] as const;
  });
  return new Map<string, BlobRow>(entries as [string, BlobRow][]);
}

async function loadMwAtTime(
  loadScalar: LoadScalarFn,
  zone: SyncZoneCode,
  rawPath: string,
  tRef: number | null,
): Promise<number | null> {
  const pts = await loadSeries(loadScalar, zone, rawPath);
  if (!pts.length) return null;
  if (tRef == null) return pts[pts.length - 1]!.mw;
  return valueAtNearestTime(pts, tRef);
}

/** Run async tasks with a concurrency limit. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]!);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function resolveSnapshotReferenceTime(
  loadScalar: LoadScalarFn,
): Promise<number | null> {
  const byZonePath = await loadEuropeExportBlobMap(loadScalar);
  return findMapCurrentReferenceTimeFromBorders(byZonePath);
}

export async function buildEuropeBorderFlowsSnapshot(
  loadScalar: LoadScalarFn,
): Promise<EuropeBorderFlowsSnapshot> {
  const byZonePath = await loadEuropeExportBlobMap(loadScalar);
  const tRef = findMapCurrentReferenceTimeFromBorders(byZonePath);
  const borders: EuropeBorderFlowsSnapshot["borders"] = [];
  const zoneTotals: EuropeBorderFlowsSnapshot["zones"] = {};

  const pairs = uniqueSyncBorderPairs();

  const borderResults = await mapWithConcurrency(pairs, 8, async ([a, b]) => {
    const exportAb = await loadMwAtTime(loadScalar, a, blobPathPhysicalExport(b), tRef);
    const exportBa = await loadMwAtTime(loadScalar, b, blobPathPhysicalExport(a), tRef);
    if (exportAb === null && exportBa === null) return null;
    const netFlowAB = netFlowABSigned(exportAb, exportBa);
    return {
      a,
      b,
      exportAB: exportAb !== null ? magnitudeMw(exportAb) : 0,
      importAB: exportBa !== null ? magnitudeMw(exportBa) : 0,
      netFlowAB: netFlowAB ?? 0,
    };
  });

  for (const row of borderResults) {
    if (row) borders.push(row);
  }
  borders.sort((x, y) => x.a.localeCompare(y.a) || x.b.localeCompare(y.b));

  await mapWithConcurrency(SYNC_ZONE_CODES, 6, async (zone) => {
    const neighbors = ZONE_NEIGHBORS[zone] ?? [];
    if (neighbors.length === 0) return;

    const rows = await Promise.all(
      neighbors.map(async (nb) => ({
        ex: await loadMwAtTime(loadScalar, zone, blobPathPhysicalExport(nb), tRef),
        im: await loadMwAtTime(loadScalar, zone, blobPathPhysicalImport(nb), tRef),
      })),
    );

    let exSum = 0;
    let imSum = 0;
    let anyData = false;
    for (const { ex, im } of rows) {
      if (ex !== null) {
        exSum += magnitudeMw(ex);
        anyData = true;
      }
      if (im !== null) {
        imSum += magnitudeMw(im);
        anyData = true;
      }
    }

    if (anyData) {
      zoneTotals[zone] = { exportTotal: exSum, importTotal: imSum };
    }
  });

  const valueAt = tRef != null ? isoForMs(tRef) : new Date().toISOString();
  return {
    updatedAt: new Date().toISOString(),
    valueAt,
    borders,
    zones: zoneTotals,
  };
}

/** Factory for Next.js route: fetch scalar JSON for a zone + logical blob path. */
export function makeApiLoadScalar(root: string): LoadScalarFn {
  const base = root.replace(/\/$/, "");

  return async (zone, rawPath) => {
    let upstream = `${base}/blob?path=${encodeURIComponent(rawPath)}`;
    if (zone !== DEFAULT_ZONE) {
      upstream += `&zone=${encodeURIComponent(zone)}`;
    }
    try {
      const res = await fetch(upstream, {
        headers: { Accept: "application/json" },
        next: { revalidate: 30 },
      });
      if (!res.ok) return null;
      return (await res.json()) as EntsoeScalarSeriesDoc;
    } catch {
      return null;
    }
  };
}
