import type { SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";

/** Section labels/hints ship in the shared core bundle (navigation on every route). */
export function localizedSectionFromMessages(
  sectionId: string,
  locale: SupportedLocale,
): { label: string; hint: string } {
  const messages = getMessagesForLocale(locale);
  return {
    label: lookupMessage(messages, `statistics.sections.${sectionId}.label`) ?? sectionId,
    hint: lookupMessage(messages, `statistics.sections.${sectionId}.hint`) ?? "",
  };
}
