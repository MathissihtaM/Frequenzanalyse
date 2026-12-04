import type { BorderFlowsMapProps } from "../figures/BorderFlowsMap";
import { neighborsForZone, uniqueSyncBorderPairs } from "./physical-flows-aggregate";
import type { SyncZoneCode } from "./zone-labels";

import { SYNC_ZONE_CODES } from "./zone-registry.generated";
import history from "./border-flow-observed-peaks.json";
type Peak = { mw: number } | null;
const edges = history.edges as Record<string, { forward: Peak; reverse: Peak }>;
const peaks = history.zones as Record<string, { export: Peak; import: Peak }>;
/** Independent observed extrema: each attained separately, not a balanced simultaneous case. */
export function borderFlowMaximaFixture(
  mode: "europe" | "zone", focusZone: SyncZoneCode = "DE_LU", reverse = false,
  viewport = { w: 800, h: 800 },
): BorderFlowsMapProps {
  const pairs = uniqueSyncBorderPairs();
  const zones = [...SYNC_ZONE_CODES];
  const borders = pairs.flatMap(([a, b]) => {
    const row = edges[`${a}|${b}`];
    const value = (reverse ? row?.reverse : row?.forward)?.mw ?? 0;
    return value > 0 ? [{ a, b, exportAB: reverse ? 0 : value, importAB: reverse ? value : 0 }] : [];
  });
  const flows = neighborsForZone(focusZone).flatMap(counterpart => {
    const a = focusZone < counterpart ? focusZone : counterpart;
    const b = focusZone < counterpart ? counterpart : focusZone;
    const row = edges[`${a}|${b}`];
    const value = (reverse === (a === focusZone) ? row?.reverse : row?.forward)?.mw ?? 0;
    return value > 0 ? [{ counterpart, value }] : [];
  });
  const totals = (zone: string) => ({ exportTotal: peaks[zone]?.export?.mw ?? 0, importTotal: peaks[zone]?.import?.mw ?? 0 });
  return {
    mode, focusZone, layout: "fill", initialViewportSize: viewport,
    showFlows: true, showCenterBars: true,
    europeBorders: borders,
    zoneTotals: Object.fromEntries(zones.filter(zone => peaks[zone]).map(zone => [zone, totals(zone)])),
    centerBarTotals: peaks[focusZone] ? totals(focusZone) : undefined,
    exportFlows: reverse ? [] : flows,
    importFlows: reverse ? flows : [],
    metricConfig: { id: "synthetic", label: "Synthetische Preisfarben", unit: "EUR/MWh", palette: "blues" },
    zoneMetricValues: Object.fromEntries(zones.map((zone, i) => [zone, 50 + (i * 37) % 250])),
  };
}
