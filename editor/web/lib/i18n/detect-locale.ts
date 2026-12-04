import {
  LOCALE_STORAGE_KEY,
  type SupportedLocale,
  isSupportedLocale,
} from "@/lib/i18n/locales";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";

function browserLanguages(): string[] {
  if (typeof navigator === "undefined") return [];
  return [...(navigator.languages ?? []), navigator.language].filter(Boolean);
}

/** Match browser preference against registered locales; otherwise use English. */
export function detectLocaleFromBrowser(): SupportedLocale {
  for (const lang of browserLanguages()) {
    const base = lang.toLowerCase().split("-")[0];
    if (isSupportedLocale(base)) return base;
  }
  return DEFAULT_UI_LOCALE;
}

export function readStoredLocale(): SupportedLocale | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isSupportedLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredLocale(locale: SupportedLocale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* ignore quota / private mode */
  }
}

/** Explicit shared/advertising URLs can choose any registered UI language. */
export function readUrlLocale(search: string): SupportedLocale | null {
  const raw = new URLSearchParams(search).get("lang");
  return isSupportedLocale(raw) ? raw : null;
}

/** Keep an explicit language URL consistent when the visitor uses the chooser. */
export function writeUrlLocale(locale: SupportedLocale): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("lang")) return;
  url.searchParams.set("lang", locale);
  window.history.replaceState(window.history.state, "", url);
}

/** Explicit URL, then stored choice, then browser detection; SSR uses English. */
export function resolveInitialLocale(): SupportedLocale {
  if (typeof window === "undefined") return DEFAULT_UI_LOCALE;
  return readUrlLocale(window.location.search) ?? readStoredLocale() ?? detectLocaleFromBrowser();
}
