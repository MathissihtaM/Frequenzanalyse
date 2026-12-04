"use client";
import "@/lib/i18n/ns/dashboard";

import dynamic from "next/dynamic";
import { useState } from "react";

import CountrySelector from "@/components/CountrySelector";
import DashboardOverviewPanels from "@/components/dashboard/DashboardOverviewPanels";
import LegalFooterLinks from "@/components/legal/LegalFooterLinks";
import { SOURCE_ENTSOE, SOURCE_ENTSOE_URL } from "@/lib/data-source-info";
import { GuestDashboardBlobBatchProvider } from "@/lib/cwv/guest-dashboard-blob-batch-context";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { zoneLabel } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";
import styles from "./DashboardOverview.module.css";

const AuthModal = dynamic(() => import("@/components/auth/AuthModal"));

export default function GuestDashboard() {
  return (
    <GuestDashboardBlobBatchProvider>
      <GuestDashboardBody />
    </GuestDashboardBlobBatchProvider>
  );
}

function GuestDashboardBody() {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const [authOpen, setAuthOpen] = useState(false);
  const nowLabel = new Date().toLocaleString(toBcp47(locale), { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className="min-w-0">
          <h1 className={styles.title}>{zoneLabel(zone, locale)}</h1>
          <p className="text-sm text-[var(--fg-muted)]" suppressHydrationWarning>{nowLabel}</p>
        </div>
        <div className={styles.actions}>
          <CountrySelector chip allowAutomatic />
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            title={t("dashboard.signInTooltip")}
            className={styles.ghostButton}
          >
            {t("dashboard.customize")}
          </button>
        </div>
      </header>

      <section className="mb-6" aria-label={t("dashboard.title")}>
        <DashboardOverviewPanels />
      </section>

      <footer className={styles.footer}>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          <a href={SOURCE_ENTSOE_URL} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
            {SOURCE_ENTSOE}
          </a>
        </p>
        <LegalFooterLinks className="text-sm" />
      </footer>

      {authOpen && <AuthModal open onClose={() => setAuthOpen(false)} initialMode="signin" />}
    </div>
  );
}
