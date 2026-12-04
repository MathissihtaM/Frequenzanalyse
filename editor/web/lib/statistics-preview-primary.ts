import "@/lib/i18n/ns/figures";
import "@/lib/i18n/ns/statisticsPages";
import previewPrimary from "@/lib/statistics-preview-primary.generated.json";

export type StatisticsPreviewPrimarySeries = {
  path: string;
  dataKey: string;
  labelKey: string;
  color?: string;
};

const BY_HREF = previewPrimary as Record<string, StatisticsPreviewPrimarySeries>;

export function getStatisticsPreviewPrimary(href: string): StatisticsPreviewPrimarySeries | null {
  return BY_HREF[href] ?? null;
}

export function isMultiSeriesPreviewPage(href: string): boolean {
  return BY_HREF[href] != null;
}
