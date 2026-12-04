import "@/lib/i18n/ns/catalog";
/** Deutsche Bezeichnungen ENTSO-E-Produktionstypen (PSR) — UI, nicht API-Pfade. */

import { getPsrLabel } from "@/lib/generation-source-colors";
import { translate } from "@/lib/i18n/translate";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import type { SupportedLocale } from "@/lib/i18n/locales";

export const PSR_LABELS_DE: Record<string, string> = {
  B01: "Biomasse",
  B02: "Braunkohle",
  B03: "Steinkohlengas",
  B04: "Erdgas",
  B05: "Steinkohle",
  B06: "Mineralöl",
  B07: "Ölschiefer",
  B08: "Torf",
  B09: "Geothermie",
  B10: "Pumpspeicher-Erzeugung",
  B11: "Laufwasser",
  B12: "Sonstige Speicher",
  B13: "Meeresenergie",
  B14: "Kernenergie",
  B15: "Sonstige Erneuerbare",
  B16: "Solar",
  B17: "Abfall",
  B18: "Wind Offshore",
  B19: "Wind Onshore",
  B20: "Sonstige",
};

export const PSR_ORDER = [
  "B01",
  "B02",
  "B03",
  "B04",
  "B05",
  "B06",
  "B07",
  "B08",
  "B09",
  "B10",
  "B11",
  "B12",
  "B13",
  "B14",
  "B15",
  "B16",
  "B17",
  "B18",
  "B19",
  "B20",
] as const;

export function psrLabel(psr: string, locale: SupportedLocale = "de"): string {
  return getPsrLabel(psr, locale);
}

/** Standard description for actual generation of a PSR page. */
export function psrActualGenerationDescription(
  name: string,
  opts?: { rare?: boolean; locale?: SupportedLocale },
): string {
  const locale = opts?.locale ?? "de";
  const base = translate("catalog.psrActualDescription" as TranslationKey, locale, { name });
  return opts?.rare ? `${base} ${translate("catalog.psrActualRare" as TranslationKey, locale)}` : base;
}
