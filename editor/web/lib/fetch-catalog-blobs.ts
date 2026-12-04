import "@/lib/i18n/ns/explorer";
import type { CatalogEntry } from "@/lib/data-catalog-types";
import { catalogEntryById } from "@/lib/catalog-zone";
import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import type { ExplorerSourceRef } from "@/lib/explorer-source-key";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import {
  entsoeDisplayTitle,
  seriesPointsFromDoc,
  type EntsoeScalarSeriesDoc,
} from "@/lib/entsoe-series";
import { upsertEntsoeTitleFromFetchedJson } from "@/lib/entsoe-blob-title-cache";
import { entsoeBlobEntryKey, fetchEntsoeBlobs, type EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import type { FetchEntsoeBlobsOptions } from "@/lib/fetch-entsoe-blobs";
import { getCatalogDisplayLabel } from "@/lib/i18n/catalog-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { SeriesPoint } from "@/lib/operator-registry";
import { resolveZoneBlobPath } from "@/lib/zone-labels";

export function catalogEntryForId(
  catalogId: string,
  zone?: string,
): CatalogEntry | undefined {
  return catalogEntryById(ENTSOE_CATALOG, catalogId, zone);
}

type ZonePathPair = { logical: string; storage: string };

function pathsForZone(zone: string, pairs: ZonePathPair[]): string[] {
  return pairs.map((p) => p.storage);
}

function logicalPathForStorage(pairs: ZonePathPair[], storagePath: string): string {
  return pairs.find((p) => p.storage === storagePath)?.logical ?? storagePath;
}

/** Fetch blob batches grouped by bidding zone. */
export async function fetchBlobsForSources(
  sources: readonly ExplorerSourceRef[],
  options?: FetchEntsoeBlobsOptions,
): Promise<EntsoeBlobFetchEntry[]> {
  return Promise.all(sources.map(async ({catalogId, zone}) => {
    const path = catalogEntryForId(catalogId, zone)!.blobPath;
    if (catalogId === "vre.load_share") {
      const responses = await Promise.all(["solar", "offshore", "onshore", "last"].map(name => fetch("/lokal/" + name + ".json")));
      const failed = responses.find(response => !response.ok);
      if (failed) return {path, zone, ok: false, status: failed.status, json: null};
      const [solar, offshore, onshore, load]: EntsoeScalarSeriesDoc[] = await Promise.all(responses.map(response => response.json()));
      const data: Record<string, number> = {};
      for (const [time, demand] of Object.entries(load.data ?? {})) {
        const values = [solar.data?.[time], offshore.data?.[time], onshore.data?.[time]];
        if (Number.isFinite(demand) && demand > 0 && values.every(value => typeof value === "number" && Number.isFinite(value))) {
          data[time] = 100 * (values[0]! + values[1]! + values[2]!) / demand;
        }
      }
      return {path, zone, ok: true, status: 200, json: {title: "Wind- und PV-Anteil an der Last", unit: "%", data}};
    }
    const response = await fetch("/" + path);
    return {path, zone, ok: response.ok, status: response.status, json: response.ok ? await response.json() : null};
  }));
}

export function applyBlobEntriesToSources(
  sources: readonly ExplorerSourceRef[],
  entries: EntsoeBlobFetchEntry[],
  locale: SupportedLocale = "de",
): {
  rawById: Record<string, SeriesPoint[]>;
  labels: Record<string, string>;
  errors: string[];
  lastUpdated?: string;
} {
  const byKey = new Map(entries.map((e) => [entsoeBlobEntryKey(e.zone, e.path), e]));
  const next: Record<string, SeriesPoint[]> = {};
  const labels: Record<string, string> = {};
  const errs: string[] = [];
  let lastUpdated: string | undefined;
  for (const { catalogId, zone } of sources) {
    const sourceKey = explorerSourceKey(catalogId, zone);
    const c = catalogEntryForId(catalogId, zone);
    if (!c) continue;
    const e =
      byKey.get(entsoeBlobEntryKey(zone, c.blobPath)) ?? byKey.get(c.blobPath);
    if (e?.ok && e.json) {
      const blobTitle = entsoeDisplayTitle(e.json, c.shortLabel);
      labels[sourceKey] = getCatalogDisplayLabel(c, locale, blobTitle);
      upsertEntsoeTitleFromFetchedJson(c.blobPath, e.json, c.shortLabel);
      if (typeof e.json.updatedAt === "string") {
        lastUpdated = !lastUpdated
          ? e.json.updatedAt
          : new Date(e.json.updatedAt) >= new Date(lastUpdated)
            ? e.json.updatedAt
            : lastUpdated;
      }
      next[sourceKey] = seriesPointsFromDoc(e.json as EntsoeScalarSeriesDoc);
    } else {
      labels[sourceKey] = getCatalogDisplayLabel(c, locale);
      next[sourceKey] = [];
      const em =
        (typeof e?.json?.error === "string" ? e.json.error : null) ??
        translate("explorer.fetchError", locale, { status: e?.status ?? "?" });
      if (e?.json?.error !== "not_found" && c) errs.push(`${c.shortLabel ?? catalogId}: ${em}`);
    }
  }
  return { rawById: next, labels, errors: errs, lastUpdated };
}
