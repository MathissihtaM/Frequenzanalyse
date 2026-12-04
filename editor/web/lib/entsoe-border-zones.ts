/** ENTSO-E Grenzzonen-Codes für DE-LU (Transferkapazität, Offered Capacity, …). */
export const ENTSO_BORDER_ZONES = [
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

export type EntsoBorderZone = (typeof ENTSO_BORDER_ZONES)[number];

export function entsoZoneToUrlSegment(zone: EntsoBorderZone): string {
  return zone.toLowerCase();
}

export function entsoZoneFromUrlSegment(segment: string): EntsoBorderZone | null {
  const s = segment.trim().toLowerCase();
  const map: Record<string, EntsoBorderZone> = {
    at: "AT",
    be: "BE",
    ch: "CH",
    cz: "CZ",
    dk_1: "DK_1",
    dk_2: "DK_2",
    fr: "FR",
    nl: "NL",
    no_2: "NO_2",
    pl: "PL",
    se_4: "SE_4",
  };
  return map[s] ?? null;
}
