import "@/lib/i18n/ns/dashboard";
import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import type { CatalogEntry } from "@/lib/entsoe-catalog";
import { isDeLuOnlyBlobPath } from "@/lib/catalog-zone";
import { localizeBlobTitle } from "@/lib/i18n/catalog-labels";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import { isStatisticsHrefAvailableForZone, hiddenStatisticsHrefsForZone } from "@/lib/statistics-zone-availability";
import { statisticsMultiDatasetHiddenHrefs } from "@/lib/statistics-single-dataset-policy";
import type { StatisticsPageNavEntry } from "@/lib/statistics-sidebar-nav";
import { DEFAULT_ZONE, resolveZoneBlobPath, zoneLabel, ZONE_NEIGHBORS } from "@/lib/zone-labels";
import { statisticsDisplayName } from "@/lib/statistics-display-names";

/**
 * Katalog vorgefertigter Statistik-Widgets, die in das persönliche
 * Dashboard aufgenommen werden können. Jede Eintragung verweist auf eine
 * existierende Statistikseite und definiert die Serien für ein
 * Mini-Diagramm.
 */
export type StatWidgetDef = {
  id: string;
  title: string;
  /** Verlinkung zur vollständigen Statistik-Seite. */
  href: string;
  /** Gruppierung in der Dashboard-Auswahl (wie Analytics-Datenquellen). */
  category: CatalogEntry["category"];
  series: MultiSeriesConfig[];
  leftAxisLabel?: string;
  rightAxisLabel?: string;
};

const STAT_WIDGET_BY_HREF = new Map<string, StatWidgetDef>();

/** Shared public/new-account defaults; saved dashboards keep their own arrangement. */
export const DEFAULT_DASHBOARD_STAT_IDS = [
  "day-ahead-preis", "solar", "wind", "verbrauch",
  "net-position", "nachbar-da-mittel",
] as const;

const NEIGHBOR_PRICE_COLORS = [
  "#ef4444", "#f59e0b", "#10b981", "#06b6d4", "#3b82f6", "#8b5cf6",
  "#ec4899", "#84cc16", "#f97316", "#14b8a6", "#a78bfa",
];

function neighborPriceSeries(locale: SupportedLocale): MultiSeriesConfig[] {
  return ZONE_NEIGHBORS[DEFAULT_ZONE].map((zone, index) => ({
    path: resolveZoneBlobPath("market/prices/day_ahead.json", zone),
    dataKey: `price_${zone}`,
    label: zoneLabel(zone, locale),
    color: NEIGHBOR_PRICE_COLORS[index % NEIGHBOR_PRICE_COLORS.length],
    yAxisId: "left",
  }));
}

