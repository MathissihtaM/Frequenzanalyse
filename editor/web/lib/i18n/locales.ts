/**
 * UI locale registry — single place to register supported languages.
 *
 * To add a language:
 *   1. Add an entry here (bcp47, htmlLang, nativeName).
 *   2. Copy lib/i18n/locales/en/ → lib/i18n/locales/{code}/ and translate JSON files.
 *   3. Run: npm run generate:i18n && npm run generate:nav-i18n
 */
export const LOCALE_REGISTRY = {
  de: {
    bcp47: "de-DE",
    htmlLang: "de",
    nativeName: "Deutsch",
  },
  en: {
    bcp47: "en-GB",
    htmlLang: "en",
    nativeName: "English",
  },
  fr: { bcp47: "fr-FR", htmlLang: "fr", nativeName: "Français" },
  es: { bcp47: "es-ES", htmlLang: "es", nativeName: "Español" },
  it: { bcp47: "it-IT", htmlLang: "it", nativeName: "Italiano" },
  pl: { bcp47: "pl-PL", htmlLang: "pl", nativeName: "Polski" },
  ro: { bcp47: "ro-RO", htmlLang: "ro", nativeName: "Română" },
  nl: { bcp47: "nl-NL", htmlLang: "nl", nativeName: "Nederlands" },
  pt: { bcp47: "pt-PT", htmlLang: "pt", nativeName: "Português" },
  el: { bcp47: "el-GR", htmlLang: "el", nativeName: "Ελληνικά" },
} as const;

export type SupportedLocale = keyof typeof LOCALE_REGISTRY;

export const SUPPORTED_LOCALES = Object.keys(LOCALE_REGISTRY) as SupportedLocale[];

export const DEFAULT_LOCALE = "de" as const satisfies SupportedLocale;
export const FALLBACK_LOCALE = "de" as const satisfies SupportedLocale;

export const LOCALE_STORAGE_KEY = "power-monitor-locale";

export function isSupportedLocale(value: string | null | undefined): value is SupportedLocale {
  return value != null && Object.hasOwn(LOCALE_REGISTRY, value);
}

/** BCP 47 tag for Intl APIs. */
export function toBcp47(locale: SupportedLocale): string {
  return LOCALE_REGISTRY[locale].bcp47;
}

/** HTML lang attribute value. */
export function toHtmlLang(locale: SupportedLocale): string {
  return LOCALE_REGISTRY[locale].htmlLang;
}
