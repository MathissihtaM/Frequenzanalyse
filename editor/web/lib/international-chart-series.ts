import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";

import {
  ENTSOE_NEIGHBOR_ZONES,
  entsoeZoneLabel,
  flowExportLabel,
  flowImportLabel,
} from "@/lib/entsoe-neighbor-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { isSyncZone, ZONE_NEIGHBORS } from "@/lib/zone-labels";

/** Neighbours of the selected zone; Germany's list when the zone is unknown. */
export function neighborZonesFor(zone?: string): readonly string[] {
  return zone && isSyncZone(zone) && ZONE_NEIGHBORS[zone]?.length ? ZONE_NEIGHBORS[zone] : ENTSOE_NEIGHBOR_ZONES;
}

const PALETTE = [
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#65a30d",
  "#059669",
  "#0891b2",
  "#0284c7",
  "#4f46e5",
  "#7c3aed",
  "#db2777",
  "#78716c",
];

export function scheduledExchangeSeries(
  direction: "import" | "export",
  locale: SupportedLocale = "de",
  zone?: string,
): MultiSeriesConfig[] {
  const imp = direction === "import";
  return neighborZonesFor(zone).map((z, i) => ({
    path: `international/scheduled_exchanges/${imp ? "import_from" : "export_to"}_${z}.json`,
    dataKey: `${imp ? "im" : "ex"}_${z}`,
    label: imp ? flowImportLabel(z, locale) : flowExportLabel(z, locale),
    color: PALETTE[i % PALETTE.length]!,
    yAxisId: "left",
  }));
}

export function ntcSeries(
  kind: "day_ahead" | "week_ahead" | "month_ahead" | "year_ahead",
  locale: SupportedLocale = "de",
  zone?: string,
): MultiSeriesConfig[] {
  return neighborZonesFor(zone).map((z, i) => ({
    path: `international/transfer_capacities/ntc_${kind}_${z}.json`,
    dataKey: `ntc_${z}`,
    label: entsoeZoneLabel(z, locale),
    color: PALETTE[i % PALETTE.length]!,
    yAxisId: "left",
  }));
}

export function offeredCapacitySeries(
  mode: "day_ahead" | "intraday",
  locale: SupportedLocale = "de",
  zone?: string,
): MultiSeriesConfig[] {
  return neighborZonesFor(zone).map((z, i) => ({
    path: `international/offered_capacity/${mode}_${z}.json`,
    dataKey: `oc_${z}`,
    label: entsoeZoneLabel(z, locale),
    color: PALETTE[i % PALETTE.length]!,
    yAxisId: "left",
  }));
}

/** Grenzflüsse FR / AT / CH (physikalisch). */
export function physicalFlowsFrAtChSeries(locale: SupportedLocale = "de"): MultiSeriesConfig[] {
  const zones = ["FR", "AT", "CH"] as const;
  const out: MultiSeriesConfig[] = [];
  const colors = ["#dc2626", "#f97316", "#4f46e5", "#818cf8", "#0891b2", "#22d3ee"];
  let i = 0;
  const keys: Record<string, { ex: string; im: string }> = {
    FR: { ex: "exFr", im: "imFr" },
    AT: { ex: "exAt", im: "imAt" },
    CH: { ex: "exCh", im: "imCh" },
  };
  for (const z of zones) {
    const k = keys[z]!;
    out.push({
      path: `international/physical_flows/export_to_${z}.json`,
      dataKey: k.ex,
      label: flowExportLabel(z, locale),
      color: colors[i++]!,
      yAxisId: "left",
    });
    out.push({
      path: `international/physical_flows/import_from_${z}.json`,
      dataKey: k.im,
      label: flowImportLabel(z, locale),
      color: colors[i++]!,
      yAxisId: "left",
    });
  }
  return out;
}
