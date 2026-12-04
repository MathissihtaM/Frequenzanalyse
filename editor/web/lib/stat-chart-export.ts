/** CSV/PNG-Export für Statistik-Liniencharts (MultiSeriesLineChart). */

export type StatChartExportHandle = {
  canExport: boolean;
  pngExporting: boolean;
  exportCsv: () => void;
  exportPng: () => Promise<void>;
  svgExporting?: boolean;
  exportSvg?: () => Promise<void>;
};

export function statChartExportFilenameBase(href: string, title?: string): string {
  const fromHref = href
    .replace(/^\/statistics\/?/, "")
    .replace(/\//g, "_")
    .replace(/[^a-z0-9_]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  if (fromHref) return fromHref;
  const fromTitle = (title ?? "statistik")
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return fromTitle || "statistik";
}

export function statChartExportFilename(base: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${base}_${stamp}`;
}
