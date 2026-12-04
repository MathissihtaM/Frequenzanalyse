import type { SupportedLocale } from "@/lib/i18n/locales";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";

let _clientLocale: SupportedLocale = DEFAULT_UI_LOCALE;

/** Updated by LocaleProvider on the client. Safe to call from format helpers. */
export function getClientLocale(): SupportedLocale {
  return _clientLocale;
}

export function setClientLocale(locale: SupportedLocale): void {
  _clientLocale = locale;
}
