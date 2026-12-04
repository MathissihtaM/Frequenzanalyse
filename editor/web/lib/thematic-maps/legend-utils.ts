import "@/lib/i18n/ns/mastr";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import type { MastrEnergyType, ThematicMapConfig, VizChannel, VizColorStop } from "@/lib/thematic-maps/types";
import { formatDecimal, formatInt, formatPowerKw } from "@/lib/i18n/format";
import { hexbinStopDisplayValue } from "@/lib/thematic-maps/hexbin-aggregate";
import { channelStopDisplayValue, isYearField } from "@/lib/thematic-maps/viz-channel";
import { interpolateHexColor, PALETTES } from "@/lib/thematic-maps/palettes";

export { interpolateHexColor, PALETTES };


export const PALETTE_OPTIONS: { id: string; label: string }[] = [
  { id: "viridis", label: "Viridis" },
  { id: "ylorrd", label: "Gelb–Rot" },
  { id: "blues", label: "Blau" },
  { id: "greens", label: "Grün" },
];

export function paletteOptions(locale: SupportedLocale = getClientLocale()): { id: string; label: string }[] {
  return PALETTE_OPTIONS.map((palette) => ({
    ...palette,
    label: palette.id === "viridis" ? palette.label : translate(`mastr.palette_${palette.id}` as TranslationKey, locale),
  }));
}

export const LEGEND_GRADIENT_STEPS = 5;

/** Untere und obere Farbe für den Farbverlauf. */
export function resolveGradientEndpoints(channel: VizChannel): [string, string] {
  if (channel.colors?.length) {
    return [channel.colors[0]!, channel.colors[channel.colors.length - 1]!];
  }
  const palette = PALETTES[channel.palette ?? "viridis"] ?? PALETTES.viridis!;
  return [palette[0]!, palette[palette.length - 1]!];
}

/** Farbstufen für Legende (linear zwischen den Endfarben). */
export function resolvePalette(
  channel: VizChannel,
  steps = LEGEND_GRADIENT_STEPS,
): string[] {
  const [low, high] = resolveGradientEndpoints(channel);
  if (steps <= 1) return [low];
  return Array.from({ length: steps }, (_, i) =>
    interpolateHexColor(low, high, i / (steps - 1)),
  );
}

export function defaultVizRange(field: string, energyType: string): { min: number; max: number } {
  if (field === "bruttoleistungKw") {
    return { min: 100, max: energyType === "nuclear" ? 5_000_000 : 100_000 };
  }
  if (field === "inbetriebnahme") {
    return energyType === "wind" ? { min: 1995, max: 2025 } : { min: 1990, max: 2025 };
  }
  if (field === "nabenhoehe") return { min: 50, max: 200 };
  if (field === "rotordurchmesser") return { min: 40, max: 200 };
  if (field === "anzahlModule") return { min: 1, max: 50_000 };
  if (field === "nutzbareSpeicherkapazitaet") return { min: 0, max: 500_000 };
  return { min: 0, max: 1000 };
}

export type LegendStop = {
  value: number;
  color: string;
};

export type SizeLegendItem = {
  value: number;
  /** Pixel diameter for legend swatch (approx. map radius × 2). */
  diameterPx: number;
};

const POWER_FIELDS = new Set([
  "bruttoleistungKw",
  "nettonennleistungKw",
  "thermischeLeistungKw",
]);

export function resolveChannelRange(
  channel: VizChannel,
  energyType: MastrEnergyType,
): { min: number; max: number } {
  const defaults = defaultVizRange(channel.field, energyType);
  if (channel.colorStops?.length) {
    const sorted = [...channel.colorStops].sort((a, b) => a.value - b.value);
    return {
      min: sorted[0]!.value,
      max: sorted[sorted.length - 1]!.value,
    };
  }
  return {
    min: channel.min ?? defaults.min,
    max: channel.max ?? defaults.max,
  };
}

