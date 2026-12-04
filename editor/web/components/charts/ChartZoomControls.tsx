"use client";

import { useLocale } from "@/lib/i18n/locale-context";
import { chartInteractionLabels } from "@/lib/chart-interaction-labels";
import type { ChartZoomAction } from "@/lib/chart-zoom";

/** Shared chrome, independent of the drawing engine. */
export default function ChartZoomControls({ onAction, hint = true }: {
  onAction: (action: ChartZoomAction) => void;
  hint?: boolean;
}) {
  const { locale } = useLocale();
  const labels = chartInteractionLabels(locale);
  return <div data-chart-zoom-controls className="mb-1 flex shrink-0 items-center justify-end gap-1 text-[10px] text-[var(--fg-subtle)]">
    {hint && <span className="mr-auto hidden sm:inline">{labels.hint}</span>}
    {([["in", "+", labels.zoomIn], ["out", "−", labels.zoomOut], ["reset", "↺", labels.resetZoom]] as const).map(([action, symbol, label]) =>
      <button key={action} type="button" data-chart-action={action} data-chart-zoom={action} title={label} aria-label={label}
        className="size-7 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)]" onClick={() => onAction(action)}>{symbol}</button>)}
  </div>;
}
