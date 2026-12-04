import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import { getCatalogByBlobPath, letterForIndex } from "@/lib/entsoe-catalog";
import { EXPLORER_MAX_SERIES, type ExplorerSeriesConfig } from "@/lib/explorer-types";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { catalogIdForZone, isCatalogEntryAvailableForZone } from "@/lib/catalog-zone";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/lib/i18n/locales";
import { localizeBlobTitle, localizeCatalogEntry } from "@/lib/i18n/catalog-labels";
import { localizedPageTitle } from "@/lib/i18n/translate-nav";
import { explorerColorAtIndex } from "@/lib/explorer-theme";
import {
  STATISTICS_NAV_BLOB_REQUIREMENTS,
  type StatisticsNavBlobRequirement,
} from "@/lib/statistics-nav-blob-requirements";
import { getStatisticsPageNavEntry } from "@/lib/statistics-sidebar-nav";
import type { SavedExplorationConfig } from "@/lib/user-data";

const STAT_IMPORT_STORAGE_PREFIX = "analytics-stat-import:";

function scalarBlobsForHref(href: string): string[] | null {
  const req: StatisticsNavBlobRequirement | undefined = STATISTICS_NAV_BLOB_REQUIREMENTS[href];
  if (!req || !("kind" in req) || req.kind !== "scalar" || !req.blobs?.length) return null;
  return req.blobs;
}

export function canOpenStatPageInAnalytics(href: string, zone: string = DEFAULT_ZONE): boolean {
  const blobs = scalarBlobsForHref(href);
  if (!blobs) return false;
  return blobs.some((path) => {
    const entry = getCatalogByBlobPath(path);
    return entry != null && isCatalogEntryAvailableForZone(entry, zone);
  });
}

export function buildAnalyticsUrlForStatPage(href: string, zone: string = DEFAULT_ZONE): string {
  return `/analytics?stat=${encodeURIComponent(href)}&zone=${encodeURIComponent(zone)}`;
}

function variableNameFromDataKey(dataKey: string, index: number): string {
  const sanitized = dataKey.replace(/[^a-zA-Z0-9_]/g, "_").replace(/^(\d)/, "_$1");
  if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(sanitized)) return sanitized;
  return letterForIndex(index);
}

export function explorerSeriesFromStatChartSeries(
  chartSeries: readonly MultiSeriesConfig[],
  zone: string = DEFAULT_ZONE,
  locale: SupportedLocale = DEFAULT_LOCALE,
): ExplorerSeriesConfig[] {
  const out: ExplorerSeriesConfig[] = [];
  for (let i = 0; i < chartSeries.length && out.length < EXPLORER_MAX_SERIES; i++) {
    const s = chartSeries[i]!;
    const catalog = getCatalogByBlobPath(s.path);
    if (!catalog || !isCatalogEntryAvailableForZone(catalog, zone)) continue;
    out.push({
      variableName: variableNameFromDataKey(s.dataKey, i),
      displayName: localizeBlobTitle(s.label.trim() || catalog.shortLabel, locale),
      color: s.color || explorerColorAtIndex(i),
      sourceFormula: "",
      sources: [{ catalogId: catalogIdForZone(catalog.id, zone), zone, pipeline: [] }],
    });
  }
  return out;
}

export function explorerSeriesFromStatHref(href: string, zone: string = DEFAULT_ZONE, locale: SupportedLocale = DEFAULT_LOCALE): ExplorerSeriesConfig[] {
  const blobs = scalarBlobsForHref(href);
  if (!blobs) return [];

  const out: ExplorerSeriesConfig[] = [];
  for (let i = 0; i < blobs.length && out.length < EXPLORER_MAX_SERIES; i++) {
    const catalog = getCatalogByBlobPath(blobs[i]!);
    if (!catalog || !isCatalogEntryAvailableForZone(catalog, zone)) continue;
    out.push({
      variableName: letterForIndex(i),
      displayName: localizeCatalogEntry({ ...catalog, zone }, locale).shortLabel,
      color: explorerColorAtIndex(i),
      sourceFormula: "",
      sources: [{ catalogId: catalogIdForZone(catalog.id, zone), zone, pipeline: [] }],
    });
  }
  return out;
}

export function statPageTitleForAnalytics(href: string, fallback: string, locale: SupportedLocale = DEFAULT_LOCALE, zone: string = DEFAULT_ZONE): string {
  return localizedPageTitle(href, getStatisticsPageNavEntry(href)?.label ?? fallback, locale, zone);
}

export function defaultExplorationConfigFromStatSeries(
  series: ExplorerSeriesConfig[],
): SavedExplorationConfig {
  return {
    series,
    chartType: "line",
    presetId: "30d",
    customStartStr: "",
    customEndStr: "",
    plotMode: "time",
    xyAxisX: "",
    xyAxisY: "",
    xyFitMode: "off",
    xyzAxisX: "",
    xyzAxisY: "",
    xyzAxisZ: "",
    xyzFitMode: "plane",
  };
}

export function writeStatImportToSession(href: string, series: ExplorerSeriesConfig[]): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(`${STAT_IMPORT_STORAGE_PREFIX}${href}`, JSON.stringify(series));
}

export function readStatImportFromSession(href: string): ExplorerSeriesConfig[] | null {
  if (typeof sessionStorage === "undefined") return null;
  const raw = sessionStorage.getItem(`${STAT_IMPORT_STORAGE_PREFIX}${href}`);
  if (!raw) return null;
  sessionStorage.removeItem(`${STAT_IMPORT_STORAGE_PREFIX}${href}`);
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed as ExplorerSeriesConfig[];
  } catch {
    return null;
  }
}

export function canOpenStatChartInAnalytics(chartSeries: readonly MultiSeriesConfig[], zone: string = DEFAULT_ZONE): boolean {
  return explorerSeriesFromStatChartSeries(chartSeries, zone).length > 0;
}
