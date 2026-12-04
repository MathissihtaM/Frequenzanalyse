import "@/lib/i18n/ns/map";
import { translate } from "@/lib/i18n/translate";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { formatDecimal } from "@/lib/i18n/format";
import { colorsFromPaletteForCount } from "@/lib/thematic-maps/palettes";
import { interpolateHexColor, PALETTES } from "@/lib/thematic-maps/palettes";
import type { BfmPaletteId } from "@/figures/border-flows-config";

export type MetricColorDomain = { min: number; max: number };

export function computeMetricDomain(
  values: Partial<Record<string, number>>,
): MetricColorDomain | null {
  const nums = Object.values(values).filter((v): v is number => Number.isFinite(v));
  if (!nums.length) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) return { min, max: min + 1e-6 };
  return { min, max };
}

function paletteEndpoints(paletteId: BfmPaletteId): [string, string] {
  const palette = PALETTES[paletteId] ?? PALETTES.blues!;
  return [palette[0]!, palette[palette.length - 1]!];
}

export function colorForMetric(
  value: number,
  domain: MetricColorDomain,
  paletteId: BfmPaletteId,
): string {
  const [low, high] = paletteEndpoints(paletteId);
  const span = domain.max - domain.min;
  const t = span > 0 ? (value - domain.min) / span : 0.5;
  const clamped = Math.max(0, Math.min(1, t));
  return interpolateHexColor(low, high, clamped);
}

/** Lighten a hex color for hover highlight. */
export function lightenMetricColor(hex: string, amount = 0.12): string {
  return interpolateHexColor(hex, "#ffffff", amount);
}

export function gradientStopsForPalette(paletteId: BfmPaletteId, steps = 5): string[] {
  return colorsFromPaletteForCount(paletteId, steps);
}

export function paletteLabelForId(paletteId: BfmPaletteId, locale: SupportedLocale = getClientLocale()): string {
  const labels: Record<BfmPaletteId, string> = {
    viridis: "Viridis",
    ylorrd: translate("map.bfmPaletteYellowRed", locale),
    blues: translate("map.bfmPaletteBlue", locale),
    greens: translate("map.bfmPaletteGreen", locale),
  };
  return labels[paletteId] ?? paletteId;
}

export function formatMetricValue(value: number, unit: string, locale: SupportedLocale = getClientLocale()): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 10_000 ? 0 : abs >= 1000 ? 0 : abs >= 10 ? 1 : 2;
  return `${formatDecimal(value, digits, locale)} ${unit}`.trim();
}
