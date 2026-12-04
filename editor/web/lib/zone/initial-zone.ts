import { earlyVisitorCountry } from "@/lib/dashboard-snapshot";
import { DEFAULT_ZONE, isSyncZone, type SyncZoneCode } from "@/lib/zone-labels";
import countryDefaultZones from "./country-default-zones.json";

export type ZoneSelection = {
  zone: SyncZoneCode;
  source: "manual" | "link" | "automatic" | "fallback";
};

export function zoneForCountry(country: unknown): SyncZoneCode | null {
  if (typeof country !== "string") return null;
  const zone = (countryDefaultZones as Record<string, string>)[country.trim().toUpperCase()];
  return zone && isSyncZone(zone) ? zone : null;
}

let countryRequest: Promise<unknown> | undefined;

export function detectVisitorCountry(force = false): Promise<unknown> {
  if (!countryRequest && !force) {
    // The dashboard's inline script may already have asked (same request, same limit).
    const started = earlyVisitorCountry();
    if (started) countryRequest = started.catch(() => null);
  }
  if (!countryRequest || force) {
    // Firebase Hosting's country rewrite resolves this at the edge from the
    // request IP. No third-party geolocation service or GPS permission is used.
    countryRequest = fetch("/visitor-country.json", { cache: "no-store", signal: AbortSignal.timeout(2500) })
      .then(async (response) => response.ok ? (await response.json()).country : null)
      .catch(() => null);
  }
  return countryRequest;
}

export async function resolveInitialZone(
  urlZone: string | null,
  manualZone: SyncZoneCode | null,
  detectCountry: () => Promise<unknown> = detectVisitorCountry,
): Promise<ZoneSelection> {
  // Links affect the current view, but are never saved as a manual preference.
  if (urlZone && isSyncZone(urlZone)) return { zone: urlZone, source: "link" };
  if (manualZone) return { zone: manualZone, source: "manual" };
  const detected = zoneForCountry(await detectCountry().catch(() => null));
  return detected
    ? { zone: detected, source: "automatic" }
    : { zone: DEFAULT_ZONE, source: "fallback" };
}
