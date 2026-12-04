"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  readAnalyticsConsent,
  writeAnalyticsConsent,
  type AnalyticsConsent,
} from "@/lib/analytics-consent";
import { applyAnalyticsConsent } from "@/lib/analytics";

type AnalyticsConsentContextValue = {
  consent: AnalyticsConsent | null;
  hydrated: boolean;
  setConsent: (consent: AnalyticsConsent) => void;
};

const AnalyticsConsentContext = createContext<AnalyticsConsentContextValue | null>(null);

const FALLBACK: AnalyticsConsentContextValue = {
  consent: null,
  hydrated: false,
  setConsent: () => {},
};

export function AnalyticsConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsentState] = useState<AnalyticsConsent | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = readAnalyticsConsent();
    const frame = requestAnimationFrame(() => {
      setConsentState(stored);
      setHydrated(true);
      if (stored) void applyAnalyticsConsent(stored);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const setConsent = useCallback((nextConsent: AnalyticsConsent) => {
    writeAnalyticsConsent(nextConsent);
    setConsentState(nextConsent);
    void applyAnalyticsConsent(nextConsent);
  }, []);

  const value = useMemo(
    () => ({ consent, hydrated, setConsent }),
    [consent, hydrated, setConsent],
  );

  return <AnalyticsConsentContext.Provider value={value}>{children}</AnalyticsConsentContext.Provider>;
}

export function useAnalyticsConsent(): AnalyticsConsentContextValue {
  return useContext(AnalyticsConsentContext) ?? FALLBACK;
}
