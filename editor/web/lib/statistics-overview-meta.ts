import { getStatWidgetDefByHref } from "@/lib/dashboard-widgets";
import { getCatalogByBlobPath } from "@/lib/entsoe-catalog";
import {
  STATISTICS_NAV_BLOB_REQUIREMENTS,
  type StatisticsNavBlobRequirement,
} from "@/lib/statistics-nav-blob-requirements";
import { getStatisticsPreviewPrimary } from "@/lib/statistics-preview-primary";
import {
  flattenStatisticsSections,
  type StatisticsDashboardSection,
  type StatisticsFlatSection,
  type StatisticsPageNavEntry,
} from "@/lib/statistics-sidebar-nav";
import { SOLAR_PSR_COLOR } from "@/lib/generation-source-colors";

export type StatMetricSeriesRef = {
  path: string;
  dataKey: string;
  color: string;
};

export type StatMetricDef = {
  id: string;
  href: string;
  label: string;
  unit: string;
  section: StatisticsDashboardSection;
  series: StatMetricSeriesRef;
  /** Optional override für Sektions-Live-KPI-Label (z. B. „EE-Anteil“). */
  liveLabel?: string;
  /** i18n-Key oder Spezial-Prefix (`neighbor:`, `flow:export:`) für Multi-Serien-Vorschau. */
  valueLabelKey?: string;
  /** Total only at timestamps where every component is available. */
  sumPaths?: string[];
};

const INK = "#171717";
const MUTED = "#525252";
const GREEN = "#16a34a";
const BLUE = "#0284c7";
const AMBER = "#b45309";
const SUN = SOLAR_PSR_COLOR;
const RED = "#dc2626";

function scalarBlobPaths(href: string): string[] {
  const req = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
  if (!req || "probe" in req) return [];
  if (req.kind === "scalar") return req.blobs;
  return [];
}

function isPreviewMetricPage(href: string): boolean {
  const req = STATISTICS_NAV_BLOB_REQUIREMENTS[href] as StatisticsNavBlobRequirement | undefined;
  if (!req || !("kind" in req)) return false;
  if (req.kind === "outage" || req.kind === "index") return false;
  if (req.kind === "scalar" && req.blobs.length === 1) return true;
  return getStatisticsPreviewPrimary(href) != null;
}

function isScalarPage(href: string): boolean {
  return isPreviewMetricPage(href);
}

// Overview snapshots show unscaled source values. A detail chart's chosen axis
// label (for example GW) is not a reliable unit for those raw values.
const SOURCE_UNIT_OVERRIDES: Record<string, string> = {
  "market/balancing/reserve_prices_fcr.json": "€/MW/h",
  "market/balancing/activated_balancing_energy_prices.json": "€/MWh",
  "market/market_premium_monthly.json": "ct/kWh",
  "market/market_premium_annual.json": "ct/kWh",
  "generation/shares/traffic_light_signal.json": "",
  "market/gcc_traffic_light.json": "",
};

function unitFromWidgetOrPath(href: string, path: string): string {
  if (path in SOURCE_UNIT_OVERRIDES) return SOURCE_UNIT_OVERRIDES[path]!;
  if (path.includes("/negative_hours_")) return "h";
  const sourceUnit = getCatalogByBlobPath(path)?.unit;
  if (sourceUnit) return sourceUnit.replace(/^EUR(?=\/)/, "€");
  const w = getStatWidgetDefByHref(href);
  if (w?.rightAxisLabel && w.series[0]?.yAxisId === "right") return w.rightAxisLabel;
  if (w?.leftAxisLabel) return w.leftAxisLabel;
  if (path.includes("spot_price") || path.includes("rebap")) return "€/MWh";
  if (path === "market/intraday_continuous.json" || path.startsWith("market/prices/")) return "€/MWh";
  if (path.includes("imbalance")) return "MWh";
  if (path.includes("renewable_share") || path.includes("ee-anteil")) return "%";
  return "MW";
}

const HREF_SERIES_OVERRIDE: Record<string, { series: StatMetricSeriesRef; unit?: string }> = {
  "/statistics/generation/wind": {
    series: { path: "generation/actual/B19.json", dataKey: "onshore", color: GREEN }, unit: "MW",
  },
  "/statistics/generation/renewables-share-daily-average": {
    series: { path: "generation/shares/ren_share_daily_avg.json", dataKey: "ren", color: GREEN }, unit: "%",
  },
  "/statistics/market/rebap": {
    series: { path: "market/prices/rebap.json", dataKey: "rebapUnder", color: BLUE },
    unit: "€/MWh",
  },
  "/statistics/market/spot-price-ct-kwh": {
    series: { path: "market/prices/spot_price_ct_per_kwh.json", dataKey: "spot", color: SUN },
    unit: "ct/kWh",
  },
};

