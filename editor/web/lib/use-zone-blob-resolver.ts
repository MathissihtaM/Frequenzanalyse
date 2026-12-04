"use client";

import { useZone } from "@/lib/zone/zone-context";
import { DEFAULT_ZONE } from "@/lib/zone-labels";

/** Pass logical blob path + optional zone override for statistics chart fetch. */
export function useZoneBlobResolver() {
  const { zone } = useZone();
  return {
    zone,
    /** API uses logical paths; zone is sent as query param. */
    resolveFetchPath: (logicalPath: string, seriesZone?: string) => logicalPath,
    resolveFetchZone: (seriesZone?: string) => seriesZone ?? zone ?? DEFAULT_ZONE,
  };
}
