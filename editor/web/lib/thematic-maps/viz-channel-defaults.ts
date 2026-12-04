import { defaultVizRange, PALETTES, resolveGradientEndpoints } from "@/lib/thematic-maps/legend-utils";
import { colorsFromPaletteForCount } from "@/lib/thematic-maps/color-stops-utils";
import type { MastrEnergyType, VizChannel, VizColorStop } from "@/lib/thematic-maps/types";

function paletteForField(field: string, energyType: MastrEnergyType): string {
  if (field === "bruttoleistungKw") return "ylorrd";
  if (field === "inbetriebnahme") return energyType === "pv" ? "ylorrd" : "blues";
  if (field === "nutzbareSpeicherkapazitaet") return "greens";
  return "viridis";
}

function defaultMedian(min: number, max: number, scale: "linear" | "log"): number {
  if (scale === "log" && min > 0 && max > 0) {
    return Math.sqrt(min * max);
  }
  return (min + max) / 2;
}

function defaultColorStops(field: string, energyType: MastrEnergyType, paletteId: string): VizColorStop[] {
  const { min, max } = defaultVizRange(field, energyType);
  const scale =
    field === "bruttoleistungKw" || field === "nutzbareSpeicherkapazitaet" ? "log" : "linear";
  const colors = colorsFromPaletteForCount(paletteId, 3);
  const median = defaultMedian(min, max, scale);
  return [
    { value: min, color: colors[0]! },
    { value: median, color: colors[1]! },
    { value: max, color: colors[2]! },
  ];
}

export function defaultVizChannelForField(
  field: string,
  energyType: MastrEnergyType,
): VizChannel {
  const { min, max } = defaultVizRange(field, energyType);
  const scale =
    field === "bruttoleistungKw" || field === "nutzbareSpeicherkapazitaet" ? "log" : "linear";
  const palette = paletteForField(field, energyType);
  const colorStops = defaultColorStops(field, energyType, palette);
  const paletteColors = PALETTES[palette] ?? PALETTES.viridis!;
  return {
    field,
    scale,
    palette,
    colorStops,
    min: colorStops[0]!.value,
    max: colorStops[colorStops.length - 1]!.value,
    colors: [paletteColors[0]!, paletteColors[paletteColors.length - 1]!],
  };
}

/** Migriert alte Kanäle (nur colors/min/max) zu colorStops. */
export function normalizeVizChannel(channel: VizChannel, energyType: MastrEnergyType): VizChannel {
  if (channel.colorStops?.length) return channel;
  const { min: defMin, max: defMax } = defaultVizRange(channel.field, energyType);
  const [low, high] = resolveGradientEndpoints(channel);
  return {
    ...channel,
    colorStops: [
      { value: channel.min ?? defMin, color: low },
      { value: channel.max ?? defMax, color: high },
    ],
    min: channel.min ?? defMin,
    max: channel.max ?? defMax,
  };
}
