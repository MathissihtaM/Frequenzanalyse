import type { SyncZoneCode } from "@/lib/zone-labels";

/** Update an existing country deep link when the user overrides its country. */
export function zoneSelectionHref(currentHref: string, zone: SyncZoneCode | null): string | null {
  const url = new URL(currentHref);
  if (!url.searchParams.has("zone")) return null;
  const previousHref = `${url.pathname}${url.search}${url.hash}`;
  if (zone) url.searchParams.set("zone", zone);
  else url.searchParams.delete("zone");
  const nextHref = `${url.pathname}${url.search}${url.hash}`;
  return nextHref === previousHref ? null : nextHref;
}
