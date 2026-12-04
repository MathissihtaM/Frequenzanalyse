import "@/lib/i18n/ns/mastr";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import type { MastrEnergyType, ThematicConstraint } from "@/lib/thematic-maps/types";
import { MASTR_ENERGY_TYPES, MASTR_ENERGY_TYPE_LABELS } from "@/lib/thematic-maps/types";

import { ALL_ENERGY_TYPE, OPERATOR_FILTER_FIELDS } from "@/lib/thematic-maps/thematic-config-core";

export * from "@/lib/thematic-maps/thematic-config-core";

export function energyTypeSelectOptions(locale: SupportedLocale = getClientLocale()): { value: MastrEnergyType; label: string }[] {
  return [
    { value: ALL_ENERGY_TYPE, label: translate("mastr.thematicEnergy_all" as TranslationKey, locale) },
    ...MASTR_ENERGY_TYPES.map((value) => ({
      value,
      label: translate(`mastr.thematicEnergy_${value}` as TranslationKey, locale),
    })),
  ];
}

export function defaultOperatorForField(field: string): ThematicConstraint["operator"] {
  if (OPERATOR_FILTER_FIELDS.has(field) || field === "nameStromerzeugungseinheit" || field === "gemeinde") {
    return "contains";
  }
  return ">=";
}

/** Translate built-in category labels while retaining saved names and match values. */
export function localizeThematicCategoryLabel(label: string, locale: SupportedLocale = getClientLocale()): string {
  if (label === "Sonstige Hersteller") return translate("mastr.otherManufacturers" as TranslationKey, locale);
  if (label === "Sonstige") return translate("mastr.otherEnergy" as TranslationKey, locale);
  const energy = Object.entries(MASTR_ENERGY_TYPE_LABELS).find(([, name]) => name === label)?.[0];
  return energy ? translate(`mastr.thematicEnergy_${energy}` as TranslationKey, locale) : label;
}
