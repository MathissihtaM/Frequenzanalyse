import { SYNC_ZONE_CODES } from "./zone-registry.generated";
import type { SyncZoneCode } from "./zone-labels";

/** Luxembourg belongs to the combined DE-LU bidding zone, never a separate pair. */
export const FLOW_BAR_ZONE_CODES = SYNC_ZONE_CODES.filter(zone => zone !== "LU");

/** Approved land positions in the large peripheral zones; other zones use their center. */
export const PERIPHERAL_FLOW_BAR_ANCHORS: Partial<Record<SyncZoneCode, [number, number]>> = {
  NO_1: [10.709014, 61.134077], NO_2: [7.392142, 58.91217],
  NO_3: [9.605119, 63.409367], NO_4: [23.522157, 70.155395], NO_5: [7.173021, 60.773968],
  SE_1: [20.037538, 66.881747], SE_2: [17.018291, 64.153628],
  SE_3: [15.09669, 59.919664], SE_4: [13.991458, 56.55072],
  FI: [26.400406, 62.663772], GB: [-1.536866, 52.65791], UA: [32.129884, 49.387131],
};

/** Small inward correction within central Montenegro so both outlines fit on land. */
export const CENTRAL_FLOW_BAR_ANCHOR_ADJUSTMENTS: Partial<Record<SyncZoneCode, [number, number]>> = {
  ME: [19.126533, 42.798668],
};