export function metricFromHref(
  href: string,
  label: string,
  section: StatisticsDashboardSection,
  seriesOverride?: StatMetricSeriesRef,
  liveLabel?: string,
): StatMetricDef | null {
  const override = HREF_SERIES_OVERRIDE[href];
  const previewPrimary = getStatisticsPreviewPrimary(href);
  const widget = getStatWidgetDefByHref(href);
  let series: StatMetricSeriesRef | null =
    seriesOverride ?? override?.series ?? null;
  const valueLabelKey: string | undefined = override ? undefined : previewPrimary?.labelKey;

  if (!series && previewPrimary) {
    series = {
      path: previewPrimary.path,
      dataKey: previewPrimary.dataKey,
      color: previewPrimary.color ?? INK,
    };
  }

  if (!series && widget?.series[0]) {
    const s = widget.series[0];
    series = { path: s.path, dataKey: s.dataKey, color: s.color ?? INK };
  }

  if (!series) {
    const blobs = scalarBlobPaths(href);
    if (blobs.length === 0) return null;
    const path = blobs[0]!;
    const dataKey = inferDataKey(path, href);
    series = { path, dataKey, color: INK };
  }

  return {
    id: href.replace(/\//g, "-").replace(/^-/, ""),
    href,
    label,
    unit: override?.unit ?? unitFromWidgetOrPath(href, series.path),
    section,
    series,
    liveLabel,
    valueLabelKey,
    ...(href === "/statistics/generation/wind" ? { sumPaths: ["generation/actual/B18.json", "generation/actual/B19.json"] } : {}),
  };
}

function inferDataKey(path: string, href: string): string {
  const widget = getStatWidgetDefByHref(href);
  if (widget?.series[0]) return widget.series[0].dataKey;
  if (path.includes("day_ahead")) return "price";
  if (path.includes("actual_total_load")) return "actual";
  if (path.includes("renewable_share")) return "renPct";
  if (path.includes("B16")) return "actual";
  if (path.includes("B19")) return "onshore";
  return "value";
}

/** Hero-KPIs für die Übersicht (querschnittlich). */
export const STATISTICS_HERO_METRICS: StatMetricDef[] = [
  metricFromHref(
    "/statistics/market/day-ahead-price",
    "Day-Ahead-Preis",
    "markt",
    { path: "market/prices/day_ahead.json", dataKey: "price", color: RED },
  )!,
  metricFromHref(
    "/statistics/generation/solar",
    "Solar — Ist",
    "erzeugung",
    { path: "generation/actual/B16.json", dataKey: "actual", color: SUN },
  )!,
  metricFromHref(
    "/statistics/consumption/actual-load",
    "Ist-Last",
    "last",
    { path: "load/actual_total_load.json", dataKey: "actual", color: BLUE },
  )!,
];

export const DASHBOARD_HERO_METRICS = STATISTICS_HERO_METRICS;

const SECTION_LIVE_HREF: Record<
  Exclude<StatisticsDashboardSection, "overview">,
  { href: string; liveKpiKey?: "eeAnteil" | "istLast" }
> = {
  markt: { href: "/statistics/market/day-ahead-price" },
  erzeugung: { href: "/statistics/generation/solar" },
  last: { href: "/statistics/consumption/actual-load", liveKpiKey: "istLast" },
  international: { href: "/statistics/international/transmission-outages" },
  netz: { href: "/statistics/grid/nrv-saldo" },
};

export const SECTION_LIVE_KPI_KEY: Partial<
  Record<Exclude<StatisticsDashboardSection, "overview">, "eeAnteil" | "istLast">
> = Object.fromEntries(
  Object.entries(SECTION_LIVE_HREF)
    .filter(([, cfg]) => cfg.liveKpiKey)
    .map(([id, cfg]) => [id, cfg.liveKpiKey!]),
) as Partial<Record<Exclude<StatisticsDashboardSection, "overview">, "eeAnteil" | "istLast">>;

export const HERO_METRIC_KEY_BY_HREF: Record<string, "dayAhead" | "solar" | "load"> = {
  "/statistics/market/day-ahead-price": "dayAhead",
  "/statistics/generation/solar": "solar",
  "/statistics/consumption/actual-load": "load",
};

const SECTION_FEATURED_HREFS: Partial<
  Record<Exclude<StatisticsDashboardSection, "overview">, string[]>
> = {
  markt: [
    "/statistics/market/day-ahead-price",
    "/statistics/market/neighbor-prices",
    "/statistics/market/rebap",
  ],
  erzeugung: [
    "/statistics/generation/solar",
    "/statistics/generation/wind",
    "/statistics/generation/solar-forecast-vs-actual",
    "/statistics/generation/wind-forecast-vs-actual",
  ],
  last: [
    "/statistics/consumption/actual-load",
    "/statistics/consumption/load-forecasts-all",
    "/statistics/consumption/load-forecasts-and-actual",
    "/statistics/consumption/grid-load",
  ],
  international: [
    "/statistics/international/border-flows",
    "/statistics/international/transmission-outages",
  ],
  netz: [
    "/statistics/grid/nrv-saldo",
    "/statistics/grid/activated-balancing-energy",
    "/statistics/grid/redispatch-volume",
  ],
};

/** Max. Kacheln pro Sektion auf der Hauptübersicht `/statistics`. */
export const PREVIEW_TILE_LIMIT = 4;

export type StatisticsSectionOverviewMeta = {
  section: StatisticsFlatSection;
  liveMetric: StatMetricDef | null;
  /** Alle skalaren Seiten der Sektion (Kachel mit Sparkline). */
  tileMetrics: StatMetricDef[];
  /** Teaser auf der Hauptübersicht (erste N aus tileMetrics). */
  previewTileMetrics: StatMetricDef[];
  /** Outage/Index o. Ä. — Kachel nur mit Link, ohne Plot. */
  linkOnlyPages: StatisticsPageNavEntry[];
};

export function isScalarStatisticsPage(href: string): boolean {
  return isScalarPage(href);
}

function scalarMetricsForSection(section: StatisticsFlatSection): StatMetricDef[] {
  const preferred = SECTION_FEATURED_HREFS[section.id as Exclude<StatisticsDashboardSection, "overview">] ?? [];
  const preferredSet = new Set(preferred);
  const byHref = new Map(section.pages.map((p) => [p.href, p]));
  const out: StatMetricDef[] = [];
  const seen = new Set<string>();

  const add = (page: StatisticsPageNavEntry) => {
    if (seen.has(page.href) || !isScalarPage(page.href)) return;
    const m = metricFromHref(page.href, page.label, section.id);
    if (!m) return;
    seen.add(page.href);
    out.push(m);
  };

  for (const href of preferred) {
    const page = byHref.get(href);
    if (page) add(page);
  }

  for (const page of section.pages) {
    if (preferredSet.has(page.href)) continue;
    add(page);
  }

  return out;
}

export function buildStatisticsOverviewMeta(
  sections: StatisticsFlatSection[] = flattenStatisticsSections(),
): StatisticsSectionOverviewMeta[] {
  return sections.map((section) => {
    const liveCfg = SECTION_LIVE_HREF[section.id as Exclude<StatisticsDashboardSection, "overview">];
    const livePage = section.pages.find((p) => p.href === liveCfg?.href);
    const liveMetric = livePage
      ? metricFromHref(livePage.href, livePage.label, section.id)
      : null;
    const tileMetrics = scalarMetricsForSection(section);
    const previewTileMetrics = tileMetrics.slice(0, PREVIEW_TILE_LIMIT);
    const linkOnlyPages = section.pages.filter((p) => !isScalarPage(p.href));
    return { section, liveMetric, tileMetrics, previewTileMetrics, linkOnlyPages };
  });
}

export function allOverviewMetrics(
  meta: StatisticsSectionOverviewMeta[],
  options?: { previewTiles?: boolean },
): StatMetricDef[] {
  const seen = new Set<string>();
  const out: StatMetricDef[] = [];

  const push = (m: StatMetricDef | null) => {
    if (!m || seen.has(m.id)) return;
    seen.add(m.id);
    out.push(m);
  };

  for (const m of STATISTICS_HERO_METRICS) push(m);

  for (const block of meta) {
    push(block.liveMetric);
    const tiles = options?.previewTiles ? block.previewTileMetrics : block.tileMetrics;
    for (const m of tiles) push(m);
  }
  return out;
}

export { GREEN, BLUE, AMBER, SUN, RED, INK, MUTED };
