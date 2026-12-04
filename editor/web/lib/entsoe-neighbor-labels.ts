import "@/lib/i18n/ns/map";
import "@/lib/i18n/ns/statistics";
/** ENTSO-E border zones and neighbor display names for chart legends and statistics UI. */

import type { NeighborIso3 } from "@/figures/types";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { zoneLabel } from "@/lib/zone-labels";

const NEIGHBOR_NAME_KEYS: Record<NeighborIso3, TranslationKey> = {
  DNK: "map.neighborName_DNK",
  POL: "map.neighborName_POL",
  CZE: "map.neighborName_CZE",
  AUT: "map.neighborName_AUT",
  CHE: "map.neighborName_CHE",
  FRA: "map.neighborName_FRA",
  LUX: "map.neighborName_LUX",
  BEL: "map.neighborName_BEL",
  NLD: "map.neighborName_NLD",
};

export function entsoeZoneLabel(zone: string, locale: SupportedLocale = "de"): string {
  // Match the zone picker; older map copy includes inflected country names.
  return zoneLabel(zone, locale);
}

/** @deprecated Use {@link entsoeZoneLabel} with locale. */
export function entsoeZoneLabelDe(zone: string): string {
  return entsoeZoneLabel(zone, "de");
}

export function flowExportLabel(zone: string, locale: SupportedLocale = "de"): string {
  return translate("statistics.flowExport", locale, { zone: entsoeZoneLabel(zone, locale) });
}

export function flowImportLabel(zone: string, locale: SupportedLocale = "de"): string {
  return translate("statistics.flowImport", locale, { zone: entsoeZoneLabel(zone, locale) });
}

export function neighborDisplayName(neighbor: NeighborIso3, locale: SupportedLocale = "de"): string {
  return translate(NEIGHBOR_NAME_KEYS[neighbor], locale);
}

export const ENTSOE_NEIGHBOR_ZONES = [
  "AT",
  "BE",
  "CH",
  "CZ",
  "DK_1",
  "DK_2",
  "FR",
  "NL",
  "NO_2",
  "PL",
  "SE_4",
] as const;
