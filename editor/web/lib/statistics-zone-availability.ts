import { isDeLuOnlyBlobPath } from "@/lib/catalog-zone";
import { DEFAULT_ZONE, SYNC_ZONE_CODES } from "@/lib/zone-labels";
import type { StatisticsNavBlobRequirement } from "@/lib/statistics-nav-blob-requirements";
import { STATISTICS_NAV_BLOB_REQUIREMENTS } from "@/lib/statistics-nav-blob-requirements";
import emptyZones from "@/lib/statistics-empty-zones.generated.json";

/** Pages without any value in the last year for a zone (scripts/generate-statistics-empty-zones.ts). */
const EMPTY_BY_ZONE = (emptyZones as { hidden: Record<string, string[]> }).hidden;

export function emptyStatisticsHrefsForZone(zone: string): readonly string[] {
  return EMPTY_BY_ZONE[zone] ?? [];
}

export function isStatisticsHrefAvailableForZone(href: string, zone: string): boolean {
  if (zone === DEFAULT_ZONE) return true;
  const req: StatisticsNavBlobRequirement | undefined = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
  if (!req) {
    if (href.startsWith("/statistics/international")) return false;
    return true;
  }
  if ("probe" in req && req.probe === "skip") return href === "/statistics";
  if (!("kind" in req) || req.kind !== "scalar" || !req.blobs?.length) return false;
  return req.blobs.every((blob) => !isDeLuOnlyBlobPath(blob));
}

export function hiddenStatisticsHrefsForZone(zone: string): Set<string> {
  if (zone === DEFAULT_ZONE) return new Set(emptyStatisticsHrefsForZone(zone));
  const hidden = new Set<string>(emptyStatisticsHrefsForZone(zone));
  for (const href of Object.keys(STATISTICS_NAV_BLOB_REQUIREMENTS)) {
    if (!isStatisticsHrefAvailableForZone(href, zone)) hidden.add(href);
  }
  hidden.add("/statistics/feed-in");
  hidden.add("/statistics/international");
  for (const href of Object.keys(STATISTICS_NAV_BLOB_REQUIREMENTS)) {
    if (href.startsWith("/statistics/international/")) {
      hidden.add(href);
    }
  }
  if (zone !== DEFAULT_ZONE) {
    for (const href of Object.keys(STATISTICS_NAV_BLOB_REQUIREMENTS)) {
      if (href.includes("/grid/")) hidden.add(href);
    }
  }
  return hidden;
}

export const ALL_SYNC_ZONES = SYNC_ZONE_CODES;
