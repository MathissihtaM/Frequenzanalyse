"use client";

import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from "react";

import {
  CWV_GUEST_DASHBOARD_BLOB_BATCH,
  storeSessionCachedBlobs,
} from "@/lib/cwv/entsoe-blob-session-cache";
import { collectGuestDashboardBlobPaths, guestDashboardBlobRange } from "@/lib/cwv/guest-dashboard-blob-paths";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { useZone } from "@/lib/zone/zone-context";

type GuestDashboardBlobBatchContextValue = {
  enabled: boolean;
};

const GuestDashboardBlobBatchContext = createContext<GuestDashboardBlobBatchContextValue>({
  enabled: false,
});

export function useGuestDashboardBlobBatch(): GuestDashboardBlobBatchContextValue {
  return useContext(GuestDashboardBlobBatchContext);
}

/**
 * One small coordinated batch for the hero and first chart on guest-dashboard cold load.
 * Border-flows widget uses a separate API — not included here.
 */
export function GuestDashboardBlobBatchProvider({ children }: { children: ReactNode }) {
  const { zone } = useZone();
  const enabled = CWV_GUEST_DASHBOARD_BLOB_BATCH;

  const paths = useMemo(() => collectGuestDashboardBlobPaths(), []);

  useLayoutEffect(() => {
    if (!enabled || paths.length === 0) return;

    let cancelled = false;
    const { from, to } = guestDashboardBlobRange();

    void fetchEntsoeBlobs(paths, { from, to, zone }).then((entries) => {
      if (cancelled) return;
      storeSessionCachedBlobs(entries, { from, to, zone });
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, paths, zone]);

  const value = useMemo(() => ({ enabled }), [enabled]);

  return (
    <GuestDashboardBlobBatchContext.Provider value={value}>
      {children}
    </GuestDashboardBlobBatchContext.Provider>
  );
}
