"use client";
import "@/lib/i18n/ns/map";
import { useLocale } from "@/lib/i18n/locale-context";

import {
  computeMetricDomain,
  formatMetricValue,
  gradientStopsForPalette,
  paletteLabelForId,
} from "@/lib/border-flows-choropleth";
import type { BfmPaletteId } from "@/figures/border-flows-config";

type Props = {
  label: string;
  unit: string;
  values: Partial<Record<string, number>>;
  palette: BfmPaletteId;
  className?: string;
  variant?: "card" | "integrated";
};

export function BorderFlowsChoroplethLegend({
  label,
  unit,
  values,
  palette,
  className,
  variant = "card",
}: Props) {
  const { locale, t } = useLocale();
  const domain = computeMetricDomain(values);
  if (!domain) return null;

  const stops = gradientStopsForPalette(palette, 7);
  const gradient = `linear-gradient(to right, ${stops.join(", ")})`;
  const mid = (domain.min + domain.max) / 2;
  const paletteLabel = paletteLabelForId(palette, locale);
  const format = (value: number) => formatMetricValue(value, unit, locale);

  return (
    <div
      className={[
        variant === "card" ? "rounded-lg border border-neutral-200/80 bg-white/90 px-3 py-2.5 shadow-sm backdrop-blur-sm dark:border-neutral-700/80 dark:bg-neutral-950/90" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-flow-color-scale=""
      role="img"
      aria-label={t("map.bfmColorScaleAria", { label, palette: paletteLabel, min: format(domain.min), max: format(domain.max) })}
    >
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-neutral-800 dark:text-neutral-100">{label}</p>
        <p className="shrink-0 text-[10px] text-neutral-500 dark:text-neutral-400">{paletteLabel}</p>
      </div>
      <div
        className="mb-1 h-2.5 w-full min-w-[11rem] rounded-sm border border-neutral-200/60 dark:border-neutral-700/60"
        style={{ background: gradient }}
        aria-hidden
      />
      <div className="grid grid-cols-3 gap-1 text-[10px] text-neutral-600 dark:text-neutral-400">
        <span className="text-left">{format(domain.min)}</span>
        <span className="text-center">{format(mid)}</span>
        <span className="text-right">{format(domain.max)}</span>
      </div>
    </div>
  );
}
