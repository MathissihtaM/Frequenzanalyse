import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";

export const GERMAN_MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** "3. März 2026" from German source documents in the selected language. */
export function localizeGermanDate(value: string, locale: SupportedLocale = getClientLocale()): string {
  const match = /^(\d{1,2})\. ([\p{L}]+) (\d{4})$/u.exec(value);
  if (!match) return value;
  const month = GERMAN_MONTHS.indexOf(match[2]!);
  if (month < 0) return value;
  return new Intl.DateTimeFormat(toBcp47(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(match[3]), month, Number(match[1]))));
}
