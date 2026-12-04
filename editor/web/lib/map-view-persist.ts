/**
 * Persistiert Kartenausschnitt (Center, Zoom) für /map in localStorage.
 * Deep-Links (?lat=&lon=&zoom=) haben Vorrang beim ersten Laden.
 */

export const PGM_MAP_VIEW_STORAGE_KEY = "pgm-map-view";

export const PGM_MAP_VIEW_DEFAULT = {
  lng: 10.4,
  lat: 51.1,
  zoom: 5.2,
  bearing: 0,
  pitch: 0,
} as const;

export type PersistedMapView = {
  lng: number;
  lat: number;
  zoom: number;
  bearing?: number;
  pitch?: number;
};

const MIN_ZOOM = 3.5;
const MAX_ZOOM = 20;

function isValidView(v: PersistedMapView): boolean {
  return (
    Number.isFinite(v.lng) &&
    Number.isFinite(v.lat) &&
    Number.isFinite(v.zoom) &&
    v.lng >= -180 &&
    v.lng <= 180 &&
    v.lat >= -85 &&
    v.lat <= 85 &&
    v.zoom >= MIN_ZOOM &&
    v.zoom <= MAX_ZOOM
  );
}

export function readMapViewFromStorage(): PersistedMapView | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PGM_MAP_VIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedMapView>;
    const view: PersistedMapView = {
      lng: Number(parsed.lng),
      lat: Number(parsed.lat),
      zoom: Number(parsed.zoom),
      bearing: parsed.bearing != null ? Number(parsed.bearing) : 0,
      pitch: parsed.pitch != null ? Number(parsed.pitch) : 0,
    };
    return isValidView(view) ? view : null;
  } catch {
    return null;
  }
}

export function writeMapViewToStorage(view: PersistedMapView): void {
  if (typeof localStorage === "undefined") return;
  const payload: PersistedMapView = {
    lng: view.lng,
    lat: view.lat,
    zoom: view.zoom,
    bearing: view.bearing ?? 0,
    pitch: view.pitch ?? 0,
  };
  if (!isValidView(payload)) return;
  try {
    localStorage.setItem(PGM_MAP_VIEW_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / private mode
  }
}

export type MapFlyTarget = {
  lon: number;
  lat: number;
  zoom: number;
};

export function flyTargetToPersistedView(fly: MapFlyTarget): PersistedMapView {
  return {
    lng: fly.lon,
    lat: fly.lat,
    zoom: fly.zoom,
    bearing: 0,
    pitch: 0,
  };
}

export function resolveInitialMapView(
  flyFromUrl: MapFlyTarget | null,
  opts?: { persist?: boolean },
): PersistedMapView {
  if (flyFromUrl) {
    return flyTargetToPersistedView(flyFromUrl);
  }
  if (opts?.persist !== false) {
    const stored = readMapViewFromStorage();
    if (stored) return stored;
  }
  return { ...PGM_MAP_VIEW_DEFAULT };
}
