import type { ExpressionSpecification, FilterSpecification } from "maplibre-gl";
import inactiveOverrides from "./map-inactive-overrides.json";
import { gridArchiveReleaseId } from "./grid-archive-url";

/** Map power values are kW. Each threshold is inclusive, at integer map zooms. */
export const GENERATION_MIN_KW_BY_ZOOM = [
  [4, 100_000], [5, 50_000], [6, 10_000], [7, 5_000],
  [8, 1_000], [9, 500], [10, 100], [11, 0],
] as const;

export function isRetiredMapEntity(canonicalId: string, releaseId?: string): boolean {
  return releaseId === inactiveOverrides.release_id
    && inactiveOverrides.excluded_canonical_ids.includes(canonicalId);
}

/** Preserve records in the detail catalog; suppress only evidenced IDs of this immutable release. */
export function buildRetiredMapEntityFilter(releaseId?: string): FilterSpecification | null {
  if (releaseId !== inactiveOverrides.release_id || !inactiveOverrides.excluded_canonical_ids.length) return null;
  return ["!", ["in", ["get", "canonical_id"], ["literal", inactiveOverrides.excluded_canonical_ids]]];
}

/** Missing, malformed and zero power never get an invented marker size or a visibility tier. */
export function buildGenerationPowerFilter(): FilterSpecification {
  const power: ExpressionSpecification = ["to-number", ["get", "power"], 0];
  return ["all",
    [">", power, 0],
    [">=", power, ["step", ["zoom"], 1e30, ...GENERATION_MIN_KW_BY_ZOOM.flat()]],
  ] as FilterSpecification;
}

export function mapReleaseId(tileUrl: string): string | undefined {
  return gridArchiveReleaseId(tileUrl);
}
