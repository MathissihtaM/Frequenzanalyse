import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { averageByQuarterHour, scalarPointsFromDoc } from "@/lib/hourly-merge";

export const DASHBOARD_DAY_AHEAD_PATH = "market/prices/day_ahead.json";

export type DashboardPricePoint = { t: number; price: number };

export type DashboardPriceSummary = {
  minimum: DashboardPricePoint;
  maximum: DashboardPricePoint;
  spread: number;
  observedIntervals: number;
};

/** The canonical DA blob uses EUR/MWh; old documents may omit the unit. */
function priceUnitScale(unit: unknown): number | null {
  if (unit == null || unit === "") return 1;
  if (typeof unit !== "string") return null;
  switch (unit.replace(/\s+/g, "").toLowerCase()) {
    case "eur/mwh":
    case "€/mwh":
      return 1;
    case "ct/kwh":
      return 10;
    case "eur/kwh":
    case "€/kwh":
      return 1000;
    default:
      return null;
  }
}

/** Same UTC quarter-hour intervals as the dashboard DA chart, normalised to EUR/MWh. */
export function dashboardPricePointsFromDoc(doc: EntsoeScalarSeriesDoc): DashboardPricePoint[] {
  const scale = priceUnitScale(doc.unit);
  if (scale == null) return [];
  return [...averageByQuarterHour(scalarPointsFromDoc(doc).map((point) => ({ ...point, v: point.v * scale })))]
    .map(([t, price]) => ({ t, price }))
    .filter((point) => Number.isFinite(point.price))
    .sort((a, b) => a.t - b.t);
}

/** Call with the chart's filtered points so every card describes the same window. */
export function summarizeDashboardPrices(points: DashboardPricePoint[]): DashboardPriceSummary | null {
  const valid = points.filter((point) => Number.isFinite(point.t) && Number.isFinite(point.price));
  if (valid.length === 0) return null;
  let minimum = valid[0]!;
  let maximum = minimum;
  for (const point of valid) {
    if (point.price < minimum.price || (point.price === minimum.price && point.t < minimum.t)) minimum = point;
    if (point.price > maximum.price || (point.price === maximum.price && point.t < maximum.t)) maximum = point;
  }
  return { minimum, maximum, spread: maximum.price - minimum.price, observedIntervals: valid.length };
}
