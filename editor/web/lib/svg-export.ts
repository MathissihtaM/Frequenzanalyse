/**
 * Client-seitiger Export von Recharts-SVGs als PNG sowie generischer CSV-Download —
 * ohne zusätzliche Abhängigkeit (kein html2canvas/dom-to-image).
 */

import {
  computeExportLayout,
  EXPORT_PADDING_DEFAULT,
} from "@/lib/svg-export-layout";
import { chartRasterSnapshots } from "@/lib/chart-vector-export";
export { chartExportBackground } from "@/lib/chart-background";

const INLINE_STYLE_PROPS = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "fill-opacity",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "color",
] as const;

const LEGEND_GAP_X_FALLBACK = 24;
const LEGEND_GAP_Y_FALLBACK = 8;
const LEGEND_DOT_GAP_FALLBACK = 8;
const BRANDING_INNER_GAP_FALLBACK = 8;
const BRANDING_LEGEND_GAP = 28;
/** Canvas-Export behält system-ui — nur Größen orientieren sich an der Live-UI. */
const FONT_FAMILY = "system-ui, -apple-system, Segoe UI, sans-serif";

export type ExportTypography = {
  legendFontSize: number;
  legendDotSize: number;
  legendDotGap: number;
  legendGapX: number;
  legendGapY: number;
  brandingFontSize: number;
  brandingLogoHeight: number;
  brandingInnerGap: number;
};

const DEFAULT_EXPORT_TYPOGRAPHY: ExportTypography = {
  legendFontSize: 12,
  legendDotSize: 8,
  legendDotGap: LEGEND_DOT_GAP_FALLBACK,
  legendGapX: LEGEND_GAP_X_FALLBACK,
  legendGapY: LEGEND_GAP_Y_FALLBACK,
  brandingFontSize: 12,
  brandingLogoHeight: 12,
  brandingInnerGap: BRANDING_INNER_GAP_FALLBACK,
};

