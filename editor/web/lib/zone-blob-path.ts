import { DEFAULT_ZONE, isSyncZone } from "@/lib/zone-labels";

/** Explicit zone paths also keep older upstream caches isolated by bidding zone. */
export function zoneBlobPath(path: string, zone?: string): string {
  if (path.startsWith("zones/") || !zone || zone === DEFAULT_ZONE) return path;
  if (!isSyncZone(zone)) throw new Error("invalid_zone");
  return `zones/${zone}/${path}`;
}
