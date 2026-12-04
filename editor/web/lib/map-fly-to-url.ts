/** Standard-Zoom beim Anspringen einer MaStR-Anlage (wie Karten-Suche). */
export const MAP_PLANT_FLY_ZOOM = 11;

export function buildMapFlyToUrl(params: {
  lat: number;
  lon: number;
  zoom?: number;
  q?: string;
}): string {
  const sp = new URLSearchParams({
    lat: String(params.lat),
    lon: String(params.lon),
    zoom: String(params.zoom ?? MAP_PLANT_FLY_ZOOM),
  });
  const label = params.q?.trim();
  if (label) sp.set("q", label);
  return `/map?${sp.toString()}`;
}

export function parseMapFlyToFromSearchParams(
  searchParams: Pick<URLSearchParams, "get">,
): { lat: number; lon: number; zoom: number; q: string | null } | null {
  const lat = Number.parseFloat(searchParams.get("lat") ?? "");
  const lon = Number.parseFloat(searchParams.get("lon") ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const zoomRaw = Number.parseFloat(searchParams.get("zoom") ?? String(MAP_PLANT_FLY_ZOOM));
  const zoom = Number.isFinite(zoomRaw) ? zoomRaw : MAP_PLANT_FLY_ZOOM;
  const q = searchParams.get("q");
  return { lat, lon, zoom, q: q?.trim() ? q.trim() : null };
}
