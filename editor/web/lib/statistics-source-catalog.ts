import { ENTSOE_CATALOG, catalogForZone, type CatalogEntry } from "@/lib/entsoe-catalog";
import { catalogIdForZone } from "@/lib/catalog-zone";
import { flattenStatisticsPages } from "@/lib/statistics-sidebar-nav";
import { STATISTICS_NAV_BLOB_REQUIREMENTS } from "@/lib/statistics-nav-blob-requirements";
import { hiddenStatisticsHrefsForZone } from "@/lib/statistics-zone-availability";
import { statisticsMultiDatasetHiddenHrefs } from "@/lib/statistics-single-dataset-policy";
import { ntcSeries, offeredCapacitySeries, physicalFlowsFrAtChSeries, scheduledExchangeSeries } from "@/lib/international-chart-series";
import type { ExplorerSeriesConfig } from "@/lib/explorer-types";

/** Reuse the actual chart definitions for pages whose paths are constructed dynamically. */
export function statisticsSourcePathsForPage(href: string, zone: string): string[] {
  const req = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
  if (req && "kind" in req && req.kind === "scalar") return req.blobs;
  switch (href) {
    case "/statistics/international/scheduled-imports": return scheduledExchangeSeries("import", "de", zone).map((s) => s.path);
    case "/statistics/international/scheduled-exports": return scheduledExchangeSeries("export", "de", zone).map((s) => s.path);
    case "/statistics/international/ntc-week-ahead": return ntcSeries("week_ahead", "de", zone).map((s) => s.path);
    case "/statistics/international/ntc-month-ahead": return ntcSeries("month_ahead", "de", zone).map((s) => s.path);
    case "/statistics/international/ntc-year-ahead": return ntcSeries("year_ahead", "de", zone).map((s) => s.path);
    case "/statistics/international/offered-capacity-intraday": return offeredCapacitySeries("intraday", "de", zone).map((s) => s.path);
    case "/statistics/international/border-flows": return physicalFlowsFrAtChSeries("de").map((s) => s.path);
    default: return [];
  }
}

/** Only data behind a visible statistics page may be newly selected in Analytics. */
export function statisticsSourceCatalog(zone: string, configuredHidden: ReadonlySet<string> = new Set()): CatalogEntry[] {
  const zoneHidden = hiddenStatisticsHrefsForZone(zone);
  const multiHidden = statisticsMultiDatasetHiddenHrefs(zone);
  const paths = new Set<string>();
  for (const page of flattenStatisticsPages()) {
    if (configuredHidden.has(page.href) || zoneHidden.has(page.href) || multiHidden.has(page.href)) continue;
    for (const path of statisticsSourcePathsForPage(page.href, zone)) paths.add(path);
  }
  return catalogForZone(ENTSOE_CATALOG, zone).filter((entry) => paths.has(entry.blobPath));
}

/** Reject an entire shortcut rather than silently dropping inputs from a calculation. */
export function seriesUseSelectableSources(series: readonly ExplorerSeriesConfig[], catalog: readonly CatalogEntry[]): boolean {
  const allowed = new Set(catalog.map((entry) => `${entry.id}@${entry.zone}`));
  return series.length > 0 && series.every((item) => item.sources.length > 0 && item.sources.every((source) =>
    allowed.has(`${catalogIdForZone(source.catalogId, source.zone)}@${source.zone}`),
  ));
}
