"use client";

import { useLocale } from "@/lib/i18n/locale-context";
import { LOCALE_REGISTRY, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/locales";

export default function LocaleSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();

  return (
    <label className={`flex items-center gap-2 text-xs ${className}`}>
      <span className="text-neutral-500 dark:text-neutral-400">{t("common.language")}</span>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value as SupportedLocale)}
        className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--fg-strong)] outline-none focus:border-neutral-500 dark:focus:border-neutral-500"
        aria-label={t("common.language")}
      >
        {SUPPORTED_LOCALES.map((code) => (
          <option key={code} value={code} lang={LOCALE_REGISTRY[code].htmlLang}>
            {LOCALE_REGISTRY[code].nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