function probeComputedPx(className: string, measure: (el: HTMLElement) => number, fallback: number): number {
  if (typeof document === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.className = className;
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;";
  document.body.appendChild(probe);
  const value = measure(probe);
  probe.remove();
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Liest Legenden-/Footer-Größen von der Live-UI (text-xs, size-2, gap-*). */
export function readExportTypography(container?: HTMLElement | null): ExportTypography {
  if (typeof document === "undefined") return DEFAULT_EXPORT_TYPOGRAPHY;

  const legendRoot = container?.querySelector<HTMLElement>("[data-chart-export-legend]");
  const legendBtn = legendRoot?.querySelector<HTMLElement>("button");
  const legendDot = legendRoot?.querySelector<HTMLElement>("[aria-hidden]");

  let legendFontSize = probeComputedPx(
    "text-xs",
    (el) => parseFloat(getComputedStyle(el).fontSize),
    DEFAULT_EXPORT_TYPOGRAPHY.legendFontSize,
  );
  let legendDotSize = probeComputedPx(
    "inline-block size-2 shrink-0 rounded-full",
    (el) => parseFloat(getComputedStyle(el).width),
    DEFAULT_EXPORT_TYPOGRAPHY.legendDotSize,
  );
  let legendDotGap = probeComputedPx(
    "flex items-center gap-2",
    (el) => parseFloat(getComputedStyle(el).gap) || parseFloat(getComputedStyle(el).columnGap),
    DEFAULT_EXPORT_TYPOGRAPHY.legendDotGap,
  );
  let legendGapX = LEGEND_GAP_X_FALLBACK;
  let legendGapY = LEGEND_GAP_Y_FALLBACK;

  if (legendBtn) {
    legendFontSize = parseFloat(getComputedStyle(legendBtn).fontSize) || legendFontSize;
    const btnGap = parseFloat(getComputedStyle(legendBtn).gap) || parseFloat(getComputedStyle(legendBtn).columnGap);
    if (Number.isFinite(btnGap) && btnGap > 0) legendDotGap = btnGap;
  }
  if (legendDot) {
    legendDotSize = parseFloat(getComputedStyle(legendDot).width) || legendDotSize;
  }
  if (legendRoot) {
    const rootStyle = getComputedStyle(legendRoot);
    const gx = parseFloat(rootStyle.columnGap) || parseFloat(rootStyle.gap);
    const gy = parseFloat(rootStyle.rowGap) || parseFloat(rootStyle.gap);
    if (Number.isFinite(gx) && gx > 0) legendGapX = gx;
    if (Number.isFinite(gy) && gy > 0) legendGapY = gy;
  }

  const brandingFontSize = legendFontSize;
  const brandingInnerGap = probeComputedPx(
    "flex items-center gap-2",
    (el) => parseFloat(getComputedStyle(el).gap) || parseFloat(getComputedStyle(el).columnGap),
    DEFAULT_EXPORT_TYPOGRAPHY.brandingInnerGap,
  );

  return {
    legendFontSize,
    legendDotSize,
    legendDotGap,
    legendGapX,
    legendGapY,
    brandingFontSize,
    brandingLogoHeight: legendFontSize,
    brandingInnerGap,
  };
}

export type SvgExportLegendItem = {
  key?: string;
  label: string;
  color: string;
};

export type SvgExportBranding = {
  logoUrl?: string;
  text?: string;
};

export type SvgExportOptions = {
  backgroundColor?: string;
  scale?: number;
  /** Gleichmäßiger Außenrand (oben/unten/links/rechts). */
  padding?: number;
  /** @deprecated — nutze `padding` */
  paddingLeft?: number;
  legendItems?: readonly SvgExportLegendItem[];
  hiddenLegendKeys?: ReadonlySet<string>;
  /** @deprecated — nutze `branding.text` */
  watermark?: string;
  branding?: SvgExportBranding;
  typography?: ExportTypography;
  /** Container mit `[data-chart-export-legend]` — liest Schriftgrößen von der Live-UI. */
  typographyContainer?: HTMLElement | null;
};

/** Übernimmt berechnete Styles (Tailwind-Klassen etc.) als `style`-Attribut — nötig, da das
 * exportierte SVG außerhalb des Stylesheet-Kontexts der Seite gerendert wird. */
function inlineComputedStylesRecursive(source: Element, target: Element) {
  const computed = window.getComputedStyle(source);
  const parts: string[] = [];
  for (const prop of INLINE_STYLE_PROPS) {
    const value = computed.getPropertyValue(prop);
    if (value) parts.push(`${prop}:${value}`);
  }
  if (parts.length > 0) {
    const existing = target.getAttribute("style") ?? "";
    target.setAttribute("style", existing ? `${existing};${parts.join(";")}` : parts.join(";"));
  }
  const sChildren = Array.from(source.children);
  const tChildren = Array.from(target.children);
  for (let i = 0; i < sChildren.length; i++) {
    const sc = sChildren[i];
    const tc = tChildren[i];
    if (sc && tc) inlineComputedStylesRecursive(sc, tc);
  }
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function parseRgb(color: string): [number, number, number] | null {
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isDarkBackground(backgroundColor: string): boolean {
  const rgb = parseRgb(backgroundColor);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

function resolveAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path, window.location.origin).href;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolveAssetUrl(src);
  });
}

type MeasuredLegendItem = {
  label: string;
  color: string;
  hidden: boolean;
  width: number;
};

function measureLegendItems(
  ctx: CanvasRenderingContext2D,
  items: readonly SvgExportLegendItem[],
  hiddenKeys: ReadonlySet<string>,
  typography: ExportTypography,
): MeasuredLegendItem[] {
  ctx.font = `${typography.legendFontSize}px ${FONT_FAMILY}`;
  return items.map((item) => {
    const textWidth = ctx.measureText(item.label).width;
    const width = typography.legendDotSize + typography.legendDotGap + textWidth;
    return {
      label: item.label,
      color: item.color,
      hidden: item.key ? hiddenKeys.has(item.key) : false,
      width,
    };
  });
}

function layoutLegendRows(
  items: MeasuredLegendItem[],
  maxWidth: number,
  legendGapX: number,
): MeasuredLegendItem[][] {
  const rows: MeasuredLegendItem[][] = [];
  let row: MeasuredLegendItem[] = [];
  let rowWidth = 0;
  for (const item of items) {
    const needed = row.length === 0 ? item.width : rowWidth + legendGapX + item.width;
    if (row.length > 0 && needed > maxWidth) {
      rows.push(row);
      row = [item];
      rowWidth = item.width;
    } else {
      row.push(item);
      rowWidth = needed;
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

function legendBlockHeight(rowCount: number, typography: ExportTypography): number {
  if (rowCount <= 0) return 0;
  return rowCount * (typography.legendFontSize + typography.legendGapY) - typography.legendGapY;
}

function measureBrandingWidth(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  text: string,
  typography: ExportTypography,
): number {
  let width = 0;
  if (logo && logo.naturalHeight > 0) {
    width += (logo.naturalWidth / logo.naturalHeight) * typography.brandingLogoHeight;
    if (text) width += typography.brandingInnerGap;
  }
  if (text) {
    ctx.font = `${typography.brandingFontSize}px ${FONT_FAMILY}`;
    width += ctx.measureText(text).width;
  }
  return width;
}

function drawLegendBlock(
  ctx: CanvasRenderingContext2D,
  rows: MeasuredLegendItem[][],
  regionX: number,
  regionWidth: number,
  startY: number,
  textColor: string,
  mutedColor: string,
  typography: ExportTypography,
): void {
  if (rows.length === 0) return;
  const dotRadius = typography.legendDotSize / 2;
  ctx.font = `${typography.legendFontSize}px ${FONT_FAMILY}`;
  let cy = startY + typography.legendFontSize / 2;
  for (const row of rows) {
    const rowWidth = row.reduce(
      (sum, item, i) => sum + item.width + (i > 0 ? typography.legendGapX : 0),
      0,
    );
    let cx = regionX + (regionWidth - rowWidth) / 2;
    for (const item of row) {
      ctx.beginPath();
      ctx.arc(cx + dotRadius, cy, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = item.hidden ? mutedColor : item.color;
      ctx.globalAlpha = item.hidden ? 0.45 : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = item.hidden ? mutedColor : textColor;
      ctx.globalAlpha = item.hidden ? 0.45 : 1;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(item.label, cx + typography.legendDotSize + typography.legendDotGap, cy);
      ctx.globalAlpha = 1;
      cx += item.width + typography.legendGapX;
    }
    cy += typography.legendFontSize + typography.legendGapY;
  }
}

function drawBrandingBlock(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  text: string,
  x: number,
  blockHeight: number,
  startY: number,
  mutedColor: string,
  typography: ExportTypography,
): void {
  if (!logo && !text) return;
  const centerY = startY + blockHeight / 2;
  let cursorX = x;

  if (logo && logo.naturalHeight > 0) {
    const logoWidth = (logo.naturalWidth / logo.naturalHeight) * typography.brandingLogoHeight;
    const logoY = centerY - typography.brandingLogoHeight / 2;
    ctx.drawImage(logo, cursorX, logoY, logoWidth, typography.brandingLogoHeight);
    cursorX += logoWidth + (text ? typography.brandingInnerGap : 0);
  }

  if (text) {
    ctx.font = `${typography.brandingFontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = mutedColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cursorX, centerY);
  }
}

/** Visible chart layers, including Canvas snapshots for the existing PNG pipeline. */
export function collectChartPlotSvgs(container: HTMLElement): SVGSVGElement[] {
  const plot = container.querySelector<HTMLElement>("[data-chart-export-plot]");
  const root = plot ?? container;
  const registered = chartRasterSnapshots(root);
  const snapshots = registered.length ? registered : Array.from(root.querySelectorAll<HTMLCanvasElement>("canvas[data-chart-canvas]")).map((canvas) => {
    const rect = canvas.getBoundingClientRect(); return { canvas, width: rect.width, height: rect.height };
  });
  if (snapshots.length > 0) {
    // A self-contained snapshot lets Canvas charts reuse the existing legend/branding
    // export pipeline. Explicit dimensions also work while this SVG is detached.
    return snapshots.flatMap(({ canvas, width, height }) => {
      const rect = { width, height };
      if (rect.width <= 0 || rect.height <= 0) return [];
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", String(rect.width));
      svg.setAttribute("height", String(rect.height));
      svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
      svg.setAttribute("data-chart-canvas-snapshot", "true");
      const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
      image.setAttribute("width", String(rect.width));
      image.setAttribute("height", String(rect.height));
      image.setAttribute("href", canvas.toDataURL("image/png"));
      svg.appendChild(image);
      return [svg];
    });
  }
  const all = Array.from(root.querySelectorAll("svg"));
  const usable = all.filter((s) => s.getBoundingClientRect().width > 0);
  if (usable.length === 0) return [];

  const surfaces = usable.filter((s) => s.classList.contains("recharts-surface"));
  const candidates = surfaces.length > 0 ? surfaces : usable;

  let maxArea = 0;
  let bestWidth = 0;
  let bestHeight = 0;
  for (const svg of candidates) {
    const rect = svg.getBoundingClientRect();
    const area = rect.width * rect.height;
    if (area > maxArea) {
      maxArea = area;
      bestWidth = rect.width;
      bestHeight = rect.height;
    }
  }

  const overlay = candidates.filter((svg) => {
    const rect = svg.getBoundingClientRect();
    return (
      Math.abs(rect.width - bestWidth) < 2 && Math.abs(rect.height - bestHeight) < 2
    );
  });

  return overlay.length > 0 ? overlay : [candidates[0]!];
}

function chartExportSize(svg: SVGSVGElement): { width: number; height: number } {
  if (svg.hasAttribute("data-chart-canvas-snapshot")) {
    return { width: Number(svg.getAttribute("width")) || 0, height: Number(svg.getAttribute("height")) || 0 };
  }
  return svg.getBoundingClientRect();
}

function resolveChartExportDimensions(svgs: SVGSVGElement[]): { width: number; height: number } {
  let width = 1;
  let height = 1;
  let maxArea = 0;
  for (const svg of svgs) {
    const rect = chartExportSize(svg);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const area = w * h;
    if (area > maxArea) {
      maxArea = area;
      width = w;
      height = h;
    }
  }
  return { width, height };
}

async function svgElementsToImages(
  svgs: SVGSVGElement[],
  width: number,
  height: number,
): Promise<(HTMLImageElement | null)[]> {
  return Promise.all(
    svgs.map(
      (svg) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const clone = svg.cloneNode(true) as SVGSVGElement;
          if (!svg.hasAttribute("data-chart-canvas-snapshot")) inlineComputedStylesRecursive(svg, clone);
          clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
          clone.setAttribute("width", String(width));
          clone.setAttribute("height", String(height));
          const svgString = new XMLSerializer().serializeToString(clone);
          const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
          };
          img.src = url;
        }),
    ),
  );
}

/**
 * Rendert ein oder mehrere (übereinanderliegende) SVGs einer Chart-Fläche als ein PNG.
 * Mehrere SVGs (z. B. Streudiagramm + Ausgleichslinie) werden an Position (0,0) übereinandergelegt.
 * Optional: HTML-Legende und Branding werden unter dem Diagramm mitgerendert.
 */
export async function exportSvgsAsPng(
  svgs: SVGSVGElement[],
  filename: string,
  opts?: SvgExportOptions,
): Promise<boolean> {
  const usable = svgs.filter((s) => chartExportSize(s).width > 0);
  if (usable.length === 0) return false;

  const scale = opts?.scale ?? 2;
  const backgroundColor = opts?.backgroundColor ?? "#ffffff";
  const padding = opts?.padding ?? opts?.paddingLeft ?? EXPORT_PADDING_DEFAULT;
  const { width: chartWidth, height: chartHeight } = resolveChartExportDimensions(usable);

  const legendItems = opts?.legendItems ?? [];
  const hiddenLegendKeys = opts?.hiddenLegendKeys ?? new Set<string>();
  const brandingText = (opts?.branding?.text ?? opts?.watermark ?? "").trim();
  const brandingLogoUrl = opts?.branding?.logoUrl?.trim() ?? "";
  const brandingLogo = brandingLogoUrl ? await loadImage(brandingLogoUrl) : null;
  const typography =
    opts?.typography ?? readExportTypography(opts?.typographyContainer ?? null);

  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (!measureCtx) return false;

  const brandingWidth = measureBrandingWidth(measureCtx, brandingLogo, brandingText, typography);
  const hasBranding = brandingWidth > 0;
  const hasLegend = legendItems.length > 0;

  const measured = hasLegend
    ? measureLegendItems(measureCtx, legendItems, hiddenLegendKeys, typography)
    : [];

  const layoutProbeWidth = padding + chartWidth + padding;
  const legendRegionWidth = Math.max(
    1,
    layoutProbeWidth -
      2 * padding -
      (hasBranding ? brandingWidth + BRANDING_LEGEND_GAP : 0),
  );
  const legendRows =
    measured.length > 0 ? layoutLegendRows(measured, legendRegionWidth, typography.legendGapX) : [];
  const legendHeight = legendBlockHeight(legendRows.length, typography);
  const brandingHeight = hasBranding ? typography.brandingLogoHeight : 0;
  const footerContentHeight = hasLegend || hasBranding ? Math.max(legendHeight, brandingHeight) : 0;

  const layout = computeExportLayout({
    chartWidth,
    chartHeight,
    padding,
    footerContentHeight,
  });
  const { totalWidth, totalHeight, chartX, chartY, footerStartY } = layout;
  const legendRegionX = padding;

  const images = await svgElementsToImages(usable, chartWidth, chartHeight);
  // A failed layer must not turn into a successful but blank/incomplete download.
  if (images.some((image) => image === null)) return false;

  const canvas = document.createElement("canvas");
  canvas.width = totalWidth * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.scale(scale, scale);
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  for (const img of images) {
    if (img) ctx.drawImage(img, chartX, chartY, chartWidth, chartHeight);
  }

  const dark = isDarkBackground(backgroundColor);
  const textColor = dark ? "#e5e5e5" : "#404040";
  const mutedColor = dark ? "#a3a3a3" : "#737373";

  if (footerContentHeight > 0) {
    if (legendRows.length > 0) {
      drawLegendBlock(
        ctx,
        legendRows,
        legendRegionX,
        legendRegionWidth,
        footerStartY,
        textColor,
        mutedColor,
        typography,
      );
    }
    if (hasBranding) {
      drawBrandingBlock(
        ctx,
        brandingLogo,
        brandingText,
        totalWidth - padding - brandingWidth,
        footerContentHeight,
        footerStartY,
        mutedColor,
        typography,
      );
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return false;
  triggerDownload(URL.createObjectURL(blob), filename);
  return true;
}

/** Escaped/quotet Zellen nach RFC 4180 (Semikolon-Trenner — passend für de-DE Excel). */
function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, header: string[], rows: (string | number | null)[][]) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(";"));
  const csv = lines.join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  triggerDownload(URL.createObjectURL(blob), filename);
}
