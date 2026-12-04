import "@/lib/i18n/ns/map";
/**
 * Curated ENTSO-E metrics for border-flows map choropleth coloring.
 * Only multi-zone scalar series (no DE_LU-only or per-neighbor paths).
 */

import { isDeLuOnlyBlobPath } from "@/lib/catalog-zone";
import type { EuropeZoneTotals } from "@/lib/physical-flows-aggregate";
import type { SyncZoneCode } from "@/lib/zone-labels";

export type MapMetricCategory = "flows" | "erzeugung" | "last" | "markt";

export type BorderFlowsMapMetric =
  | { kind: "none"; id: "none" }
  | {
      kind: "flows";
      id: "flows.exportTotal" | "flows.importTotal" | "flows.netTotal";
      labelKey: string;
      unit: "MW";
      category: "flows";
    }
  | {
      kind: "blob";
      id: string;
      blobPath: string;
      labelKey: string;
      unit: string;
      category: Exclude<MapMetricCategory, "flows">;
    };

/** Curated blob metrics — must pass `isDeLuOnlyBlobPath` filter. */
const BLOB_METRICS: Omit<Extract<BorderFlowsMapMetric, { kind: "blob" }>, "kind">[] = [
  {
    id: "gen.actual.total",
    blobPath: "generation/actual/total.json",
    labelKey: "map.bfmMetricGenTotal",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B16",
    blobPath: "generation/actual/B16.json",
    labelKey: "map.bfmMetricGenSolar",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B18",
    blobPath: "generation/actual/B18.json",
    labelKey: "map.bfmMetricGenWindOffshore",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B19",
    blobPath: "generation/actual/B19.json",
    labelKey: "map.bfmMetricGenWindOnshore",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B14",
    blobPath: "generation/actual/B14.json",
    labelKey: "map.bfmMetricGenNuclear",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B01",
    blobPath: "generation/actual/B01.json",
    labelKey: "map.bfmMetricGenBiomass",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.B04",
    blobPath: "generation/actual/B04.json",
    labelKey: "map.bfmMetricGenGas",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.forecast.total",
    blobPath: "generation/forecast/total_day_ahead.json",
    labelKey: "map.bfmMetricGenForecastTotal",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.forecast.solar",
    blobPath: "generation/forecast/solar_day_ahead.json",
    labelKey: "map.bfmMetricGenForecastSolar",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.forecast.windOn",
    blobPath: "generation/forecast/wind_onshore_day_ahead.json",
    labelKey: "map.bfmMetricGenForecastWindOn",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "gen.forecast.windOff",
    blobPath: "generation/forecast/wind_offshore_day_ahead.json",
    labelKey: "map.bfmMetricGenForecastWindOff",
    unit: "MW",
    category: "erzeugung",
  },
  {
    id: "load.actual",
    blobPath: "load/actual_total_load.json",
    labelKey: "map.bfmMetricLoadActual",
    unit: "MW",
    category: "last",
  },
  {
    id: "load.forecast",
    blobPath: "load/load_forecast_day_ahead.json",
    labelKey: "map.bfmMetricLoadForecast",
    unit: "MW",
    category: "last",
  },
  {
    id: "market.priceDa",
    blobPath: "market/prices/day_ahead.json",
    labelKey: "map.bfmMetricPriceDa",
    unit: "EUR/MWh",
    category: "markt",
  },
  {
    id: "market.netPosition",
    blobPath: "market/net_position_day_ahead.json",
    labelKey: "map.bfmMetricNetPosition",
    unit: "MW",
    category: "markt",
  },
];

const FLOW_METRICS: Extract<BorderFlowsMapMetric, { kind: "flows" }>[] = [
  {
    kind: "flows",
    id: "flows.exportTotal",
    labelKey: "map.bfmMetricFlowExport",
    unit: "MW",
    category: "flows",
  },
  {
    kind: "flows",
    id: "flows.importTotal",
    labelKey: "map.bfmMetricFlowImport",
    unit: "MW",
    category: "flows",
  },
  {
    kind: "flows",
    id: "flows.netTotal",
    labelKey: "map.bfmMetricFlowNet",
    unit: "MW",
    category: "flows",
  },
];

const NONE_METRIC: BorderFlowsMapMetric = { kind: "none", id: "none" };

export const BORDER_FLOWS_MAP_METRICS: BorderFlowsMapMetric[] = [
  NONE_METRIC,
  ...FLOW_METRICS,
  ...BLOB_METRICS.map((m) => ({ kind: "blob" as const, ...m })),
];

export const BORDER_FLOWS_MAP_METRIC_CATEGORIES: MapMetricCategory[] = [
  "flows",
  "erzeugung",
  "last",
  "markt",
];

export const BFM_CATEGORY_LABEL_KEYS: Record<MapMetricCategory, string> = {
  flows: "map.bfmCategoryFlows",
  erzeugung: "map.bfmCategoryErzeugung",
  last: "map.bfmCategoryLast",
  markt: "map.bfmCategoryMarkt",
};

export function borderFlowsMetricById(id: string): BorderFlowsMapMetric {
  return BORDER_FLOWS_MAP_METRICS.find((m) => m.id === id) ?? NONE_METRIC;
}

export function borderFlowsMetricByBlobPath(blobPath: string): BorderFlowsMapMetric {
  const found = BORDER_FLOWS_MAP_METRICS.find(
    (m) => m.kind === "blob" && m.blobPath === blobPath,
  );
  return found ?? NONE_METRIC;
}

/** Assert curated blob list excludes DE-only paths (for tests). */
export function assertCuratedMetricsMultiZone(): void {
  for (const m of BORDER_FLOWS_MAP_METRICS) {
    if (m.kind !== "blob") continue;
    if (isDeLuOnlyBlobPath(m.blobPath)) {
      throw new Error(`DE-only path in curated map metrics: ${m.blobPath}`);
    }
  }
}

export function deriveFlowMetricValues(
  zoneTotals: Partial<Record<SyncZoneCode, EuropeZoneTotals>>,
  metricId: "flows.exportTotal" | "flows.importTotal" | "flows.netTotal",
): Partial<Record<SyncZoneCode, number>> {
  const out: Partial<Record<SyncZoneCode, number>> = {};
  for (const [zone, totals] of Object.entries(zoneTotals)) {
    if (!totals) continue;
    const z = zone as SyncZoneCode;
    if (metricId === "flows.exportTotal") out[z] = totals.exportTotal;
    else if (metricId === "flows.importTotal") out[z] = totals.importTotal;
    else out[z] = totals.exportTotal - totals.importTotal;
  }
  return out;
}
