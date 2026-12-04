import { fetchEntsoeBlobs, type EntsoeBlobFetchEntry, type FetchEntsoeBlobsOptions } from "./fetch-entsoe-blobs";
import { seriesPointsFromDoc } from "./entsoe-series";
import { blobPathPhysicalExport, blobPathPhysicalImport } from "./physical-flows-aggregate";
import type { SyncZoneCode } from "./zone-labels";

/** A's export to B is B's import from A. Prefer A's values where both exist. */
export function mergeBorderFlowDetailEntries(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
  primary: EntsoeBlobFetchEntry[],
  mirrored: EntsoeBlobFetchEntry[],
): EntsoeBlobFetchEntry[] {
  const paths = [
    [blobPathPhysicalExport(counterpart), blobPathPhysicalImport(focusZone)],
    [blobPathPhysicalImport(counterpart), blobPathPhysicalExport(focusZone)],
  ];
  return paths.map(([path, mirrorPath]) => {
    const own = primary.find((entry) => entry.path === path && entry.ok);
    const other = mirrored.find((entry) => entry.path === mirrorPath && entry.ok);
    const points = new Map<number, number>();
    for (const entry of [other, own]) {
      if (entry) for (const {t, mw} of seriesPointsFromDoc(entry.json)) points.set(t, mw);
    }
    return {
      path, zone: focusZone, ok: !!(own || other), status: own || other ? 200 : 404,
      json: {
        data: Object.fromEntries([...points].sort(([a], [b]) => a-b).map(([t,v]) => [new Date(t).toISOString(),v])),
        updatedAt: [own?.json.updatedAt, other?.json.updatedAt].filter((v): v is string => !!v).sort().at(-1),
      },
    };
  });
}

export async function fetchBorderFlowDetailBlobs(
  focusZone: SyncZoneCode,
  counterpart: SyncZoneCode,
  options: Omit<FetchEntsoeBlobsOptions, "zone">,
): Promise<EntsoeBlobFetchEntry[]> {
  let primary: EntsoeBlobFetchEntry[] = [];
  let mirrored: EntsoeBlobFetchEntry[] = [];
  const merged = () => mergeBorderFlowDetailEntries(focusZone, counterpart, primary, mirrored);
  const load = async (zone: SyncZoneCode, other: SyncZoneCode, reverse: boolean) => {
    const update = (entries: EntsoeBlobFetchEntry[]) => {
      if (reverse) mirrored = entries; else primary = entries;
      options.onProgress?.(merged());
    };
    try {
      update(await fetchEntsoeBlobs([blobPathPhysicalExport(other), blobPathPhysicalImport(other)], {
        ...options, zone, onProgress: options.onProgress ? update : undefined,
      }));
    } catch {
      // A failed side must not discard observations supplied by its neighbour.
      update([]);
    }
  };
  await Promise.all([load(focusZone, counterpart, false), load(counterpart, focusZone, true)]);
  return merged();
}
