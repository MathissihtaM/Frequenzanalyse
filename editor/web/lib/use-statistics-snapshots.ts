"use client";

import { useEffect, useMemo, useState } from "react";

import { cacheDocToSnapshotMap, readStatisticsOverviewCache } from "@/lib/statistics-cache-firestore";
import type { StatMetricDef } from "@/lib/statistics-overview-meta";
import { isOverviewLiveAt, type StatisticsOverviewAtMs } from "@/lib/statistics-overview-time";
import {
  fetchStatSnapshots,
  hasUsableStatSnapshots,
  latestUpdatedAt,
  reapplySnapshotDeltas,
  type StatSnapshotMap,
} from "@/lib/statistics-snapshot";
import { useZone } from "@/lib/zone/zone-context";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { STATISTICS_CORE_COMBINED_HREFS } from "@/lib/statistics-discovery";

const CACHE_TTL_MS = 120_000;
const blobCache = new Map<string, { snapshots: StatSnapshotMap; expiresAt: number }>();

function cacheKey(metrics: StatMetricDef[], atMs: StatisticsOverviewAtMs, zone: string): string {
  return `${zone}::${atMs ?? "live"}::${metrics.map((metric) => metric.id).sort().join("|")}`;
}

export function useStatisticsSnapshots(
  metrics: StatMetricDef[],
  atMs: StatisticsOverviewAtMs = null,
): {
  snapshots: StatSnapshotMap;
  loading: boolean;
  error: string | null;
  dataUpdatedAt?: string;
} {
  const { zone, ready } = useZone();
  const [snapshots, setSnapshots] = useState<StatSnapshotMap>(() => new Map());
  const [loading, setLoading] = useState(metrics.length > 0);
  const [error, setError] = useState<string | null>(null);
  const stableKey = useMemo(() => cacheKey(metrics, atMs, zone), [metrics, atMs, zone]);

  useEffect(() => {
    if (!ready) return;
    const requestedMetrics = metrics;
    let cancelled = false;
    let inFlight = false;
    let hasValues = false;
    let cacheDeadline: ReturnType<typeof setTimeout> | undefined;
    const live = isOverviewLiveAt(atMs);
    const cached = blobCache.get(stableKey);
    const validCache = cached && cached.expiresAt > Date.now() &&
      hasUsableStatSnapshots(requestedMetrics, cached.snapshots);
    let current = validCache ? cached.snapshots : new Map();
    hasValues = current.size > 0;

    function apply(result: StatSnapshotMap) {
      if (cancelled) return;
      // A failed refresh must not erase values already on screen.
      const merged = new Map(result);
      for (const [id, old] of current) {
        if (old.value != null && merged.get(id)?.value == null) merged.set(id, old);
      }
      current = merged;
      hasValues = [...current.values()].some((snapshot) => snapshot.value != null);
      setSnapshots(current);
      setLoading(false);
      setError(null);
    }

    async function refresh() {
      if (cancelled || inFlight || (blobCache.get(stableKey)?.expiresAt ?? 0) > Date.now()) return;
      inFlight = true;
      if (!hasValues) setLoading(true);
      try {
        const result = await fetchStatSnapshots(requestedMetrics, atMs, zone, apply);
        if (cancelled) return;
        if (hasUsableStatSnapshots(requestedMetrics, result)) {
          blobCache.set(stableKey, { snapshots: result, expiresAt: Date.now() + CACHE_TTL_MS });
          if (blobCache.size > 32) blobCache.delete(blobCache.keys().next().value!);
        } else {
          blobCache.delete(stableKey);
        }
        apply(result);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        inFlight = false;
        if (!cancelled) setLoading(false);
      }
    }

    async function load() {
      setSnapshots(current);
      setLoading(requestedMetrics.length > 0 && !hasValues);
      setError(null);
      if (requestedMetrics.length === 0 || validCache) return;
      // Start source data immediately. The optional Firestore preview must not
      // add its connection latency (or the deadline below) to the first values.
      const sourceLoad = refresh();
      // Older server previews contain one component, not the new wind total / EE share.
      if (live && zone === DEFAULT_ZONE && !hasValues && !requestedMetrics.some((m) => STATISTICS_CORE_COMBINED_HREFS.has(m.href))) {
        const result = await Promise.race([
          readStatisticsOverviewCache("24h"),
          new Promise<null>((resolve) => { cacheDeadline = setTimeout(() => resolve(null), 1500); }),
        ]);
        clearTimeout(cacheDeadline);
        if (cancelled) return;
        // A slower hourly preview must not overwrite source values that won the race.
        if (result?.fresh && !hasValues) {
          const map = cacheDocToSnapshotMap(result.data, new Set(requestedMetrics.map((metric) => metric.id)));
          if (hasUsableStatSnapshots(requestedMetrics, map)) apply(reapplySnapshotDeltas(map, null));
        }
      }
      // Even a valid hourly cache is only a quick initial view of live data.
      await sourceLoad;
    }

    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void load();
    const interval = live && requestedMetrics.length > 0 ? setInterval(refreshVisible, 60_000) : undefined;
    if (interval) document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      cancelled = true;
      clearTimeout(cacheDeadline);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [stableKey, atMs, zone, ready, metrics]);

  return { snapshots, loading, error, dataUpdatedAt: latestUpdatedAt(snapshots) };
}
