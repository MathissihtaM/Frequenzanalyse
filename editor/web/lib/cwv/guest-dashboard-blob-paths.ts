import { getStatWidgetById } from "@/lib/dashboard-widgets";
import { DASHBOARD_HERO_METRICS } from "@/lib/statistics-overview-meta";
import { OVERVIEW_FETCH_LOOKBACK_MS } from "@/lib/statistics-overview-time";
import { ENTSOE_MAX_LOOKAHEAD_MS, MS_DAY } from "@/lib/time-units";

const GUEST_CHART_WIDGET_IDS = ["day-ahead-preis"] as const;

/** Only preload the hero and leading chart; lower widgets fetch near the viewport. */
export function collectGuestDashboardBlobPaths(): string[] {
  const paths = new Set<string>();

  for (const metric of DASHBOARD_HERO_METRICS) {
    paths.add(metric.series.path);
  }

  for (const id of GUEST_CHART_WIDGET_IDS) {
    const def = getStatWidgetById(id);
    if (!def) continue;
    for (const series of def.series) {
      paths.add(series.path);
    }
  }

  return [...paths].sort();
}

/** A superset of the eight-day hero window and the initial seven-day chart window. */
export function guestDashboardBlobRange(now = Date.now()): { from: string; to: string } {
  const minuteStart = Math.floor(now / 60_000) * 60_000;
  return {
    from: new Date(minuteStart - OVERVIEW_FETCH_LOOKBACK_MS).toISOString(),
    // Cover forecast lookahead, day rounding and children mounting a little later.
    to: new Date(minuteStart + ENTSOE_MAX_LOOKAHEAD_MS + MS_DAY + 5 * 60_000).toISOString(),
  };
}

export { GUEST_CHART_WIDGET_IDS };
