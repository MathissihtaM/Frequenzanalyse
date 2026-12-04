import { PMTiles } from "pmtiles";
import type { LngLatBounds } from "maplibre-gl";
import { PV_DETAIL_ZOOM } from "./pv-overview";

/** Keep the first detail viewport ready for MapLibre, including requests already in flight. */
export class PvDetailArchive extends PMTiles {
  private warmed = new Map<string, ReturnType<PMTiles["getZxy"]>>();

  async warm(bounds: LngLatBounds, signal: AbortSignal) {
    const header = await this.getHeader();
    const z = PV_DETAIL_ZOOM;
    const n = 2 ** z;
    const x = (lng: number) => Math.floor(n * (lng + 180) / 360);
    const y = (lat: number) => Math.floor(n * (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2);
    const west = x(Math.max(bounds.getWest(), header.minLon));
    const east = x(Math.min(bounds.getEast(), header.maxLon));
    const north = y(Math.min(bounds.getNorth(), header.maxLat));
    const south = y(Math.max(bounds.getSouth(), header.minLat));
    // Only the opening German viewport. Avoid speculative work on very large displays.
    if ((east - west + 1) * (south - north + 1) > 24) return;
    const warmed = new Map<string, ReturnType<PMTiles["getZxy"]>>();
    signal.throwIfAborted();
    this.warmed = warmed;
    signal.addEventListener("abort", () => warmed.clear(), { once: true });
    const jobs: Promise<unknown>[] = [];
    for (let tx = west; tx <= east; tx++) {
      for (let ty = north; ty <= south; ty++) {
        const key = tx + "/" + ty;
        const request = super.getZxy(z, tx, ty, signal);
        warmed.set(key, request);
        jobs.push(request.catch(() => warmed.delete(key)));
      }
    }
    await Promise.all(jobs);
  }

  override async getZxy(z: number, x: number, y: number, signal?: AbortSignal) {
    const cached = z === PV_DETAIL_ZOOM && this.warmed.get(x + "/" + y);
    if (cached) {
      // The protocol transfers tile buffers to workers. Keep the warm copy intact.
      const tile = await cached.catch(() => null);
      signal?.throwIfAborted();
      if (tile !== null) return tile && { ...tile, data: tile.data.slice(0) };
    }
    return super.getZxy(z, x, y, signal);
  }
}
