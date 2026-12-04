import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";

/**
 * Short user-facing data-load messages (no backend paths or env details).
 */
export function dataLoadFailedMessage(
  hint?: string | null,
  locale?: SupportedLocale,
): string {
  const loc = locale ?? getClientLocale();
  const h = (hint ?? "").toLowerCase();
  if (h.includes("permission-denied") || h.includes("insufficient permissions")) {
    return translate("errors.dataAccessDenied", loc);
  }
  if (h.includes("not_found") || h.includes("not-found")) {
    return translate("errors.dataNotPublished", loc);
  }
  if (
    h.includes("misconfigured") ||
    h.includes("server_misconfigured") ||
    h.includes("failed to fetch") ||
    h.includes("networkerror") ||
    h.includes("network request failed")
  ) {
    return translate("errors.dataUnreachable", loc);
  }
  return translate("errors.dataLoadFailed", loc);
}
