import { firebaseStoragePmtilesUrl } from "../pmtiles-storage-url";
import { getThematicPmtilesUrl } from "../thematic-pmtiles-url";
import type { ThematicMapConfig } from "./types";

export const PV_DETAIL_ZOOM = 6;

export function canUsePvOverview(cfg: ThematicMapConfig): boolean {
  return cfg.energyType === "pv" && cfg.displayMode === "hexbin" && cfg.hexRadiusPx === 16 &&
    cfg.color?.field === "bruttoleistungKw" && !cfg.size && !cfg.categoryColor && !cfg.operatorFilter &&
    cfg.filterGroups.length === 0 && getThematicPmtilesUrl("pv") === firebaseStoragePmtilesUrl("tiles/mastr-pv.pmtiles");
}

/** Match the published overview to the current point archive before serving it. */
export async function loadPvOverview(): Promise<GeoJSON.FeatureCollection<GeoJSON.Polygon> | null> {
  try {
    const signal = AbortSignal.timeout(6000);
    const header = await fetch(getThematicPmtilesUrl("pv"), { method: "HEAD", cache: "no-cache", signal });
    const tag = header.headers.get("etag")?.match(/^"([a-f0-9]{32})"$/i)?.[1];
    if (!header.ok || !tag) return null;
    const url = firebaseStoragePmtilesUrl("tiles/mastr-pv-overview-v1-" + tag.toLowerCase() + ".geojson");
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.type !== "FeatureCollection" || !Array.isArray(data.features) || !data.features.length) return null;
    return data;
  } catch {
    return null;
  }
}
