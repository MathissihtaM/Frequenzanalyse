import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";

import { getPsrColor } from "@/lib/generation-source-colors";
import { PSR_ORDER, psrLabel } from "@/lib/psr-labels-de";

/** Serien für „Installierte Kapazität“ (ENTSO-E je Erzeugungsart). */
export function installedCapacityChartSeries(): MultiSeriesConfig[] {
  return PSR_ORDER.map((psr) => ({
    path: `generation/installed_capacity/${psr}.json`,
    dataKey: `cap_${psr}`,
    label: psrLabel(psr),
    color: getPsrColor(psr),
    yAxisId: "left",
  }));
}
