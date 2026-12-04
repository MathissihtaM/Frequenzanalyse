"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ANALYTICS_SETTINGS_EVENT } from "@/lib/analytics-consent";
import { useAnalyticsConsent } from "@/lib/analytics-consent-context";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { websiteSessionCopy } from "@/lib/legal/website-session-copy";

export default function AnalyticsConsentBanner() {
  const { consent, hydrated, setConsent } = useAnalyticsConsent();
  const t = useTranslations();
  const sessionCopy = websiteSessionCopy[useLocale().locale];
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const openSettings = () => setSettingsOpen(true);
    window.addEventListener(ANALYTICS_SETTINGS_EVENT, openSettings);
    return () => window.removeEventListener(ANALYTICS_SETTINGS_EVENT, openSettings);
  }, []);

  if (!hydrated || !settingsOpen) return null;

  const closeSettings = () => setSettingsOpen(false);
  const choose = (next: "granted" | "denied") => {
    setConsent(next);
    setSettingsOpen(false);
  };

  return (
    <div
      className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-xl rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:bottom-6"
      role="dialog"
      aria-labelledby="analytics-consent-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") closeSettings();
      }}
    >
      <h2 id="analytics-consent-title" className="text-sm font-semibold text-[var(--fg-strong)]">
        {t("consent.settingsTitle")}
      </h2>
      <p className="mt-1 text-sm text-[var(--fg-muted)]">
        {t("consent.settingsDescription")}
      </p>
      <Link href="/privacy#website-sessions" onClick={closeSettings}
        className="text-sm underline hover:text-[var(--fg-strong)]">
        {sessionCopy.link}
      </Link>

      <fieldset className="mt-4 space-y-2">
        <legend className="sr-only">{t("consent.settingsTitle")}</legend>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--fg-default)]">
          <input type="radio" name="analytics-consent" checked={consent === "granted"} onChange={() => choose("granted")} />
          {t("consent.enabled")}
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--fg-default)]">
          <input type="radio" name="analytics-consent" checked={consent !== "granted"} onChange={() => choose("denied")} />
          {t("consent.disabled")}
        </label>
      </fieldset>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={closeSettings} className="rounded-md px-3 py-2 text-sm text-[var(--fg-muted)] hover:bg-[var(--bg-hover)]">
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}
