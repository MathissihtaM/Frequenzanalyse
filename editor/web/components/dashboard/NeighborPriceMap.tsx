"use client";

import { useMemo } from "react";
import { BorderFlowsMap } from "@/figures/BorderFlowsMap";
import { BFM_DEFAULT_PALETTE } from "@/figures/border-flows-config";
import { colorForMetric, computeMetricDomain } from "@/lib/border-flows-choropleth";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { useTranslations } from "@/lib/i18n/locale-context";
import { isSyncZone, type SyncZoneCode } from "@/lib/zone-labels";

/** Keep the comparison bars on exactly the same price scale as the map. */
export function priceRampColor(price: number, prices: readonly number[]): string {
  const domain = computeMetricDomain(Object.fromEntries(prices.map((value, i) => [i, value])));
  return domain ? colorForMetric(price, domain, BFM_DEFAULT_PALETTE) : "var(--bg-pill)";
}

export type NeighborFlow = { zone: string; /** MW, positive = export from the selected zone */ netMw: number };

/** Same country detail renderer as Europe-Flows, with persistent dashboard flow values. */
export default function NeighborPriceMap({ rows, own, flows }: {
  rows: { zone: string; price: number }[];
  own: string;
  flows: NeighborFlow[] | null;
  locale: SupportedLocale;
}) {
  const t = useTranslations();
  const values = useMemo(() => Object.fromEntries(rows.map(row => [row.zone, row.price])), [rows]);
  const directional = useMemo(() => {
    const valid = (flows ?? []).filter(flow => isSyncZone(flow.zone) && Number.isFinite(flow.netMw));
    const toBorder = (flow: NeighborFlow) => ({ counterpart: flow.zone as SyncZoneCode, value: Math.abs(flow.netMw) });
    return { exports: valid.filter(flow => flow.netMw > 0).map(toBorder), imports: valid.filter(flow => flow.netMw < 0).map(toBorder) };
  }, [flows]);
  if (!isSyncZone(own)) return null;
  return (
    <div style={{ height: 360, position: "relative", overflow: "hidden", borderRadius: 8 }}>
      <BorderFlowsMap
        mode="zone"
        focusZone={own}
        exportFlows={directional.exports}
        importFlows={directional.imports}
        showCenterBars={false}
        showFlowValues
        zoneMetricValues={values}
        metricConfig={{ id: "market.priceDa", label: t("dashboard.ovNeighborsTitle"), unit: "€/MWh", palette: BFM_DEFAULT_PALETTE }}
        legendPlacement="external"
        layout="fill"
        initialViewportSize={{ w: 420, h: 360 }}
      />
    </div>
  );
}
