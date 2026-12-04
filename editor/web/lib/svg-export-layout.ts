/** Reine Layout-Berechnung für den PNG-Export (testbar ohne Browser-Canvas). */

export const EXPORT_PADDING_DEFAULT = 28;
export const FOOTER_GAP = 12;

export type ExportLayoutInput = {
  chartWidth: number;
  chartHeight: number;
  padding: number;
  footerContentHeight: number;
};

export type ExportLayout = {
  padding: number;
  totalWidth: number;
  totalHeight: number;
  chartX: number;
  chartY: number;
  chartWidth: number;
  chartHeight: number;
  footerStartY: number;
  footerContentHeight: number;
  footerBottomY: number;
};

export function computeExportLayout(input: ExportLayoutInput): ExportLayout {
  const { chartWidth, chartHeight, padding, footerContentHeight } = input;
  const footerBlockHeight = footerContentHeight > 0 ? FOOTER_GAP + footerContentHeight : 0;
  const footerStartY = padding + chartHeight + (footerContentHeight > 0 ? FOOTER_GAP : 0);
  const footerBottomY = footerStartY + footerContentHeight;

  return {
    padding,
    totalWidth: padding + chartWidth + padding,
    totalHeight: padding + chartHeight + footerBlockHeight + padding,
    chartX: padding,
    chartY: padding,
    chartWidth,
    chartHeight,
    footerStartY,
    footerContentHeight,
    footerBottomY,
  };
}

/** Prüft, ob der äußere Rand auf allen vier Seiten gleich groß ist. */
export function exportLayoutMargins(layout: ExportLayout): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  return {
    top: layout.chartY,
    left: layout.chartX,
    right: layout.totalWidth - layout.chartX - layout.chartWidth,
    bottom: layout.totalHeight - layout.footerBottomY,
  };
}

export function marginsAreEqual(
  margins: ReturnType<typeof exportLayoutMargins>,
  tolerancePx = 0,
): boolean {
  const values = [margins.top, margins.right, margins.bottom, margins.left];
  const min = Math.min(...values);
  const max = Math.max(...values);
  return max - min <= tolerancePx;
}