export const DASHBOARD_STAT_WIDGETS: StatWidgetDef[] = [
  {
    id: "solar",
    title: "Solar (Ist)",
    href: "/statistics/generation/solar",
    category: "erzeugung",
    series: [
      {
        path: "generation/actual/B16.json",
        dataKey: "actual",
        label: "Solar (Ist)",
        color: "#ca8a04",
        yAxisId: "left",
      },
    ],
  },
  {
    id: "wind",
    title: "Wind (Ist Onshore + Offshore)",
    href: "/statistics/generation/wind",
    category: "erzeugung",
    series: [
      {
        path: "generation/actual/B19.json",
        dataKey: "onshore",
        label: "Wind Onshore (Ist)",
        color: "#15803d",
        yAxisId: "left",
      },
      {
        path: "generation/actual/B18.json",
        dataKey: "offshore",
        label: "Wind Offshore (Ist)",
        color: "#0369a1",
        yAxisId: "left",
      },
    ],
  },
  {
    id: "verbrauch",
    title: "Last — Prognosen und Ist",
    href: "/statistics/consumption/load-forecasts-and-actual",
    category: "last",
    series: [
      {
        path: "load/load_forecast_day_ahead.json",
        dataKey: "forecastDA",
        label: "Prognose DA",
        color: "#6366f1",
        yAxisId: "left",
      },
      {
        path: "load/load_forecast_week_ahead.json",
        dataKey: "forecastW",
        label: "Prognose Woche",
        color: "#94a3b8",
        yAxisId: "left",
      },
      {
        path: "load/actual_total_load.json",
        dataKey: "actual",
        label: "Ist-Last",
        color: "#15803d",
        yAxisId: "left",
      },
    ],
  },
  {
    id: "net-position",
    title: "Netto-Position Day-Ahead",
    href: "/statistics/market/net-position",
    category: "markt",
    series: [
      {
        path: "market/net_position_day_ahead.json",
        dataKey: "netPos",
        label: "Netto-Position",
        color: "#059669",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "MW",
  },
  {
    id: "battery-storage",
    title: "Batteriespeicher (installiert)",
    href: "/statistics/generation/battery-storage",
    category: "erzeugung",
    series: [
      {
        path: "generation/installed_power/battery_storage_power.json",
        dataKey: "powerMw",
        label: "Batteriespeicher MW",
        color: "#8b5cf6",
        yAxisId: "left",
      },
    ],
  },
  {
    id: "nrv-saldo",
    title: "NRV-Saldo",
    href: "/statistics/grid/nrv-saldo",
    category: "netz",
    series: [
      {
        path: "grid/nrv_saldo_minutely.json",
        dataKey: "nrv",
        label: "NRV-Saldo",
        color: "#0369a1",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "MW",
  },
  {
    id: "day-ahead-preis",
    title: "Day-Ahead-Preis",
    href: "/statistics/market/day-ahead-price",
    category: "markt",
    series: [
      {
        path: "market/prices/day_ahead.json",
        dataKey: "price",
        label: "DA-Preis",
        color: "#dc2626",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "€/MWh",
  },
  {
    id: "ist-last",
    title: "Ist-Last",
    href: "/statistics/consumption/actual-load",
    category: "last",
    series: [
      {
        path: "load/actual_total_load.json",
        dataKey: "actual",
        label: "Last",
        color: "#15803d",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "MW",
  },
  {
    // Keep the saved widget ID while replacing its former average series.
    id: "nachbar-da-mittel",
    title: "Day-Ahead Nachbarländer",
    href: "/statistics/market/neighbor-prices",
    category: "markt",
    series: neighborPriceSeries(DEFAULT_LOCALE),
    leftAxisLabel: "€/MWh",
  },
  {
    id: "ee-anteil",
    title: "EE-Anteil",
    href: "/statistics/generation/renewables-share-daily-average",
    category: "erzeugung",
    series: [
      {
        path: "generation/shares/ren_share_daily_avg.json",
        dataKey: "renPct",
        label: "EE-Anteil",
        color: "#059669",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "%",
  },
  {
    id: "rebap",
    title: "reBAP",
    href: "/statistics/market/rebap",
    category: "markt",
    series: [
      {
        path: "market/prices/rebap.json",
        dataKey: "rebapUnder",
        label: "reBAP unterdeckt",
        color: "#0284c7",
        yAxisId: "left",
      },
      {
        path: "market/prices/rebap_over.json",
        dataKey: "rebapOver",
        label: "reBAP überdeckt",
        color: "#c2410c",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "€/MWh",
  },
  {
    id: "redispatch-volumen",
    title: "Redispatch-Volumen",
    href: "/statistics/grid/redispatch-volume",
    category: "netz",
    series: [
      {
        path: "grid/redispatch/events_energy_mwh.json",
        dataKey: "vol",
        label: "Redispatch",
        color: "#92400e",
        yAxisId: "left",
      },
    ],
    leftAxisLabel: "MWh",
  },
];

for (const w of DASHBOARD_STAT_WIDGETS) {
  STAT_WIDGET_BY_HREF.set(w.href, w);
}

export function getStatWidgetDefByHref(href: string): StatWidgetDef | undefined {
  return STAT_WIDGET_BY_HREF.get(href);
}

/** Zweite Zeile in der Dashboard-Kachelauswahl (Serienlabels). */
export function statWidgetPickerSubtitle(def: StatWidgetDef, locale: SupportedLocale = DEFAULT_LOCALE): string {
  if (def.id === "nachbar-da-mittel") return neighborPriceSeries(locale).map((s) => s.label).join(" · ");
  return def.series.map((s) => localizeBlobTitle(statisticsDisplayName(s.path, s.label), locale)).join(" · ");
}

/** Kurzes Einheit-/Achsen-Badge wie beim ENTSO-E-Katalog. */
export function statWidgetPickerUnitBadge(def: StatWidgetDef, locale: SupportedLocale = DEFAULT_LOCALE): string {
  if (def.rightAxisLabel) {
    const left = def.leftAxisLabel ?? "";
    return [left, def.rightAxisLabel].filter(Boolean).join(" · ");
  }
  return def.leftAxisLabel ?? translate("dashboard.statisticsBadge", locale);
}

export function getStatWidgetById(id: string): StatWidgetDef | undefined {
  return DASHBOARD_STAT_WIDGETS.find((w) => w.id === id);
}

export function defaultDashboardStatWidgets(zone: string): StatWidgetDef[] {
  return DEFAULT_DASHBOARD_STAT_IDS
    .map(getStatWidgetById)
    .filter((def): def is StatWidgetDef => !!def && isDashboardStatAvailableForZone(def.href, zone));
}

/** Existing widgets follow the active dashboard country rather than storing a second country. */
export function isDashboardStatAvailableForZone(href: string, zone: string): boolean {
  if (!isStatisticsHrefAvailableForZone(href, zone)) return false;
  const def = getStatWidgetDefByHref(href);
  return zone === DEFAULT_ZONE || !def?.series.some((series) => isDeLuOnlyBlobPath(series.path));
}

/** Keep the picker in sync with the statistics sidebar and its data-availability policy. */
export function dashboardStatPagesForZone(
  entries: readonly StatisticsPageNavEntry[],
  zone: string,
  hidden: ReadonlySet<string> = new Set(),
): StatisticsPageNavEntry[] {
  const zoneHidden = hiddenStatisticsHrefsForZone(zone);
  const multiHidden = statisticsMultiDatasetHiddenHrefs(zone);
  return entries.filter((entry) => !hidden.has(entry.href) && !zoneHidden.has(entry.href)
    && !multiHidden.has(entry.href) && isDashboardStatAvailableForZone(entry.href, zone));
}

export function localizedDashboardStatWidget(def: StatWidgetDef, locale: SupportedLocale, zone: string): StatWidgetDef {
  return {
    ...def,
    title: localizedStatPage(def.href, locale, zone).title,
    series: def.id === "nachbar-da-mittel"
      ? neighborPriceSeries(locale)
      : def.series.map((series) => ({ ...series, label: localizeBlobTitle(statisticsDisplayName(series.path, series.label), locale) })),
  };
}

export function dashboardStatisticsHref(href: string, zone: string): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("zone", zone);
  return `${path}?${params.toString()}`;
}