/** Sortierte Farbstufen; Fallback auf min/max + Endfarben. */
export function resolveColorStops(
  channel: VizChannel,
  energyType: MastrEnergyType,
): VizColorStop[] {
  if (channel.colorStops?.length) {
    return [...channel.colorStops].sort((a, b) => a.value - b.value);
  }
  const { min, max } = resolveChannelRange(channel, energyType);
  const [low, high] = resolveGradientEndpoints(channel);
  return [
    { value: min, color: low },
    { value: max, color: high },
  ];
}

export function buildHexbinColorStops(config: ThematicMapConfig): LegendStop[] {
  if (!config.color) return [];
  if (config.color.colorStops?.length) {
    return resolveColorStops(config.color, config.energyType).map((s) => ({
      value: s.value,
      color: s.color,
    }));
  }
  const aggregate = config.hexbinAggregate ?? "mean";
  const palette = resolvePalette(config.color);
  return palette.map((color, i) => ({
    value: hexbinStopDisplayValue(
      config.color!,
      config.energyType,
      aggregate,
      i / Math.max(1, palette.length - 1),
    ),
    color,
  }));
}

export function buildColorStops(
  channel: VizChannel,
  energyType: MastrEnergyType,
): LegendStop[] {
  if (channel.colorStops?.length) {
    return resolveColorStops(channel, energyType).map((s) => ({
      value: s.value,
      color: s.color,
    }));
  }
  const palette = resolvePalette(channel);
  const { min, max } = resolveChannelRange(channel, energyType);
  return palette.map((color, i) => ({
    value: channelStopDisplayValue(channel, energyType, i / Math.max(1, palette.length - 1)),
    color,
  }));
}

export function buildSizeLegendItems(
  channel: VizChannel,
  energyType: MastrEnergyType,
): SizeLegendItem[] {
  const { min, max } = resolveChannelRange(channel, energyType);
  const mid =
    channel.scale === "log" && min > 0
      ? Math.sqrt(min * max)
      : (min + max) / 2;
  const values = [min, mid, max];
  const minR = 4;
  const maxR = 20;
  return values.map((value) => {
    const t = max === min ? 0.5 : (value - min) / (max - min);
    const radiusPx = minR + t * (maxR - minR);
    return { value, diameterPx: Math.round(radiusPx * 2) };
  });
}

function formatDeNumber(n: number, maximumFractionDigits = 0): string {
  return formatDecimal(n, maximumFractionDigits);
}

export function formatPowerDensityKwKm2(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1_000_000) {
    return `${formatDecimal(value / 1_000_000, 2)} GW/km²`;
  }
  if (value >= 1_000) {
    return `${formatDecimal(value / 1_000, 1)} MW/km²`;
  }
  return `${formatInt(value)} kW/km²`;
}

function formatStorageKwh(kwh: number): string {
  if (!Number.isFinite(kwh)) return "—";
  if (kwh >= 1_000_000) {
    return `${formatDecimal(kwh / 1_000_000, 2)} GWh`;
  }
  if (kwh >= 1_000) {
    return `${formatDecimal(kwh / 1_000, 1)} MWh`;
  }
  return `${formatInt(kwh)} kWh`;
}

export function formatLegendValue(field: string, value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (isYearField(field)) return String(Math.round(value));
  if (POWER_FIELDS.has(field)) return formatPowerKw(value);
  if (field === "nutzbareSpeicherkapazitaet") return formatStorageKwh(value);
  if (field === "nabenhoehe" || field === "rotordurchmesser") {
    return `${formatDeNumber(value, 0)} m`;
  }
  if (field === "anzahlModule") {
    return formatDeNumber(value, 0);
  }
  return formatDeNumber(value, value < 10 ? 1 : 0);
}

export function scaleHint(scale: VizChannel["scale"], locale: SupportedLocale = getClientLocale()): string {
  return scale === "log" ? ` ${translate("mastr.scaleLog" as TranslationKey, locale).trim()}` : "";
}
