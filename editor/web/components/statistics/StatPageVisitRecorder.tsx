"use client";

import { useEffect, useRef } from "react";

import { recordStatisticsPageView } from "@/lib/statistics-popularity";
import { recordRecentStatVisit } from "@/lib/statistics-recent-visits";
import { useAuth } from "@/lib/auth-context";
import { trackEvent } from "@/lib/analytics";
import { useAnalyticsConsent } from "@/lib/analytics-consent-context";

type Props = {
  href: string;
  label: string;
};

/** Pro Statistik-Seitenbesuch: Zuletzt (Firestore User) + globale Wochenzähler (API) + Analytics. */
export default function StatPageVisitRecorder({ href, label }: Props) {
  const { user } = useAuth();
  const { consent, hydrated } = useAnalyticsConsent();
  const visit = useRef<{ href: string; measured: boolean } | null>(null);

  useEffect(() => {
    if (!href.startsWith("/statistics/")) {
      visit.current = null;
      return;
    }
    if (visit.current?.href !== href) {
      visit.current = { href, measured: false };
      if (user) void recordRecentStatVisit(user.uid, href, label).catch(() => {});
    }

    if (!hydrated || consent !== "granted" || visit.current.measured) return;
    visit.current.measured = true;
    void recordStatisticsPageView(href);
    const section = href.split("/")[2] ?? "unknown";
    void trackEvent({
      name: "statistics_page_view",
      params: { stat_path: href, stat_section: section },
    });
  }, [consent, hydrated, href, label, user]);

  return null;
}
