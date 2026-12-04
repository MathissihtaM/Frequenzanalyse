"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import {
  captureUtmParams,
  setAnalyticsUserProperty,
  storeUtmParams,
  syncAnalyticsPreference,
  trackEvent,
  trackPageView,
} from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { useAnalyticsConsent } from "@/lib/analytics-consent-context";
import { reportWebsiteNavigation, subscribeWebsiteSessionPreference } from "@/lib/website-sessions";

/**
 * Einmalig im Root-Layout einbinden.
 * – Erfasst UTM-Parameter beim ersten Aufruf und speichert sie in der Session.
 * – Feuert für jede SPA-Navigation einen page_view-Event.
 * – Basis-Seitenaufrufe im Advanced Consent Mode, Details nur nach Einwilligung.
 */
export default function AnalyticsProvider() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { consent, hydrated } = useAnalyticsConsent();
  const lastSessionPath = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const sync = () => {
      syncAnalyticsPreference();
      if (pathname) void trackPageView(pathname);
    };
    sync();
    document.addEventListener("prerenderingchange", sync);
    const unsubscribe = subscribeWebsiteSessionPreference(sync);
    return () => {
      document.removeEventListener("prerenderingchange", sync);
      unsubscribe();
    };
  }, [hydrated, pathname]);

  useEffect(() => {
    if (!hydrated || consent !== "granted") {
      lastSessionPath.current = null;
      return;
    }
    if (!pathname) return;
    const onNavigation = () => {
      if (lastSessionPath.current === pathname) return;
      if (reportWebsiteNavigation()) lastSessionPath.current = pathname;
    };
    if ((document as Document & { prerendering?: boolean }).prerendering) {
      document.addEventListener("prerenderingchange", onNavigation, { once: true });
      return () => document.removeEventListener("prerenderingchange", onNavigation);
    }
    onNavigation();
  }, [consent, hydrated, pathname]);

  // UTM-Parameter beim Erstaufruf lesen und tracken
  useEffect(() => {
    if (!hydrated || consent !== "granted") return;
    const utm = captureUtmParams();
    if (Object.keys(utm).length > 0) {
      storeUtmParams(utm);
      void trackEvent({
        name: "ref_landing",
        params: { ...utm, ref_page: window.location.pathname },
      });
    }
  }, [consent, hydrated]);

  // Nur eine nicht identifizierende Segmentierung nach Login-Status.
  useEffect(() => {
    if (!hydrated || consent !== "granted") return;
    void setAnalyticsUserProperty("logged_in", user ? "true" : "false");
  }, [consent, hydrated, user]);

  return null;
}
