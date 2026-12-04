import type { EuropeBorderPair } from "@/lib/physical-flows-aggregate";
import { ZONE_NEIGHBORS, type SyncZoneCode } from "@/lib/zone-labels";

/** The dashboard compares the selected bidding zone with its direct connections. */
export function dashboardNeighborMapScope(focusZone: SyncZoneCode, borders: EuropeBorderPair[]) {
  const zones = [...new Set([focusZone, ...ZONE_NEIGHBORS[focusZone]])];
  const neighbors = new Set(zones);
  return {
    zones,
    borders: borders.filter((border) =>
      (border.a === focusZone && neighbors.has(border.b)) ||
      (border.b === focusZone && neighbors.has(border.a)),
    ),
  };
}
