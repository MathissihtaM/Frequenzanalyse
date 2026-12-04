import "@/lib/i18n/ns/operations";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale, type TranslationKey, type TranslationParams } from "@/lib/i18n/messages.generated";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { translate } from "@/lib/i18n/translate";

export type OperationKey = keyof typeof import("@/lib/i18n/locales/de/operations.json");

/** Shared localized copy for the operational views and their format helpers. */
export function operationText(
  key: OperationKey,
  params?: TranslationParams,
  locale: SupportedLocale = getClientLocale(),
): string {
  const translated = translate(`operations.${key}` as TranslationKey, locale, params);
  // Text fragments surrounding inline links/numbers must retain their spacing
  // (English carries the source spacing; checked in operations-localization.test.ts).
  const source = getMessagesForLocale(DEFAULT_UI_LOCALE).operations?.[key] ?? "";
  const leading = source.match(/^\s*/)?.[0] ?? "";
  const trailing = source.match(/\s*$/)?.[0] ?? "";
  return `${leading}${translated.trim()}${trailing}`;
}
