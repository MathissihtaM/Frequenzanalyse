import { defaultVizChannelForField } from "@/lib/thematic-maps/viz-channel-defaults";
import type {
  MastrEnergyType,
  ThematicMapConfig,
  VizChannel,
} from "@/lib/thematic-maps/types";
import { normalizeDisplayMode } from "@/lib/thematic-maps/feature-metric";

export const HEXBIN_DENSITY_RANGE_BY_TYPE: Record<MastrEnergyType, { min: number; max: number }> = {
  all: { min: 5, max: 500 },
  wind: { min: 5, max: 500 },
  pv: { min: 5, max: 300 },
  biomass: { min: 2, max: 150 },
  hydro: { min: 2, max: 200 },
  combustion: { min: 2, max: 700 },
  storage: { min: 2, max: 250 },
  gsgk: { min: 1, max: 80 },
  nuclear: { min: 2, max: 1000 },
};

function densityColorStops(min: number, max: number): NonNullable<VizChannel["colorStops"]> {
  const mid = Math.sqrt(min * max);
  return [
    { value: min, color: "#ffffb2" },
    { value: mid, color: "#fd8d3c" },
    { value: max, color: "#bd0026" },
  ];
}

export function defaultHexbinDensityChannel(energyType: MastrEnergyType): VizChannel {
  const vizType = energyType === "all" ? "pv" : energyType;
  const base = defaultVizChannelForField("bruttoleistungKw", vizType);
  const { min, max } = HEXBIN_DENSITY_RANGE_BY_TYPE[energyType];
  return {
    ...base,
    field: "bruttoleistungKw",
    scale: "log",
    palette: "ylorrd",
    min,
    max,
    colorStops: densityColorStops(min, max),
  };
}

function rangeFromChannel(channel: VizChannel): { min: number; max: number } {
  if (channel.colorStops?.length) {
    const sorted = [...channel.colorStops].sort((a, b) => a.value - b.value);
    return {
      min: sorted[0]?.value ?? channel.min ?? 0,
      max: sorted[sorted.length - 1]?.value ?? channel.max ?? 0,
    };
  }
  return { min: channel.min ?? 0, max: channel.max ?? 0 };
}

function isLikelyLegacyHexPowerScale(channel: VizChannel): boolean {
  const { min, max } = rangeFromChannel(channel);
  // Alte "Summen"-Skalen lagen typischerweise im MW- bis GW-Bereich je Hex.
  // Dichte-Skalen liegen deutlich darunter (kW/km² bis wenige tausend).
  return max > 5000 || min > 500;
}

/**
 * Erzwingt bei Hexbin immer Leistungsdichte (kW/km²) als Farbbasis.
 * Damit bleiben Farben beim Reinzoomen vergleichbar.
 */
export function normalizeHexbinDensityConfig(config: ThematicMapConfig): ThematicMapConfig {
  if (normalizeDisplayMode(config.displayMode) !== "hexbin") return config;
  const densityColor = (() => {
    if (!config.color || config.color.field !== "bruttoleistungKw") {
      return defaultHexbinDensityChannel(config.energyType);
    }
    return isLikelyLegacyHexPowerScale(config.color)
      ? defaultHexbinDensityChannel(config.energyType)
      : config.color;
  })();
  return {
    ...config,
    color: densityColor,
    hexbinAggregate: "sum",
  };
}
