import {
  getMessagesForLocale,
  type Messages,
  type TranslationKey,
  type TranslationParams,
} from "@/lib/i18n/messages.generated";
import { DEFAULT_LOCALE, FALLBACK_LOCALE, type SupportedLocale } from "@/lib/i18n/locales";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";

export function lookupMessage(messages: Messages, key: string): string | undefined {
  const dot = key.indexOf(".");
  if (dot === -1) return undefined;
  const section = key.slice(0, dot);
  const leaf = key.slice(dot + 1);
  const bucket = messages[section];
  if (!bucket) return undefined;
  const value = bucket[leaf];
  return typeof value === "string" ? value : undefined;
}

export function interpolateMessage(
  template: string,
  params?: TranslationParams,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value !== undefined ? String(value) : match;
  });
}

export function translate(
  key: TranslationKey,
  locale: SupportedLocale = DEFAULT_LOCALE,
  params?: TranslationParams,
): string {
  // The initial UI language holds every namespace in use while another
  // language's parts are still downloading in the browser.
  const raw =
    lookupMessage(getMessagesForLocale(locale), key) ??
    lookupMessage(getMessagesForLocale(DEFAULT_UI_LOCALE), key) ??
    lookupMessage(getMessagesForLocale(FALLBACK_LOCALE), key) ??
    key;
  return interpolateMessage(raw, params);
}
