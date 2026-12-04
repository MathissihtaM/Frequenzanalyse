/**
 * Countries of the per-plant pages. Per-unit generation is stored per bidding zone
 * (`zones/{zone}/generation/per_plant/…`, DE-LU flat); Italy, Norway and Sweden are
 * published per country only and live under their country code.
 */
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { plantDisplayName, readablePlantName } from "@/lib/plant-names";
import { zoneLabel } from "@/lib/zone-labels";

export const PLANT_DEFAULT_ZONE = "DE_LU";

export type PlantZone = { zone: string; units: number };

export function coercePlantZone(raw: string | null | undefined): string {
  const z = (raw ?? "").trim().toUpperCase();
  return /^[A-Z]{2}(_[A-Z0-9]{1,6})?$/.test(z) ? z : PLANT_DEFAULT_ZONE;
}

export function plantBlobPath(zone: string, path: string): string {
  return zone === PLANT_DEFAULT_ZONE ? path : `zones/${zone}/${path}`;
}

/** `&zone=…` suffix for per-plant links; empty for the default zone. */
export function plantZoneQuery(zone: string): string {
  return zone === PLANT_DEFAULT_ZONE ? "" : `&zone=${encodeURIComponent(zone)}`;
}

export function plantMetaUrl(zone: string): string {
  return zone === PLANT_DEFAULT_ZONE ? "/data/plant-meta.json" : `/data/plant-meta/${zone}.json`;
}

export function plantZoneLabel(zone: string, locale: SupportedLocale): string {
  if (/^[A-Z]{2}$/.test(zone)) {
    try {
      const name = new Intl.DisplayNames([toBcp47(locale)], { type: "region" }).of(zone);
      if (name && name !== zone) return name;
    } catch {
      /* fall through */
    }
  }
  return zoneLabel(zone, locale);
}

/** German unit names follow registry patterns ("Neurath F" → "Neurath, Block F"); others stay as published. */
export function plantLabel(zone: string, raw: string, site?: string | null): string {
  return zone === PLANT_DEFAULT_ZONE ? plantDisplayName(raw, site) : readablePlantName(raw);
}

let zonesPromise: Promise<PlantZone[]> | null = null;
/** Countries with published units (scripts/build-plant-meta.mjs → public/data/plant-zones.json). */
export function loadPlantZones(): Promise<PlantZone[]> {
  zonesPromise ??= fetch("/data/plant-zones.json")
    .then((r) => (r.ok ? (r.json() as Promise<{ zones?: PlantZone[] }>) : null))
    .then((d) => d?.zones ?? [])
    .catch(() => []);
  return zonesPromise;
}
