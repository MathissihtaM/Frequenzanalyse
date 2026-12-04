import { pmtilesProp } from "@/lib/thematic-maps/field-registry";
import { isYearField } from "@/lib/thematic-maps/viz-channel";
import type { VizChannel } from "@/lib/thematic-maps/types";

/** Numerischer Metrik-Wert aus PMTiles-Properties (wie MapLibre-Skala). */
export function featureMetricValue(
  props: Record<string, unknown>,
  channel: VizChannel,
): number | null {
  const key = pmtilesProp(channel.field);
  const raw = props[key];
  if (raw == null || raw === "") return null;

  if (isYearField(channel.field)) {
    const year = Number.parseInt(String(raw).slice(0, 4), 10);
    return Number.isFinite(year) ? year : null;
  }

  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function normalizeDisplayMode(
  mode?: "points" | "heatmap" | "hexbin",
): "points" | "hexbin" {
  if (mode === "hexbin" || mode === "heatmap") return "hexbin";
  return "points";
}
