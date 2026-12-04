"use client";

import { useMemo } from "react";

import lookaheadHours from "@/lib/entsoe-lookahead.generated.json";
import { MS_HOUR } from "@/lib/time-units";

export { ENTSOE_MAX_LOOKAHEAD_MS } from "@/lib/time-units";

/**
 * blob_path → sync lookahead (hours), generated from the backend catalog
 * (`scripts/generate-entsoe-lookahead.mjs`). Shipping the 178 relevant numbers
 * replaces a 2.8 MB catalog download per page and the chart window jump it caused.
 */
const STATIC_LOOKAHEAD_BY_PATH: Map<string, number> = new Map(
  Object.entries(lookaheadHours as Record<string, number>),
);

/** Paths that may contain displayable future scalar points (not sync-only lookahead). */
function pathUsesForecastDisplayWindow(blobPath: string): boolean {
  blobPath = blobPath.replace(/^zones\/[^/]+\//, "");
  if (blobPath.includes("/forecast/")) return true;
  if (blobPath.includes("load_forecast")) return true;
  if (blobPath.startsWith("market/") && blobPath.includes("day_ahead")) return true;
  if (blobPath.includes("week_ahead") || blobPath.includes("month_ahead") || blobPath.includes("year_ahead")) {
    return true;
  }
  return false;
}

function uiLookaheadHoursForPath(blobPath: string, catalogHours: number | undefined): number {
  if (!pathUsesForecastDisplayWindow(blobPath)) return 0;
  if (typeof catalogHours === "number" && catalogHours >= 0) return catalogHours;
  return 48;
}

/** blob_path → lookahead_hours (missing paths omitted); static, kept async for existing callers. */
export async function loadLookaheadByPath(): Promise<Map<string, number>> {
  return STATIC_LOOKAHEAD_BY_PATH;
}

/** Max lookahead in ms for given blob paths; actual-only paths → 0. */
export function maxLookaheadMsForPaths(
  paths: string[],
  lookaheadByPath: Map<string, number>,
): number {
  let maxHours = 0;
  for (const p of paths) {
    if (!p) continue;
    const logicalPath = p.replace(/^zones\/[^/]+\//, "");
    const h = uiLookaheadHoursForPath(p, lookaheadByPath.get(p) ?? lookaheadByPath.get(logicalPath));
    if (h > maxHours) maxHours = h;
  }
  return maxHours * MS_HOUR;
}

/** React hook: resolves max lookahead ms for blob paths (synchronous, no network). */
export function useMaxLookaheadMs(paths: string[]): number {
  const pathKey = useMemo(() => [...new Set(paths.filter(Boolean))].sort().join("\0"), [paths]);
  return useMemo(() => {
    const uniq = pathKey.split("\0").filter(Boolean);
    if (uniq.length === 0) return 0;
    return maxLookaheadMsForPaths(uniq, STATIC_LOOKAHEAD_BY_PATH);
  }, [pathKey]);
}
