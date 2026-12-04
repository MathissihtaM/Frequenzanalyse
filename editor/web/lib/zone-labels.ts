import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { getMessagesForLocale } from "@/lib/i18n/messages.generated";
import { lookupMessage } from "@/lib/i18n/translate";
import {
  DEFAULT_ZONE,
  SYNC_ZONE_CODES,
  ZONE_LABELS_DE,
  ZONE_LABELS_EN,
  ZONE_NEIGHBORS,
  ZONE_POINTS,
  type SyncZoneCode,
} from "@/lib/zone-registry.generated";

export { DEFAULT_ZONE, SYNC_ZONE_CODES, ZONE_NEIGHBORS, ZONE_POINTS, type SyncZoneCode };

// The legacy key mixed explicit choices with zones opened through map links.
export const ZONE_STORAGE_KEY = "power-monitor-zone-manual-v2";

export function isSyncZone(zone: string): zone is SyncZoneCode {
  return (SYNC_ZONE_CODES as readonly string[]).includes(zone);
}

export function normalizeZone(zone: string | null | undefined): SyncZoneCode {
  if (zone && isSyncZone(zone)) return zone;
  return DEFAULT_ZONE;
}

export function readStoredZone(): SyncZoneCode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ZONE_STORAGE_KEY);
    return raw && isSyncZone(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredZone(zone: SyncZoneCode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ZONE_STORAGE_KEY, zone);
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearStoredZone(): void {
  try { localStorage.removeItem(ZONE_STORAGE_KEY); } catch { /* private mode */ }
}

/** Display code for UI labels, e.g. DE_LU → DE-LU, IT_NORD → IT-NORD. */
export function formatZoneCode(zone: string, _locale?: SupportedLocale): string {
  return zone.replace(/_/g, "-");
}

/** Full localized zone name, e.g. „Österreich“ / „Austria“. */
export function zoneLabel(zone: string, locale: SupportedLocale): string {
  const localized = lookupMessage(getMessagesForLocale(locale), `zones.${zone}`);
  if (localized) return localized;
  const map = locale === "de" ? ZONE_LABELS_DE : ZONE_LABELS_EN;
  return map[zone] ?? zone.replace(/_/g, " ");
}

/** ASCII slug for variable identifiers, e.g. de_lu, at, it_nord. */
export function zoneSlug(zone: string): string {
  return zone.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "zone";
}

export type ZonePickerGroupId = "dach" | "nordics" | "other";

export const ZONE_PICKER_GROUP_ORDER: ZonePickerGroupId[] = ["dach", "nordics", "other"];

const NORDICS_ZONE_CODES = new Set<SyncZoneCode>([
  "DK_1",
  "DK_2",
  "EE",
  "FI",
  "LT",
  "LV",
  "NO_1",
  "NO_2",
  "NO_3",
  "NO_4",
  "NO_5",
  "SE_1",
  "SE_2",
  "SE_3",
  "SE_4",
]);

const DACH_ZONE_CODES = new Set<SyncZoneCode>([
  "AL",
  "AT",
  "BA",
  "BE",
  "BG",
  "CH",
  "CZ",
  "DE_LU",
  "FR",
  "HR",
  "HU",
  "LU",
  "ME",
  "MK",
  "NL",
  "PL",
  "RO",
  "RS",
  "SI",
  "SK",
  "XK",
]);

/** Gruppierung für den Statistik-Bidding-Zone-Picker. */
export function zonePickerGroup(zone: SyncZoneCode): ZonePickerGroupId {
  if (NORDICS_ZONE_CODES.has(zone)) return "nordics";
  if (DACH_ZONE_CODES.has(zone)) return "dach";
  return "other";
}

/** Zones sorted for picker: DE_LU first, then alphabetically by localized label. */
export function sortedSyncZones(locale: SupportedLocale): SyncZoneCode[] {
  const codes = [...SYNC_ZONE_CODES];
  codes.sort((a, b) => {
    if (a === DEFAULT_ZONE) return -1;
    if (b === DEFAULT_ZONE) return 1;
    return zoneLabel(a, locale).localeCompare(zoneLabel(b, locale), toBcp47(locale));
  });
  return codes;
}

/** Storage-relative prefix for non-DE_LU blobs (matches backend zone_storage_prefix). */
export function zoneBlobPrefix(zone: string): string {
  if (zone === DEFAULT_ZONE) return "";
  return `zones/${zone}/`;
}

/** Resolve logical blob path for API fetch (flat logical path + zone query param on API). */
export function resolveZoneBlobPath(logicalPath: string, zone: string): string {
  const clean = logicalPath.replace(/^\/+/, "");
  const prefix = zoneBlobPrefix(zone);
  return prefix ? `${prefix}${clean}` : clean;
}
