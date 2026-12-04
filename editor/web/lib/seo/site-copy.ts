import type { SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/seo/site";

/** Site name, tagline and description in the selected language (shared core keys). */
export function localizedSiteCopy(locale: SupportedLocale): { title: string; description: string } {
  const messages = getMessagesForLocale(locale);
  return {
    title: `${SITE_NAME} — ${lookupMessage(messages, "seo.tagline") ?? SITE_TAGLINE}`,
    description: lookupMessage(messages, "seo.description") ?? SITE_DESCRIPTION,
  };
}
