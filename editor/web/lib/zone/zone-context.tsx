"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  DEFAULT_ZONE, normalizeZone, readStoredZone, writeStoredZone, clearStoredZone, type SyncZoneCode,
} from "@/lib/zone-labels";
import { detectVisitorCountry, resolveInitialZone, type ZoneSelection } from "./initial-zone";
import { zoneSelectionHref } from "./selection-url";

type ZoneContextValue = ZoneSelection & {
  ready: boolean;
  setZone: (zone: SyncZoneCode) => void;
  resetZone: () => void;
};

const ZoneContext = createContext<ZoneContextValue | null>(null);

/** Isolate search-param observation so static pages keep their prerendered content. */
function ZoneLocationObserver({ onChange }: { onChange: (urlZone: string | null, pathname: string) => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlZone = searchParams.get("zone");
  useEffect(() => { onChange(urlZone, pathname); }, [pathname, urlZone, onChange]);
  return null;
}

export function ZoneProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<ZoneSelection>({ zone: DEFAULT_ZONE, source: "fallback" });
  const [ready, setReady] = useState(false);
  const selectionVersion = useRef(0);
  const ownLocationChange = useRef<{ pathname: string; zone: string | null } | null>(null);

  const initialize = useCallback((urlZone: string | null, pathname: string) => {
    const ownChange = ownLocationChange.current;
    ownLocationChange.current = null;
    if (ownChange?.pathname === pathname && ownChange.zone === urlZone) return;
    const version = ++selectionVersion.current;
    setReady(false);
    void resolveInitialZone(urlZone, readStoredZone()).then((next) => {
      if (version !== selectionVersion.current) return;
      setSelection(next);
      setReady(true);
    });
  }, []);

  // The observer also catches same-route links with a different ?zone= value.
  useEffect(() => () => { selectionVersion.current++; }, []);

  const replaceLinkedZone = useCallback((zone: SyncZoneCode | null) => {
    const href = zoneSelectionHref(window.location.href, zone);
    if (!href) return;
    ownLocationChange.current = { pathname: window.location.pathname, zone };
    window.history.replaceState(window.history.state, "", href);
  }, []);

  const setZone = useCallback((next: SyncZoneCode) => {
    selectionVersion.current++;
    const zone = normalizeZone(next);
    writeStoredZone(zone);
    replaceLinkedZone(zone);
    setSelection({ zone, source: "manual" });
    setReady(true);
  }, [replaceLinkedZone]);

  const resetZone = useCallback(() => {
    const version = ++selectionVersion.current;
    clearStoredZone();
    replaceLinkedZone(null);
    setReady(false);
    void resolveInitialZone(null, null, () => detectVisitorCountry(true)).then((next) => {
      if (version !== selectionVersion.current) return;
      setSelection(next);
      setReady(true);
    });
  }, [replaceLinkedZone]);

  const value = useMemo(() => ({ ...selection, ready, setZone, resetZone }), [selection, ready, setZone, resetZone]);
  return (
    <ZoneContext.Provider value={value}>
      <Suspense fallback={null}><ZoneLocationObserver onChange={initialize} /></Suspense>
      {children}
    </ZoneContext.Provider>
  );
}

export function useZone(): ZoneContextValue {
  const ctx = useContext(ZoneContext);
  if (!ctx) throw new Error("useZone must be used within ZoneProvider");
  return ctx;
}

/** Safe variant for components that may render outside ZoneProvider. */
export function useZoneOptional(): ZoneContextValue | null {
  return useContext(ZoneContext);
}
