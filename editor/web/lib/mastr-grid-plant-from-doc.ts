/** Gemeinsame Anlagen-Punkt-Typdefinition für Netzbetreiber-Loader. */
export type GridPlantPoint = {
  id: string;
  collectionId: string;
  energyType: string;
  lat: number;
  lon: number;
  name: string;
  bruttoleistungKw: number | null;
  extra: Record<string, string | number | null>;
};

export function plantFromDocForGrid(
  id: string,
  d: Record<string, unknown>,
  energyType: string,
): GridPlantPoint | null {
  const lat = typeof d.lat === "number" ? d.lat : Number(d.lat);
  const lon = typeof d.lon === "number" ? d.lon : Number(d.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const kw = typeof d.bruttoleistungKw === "number" ? d.bruttoleistungKw : null;

  const extra: Record<string, string | number | null> = {
    power_kw: kw,
    energy_type: energyType,
  };
  if (typeof d.inbetriebnahme === "string" && d.inbetriebnahme) {
    extra.commissioned = d.inbetriebnahme.slice(0, 10);
  }
  if (typeof d.bundeslandId === "number") extra.state_id = d.bundeslandId;
  if (typeof d.hersteller === "number") extra.manufacturer = d.hersteller;
  if (typeof d.nabenhoehe === "number") extra.hub_height = d.nabenhoehe;
  if (typeof d.rotordurchmesser === "number") extra.rotor_diam = d.rotordurchmesser;

  return {
    id,
    collectionId: `mastr_${energyType}`,
    energyType,
    lat,
    lon,
    name: String(d.nameStromerzeugungseinheit ?? id),
    bruttoleistungKw: kw,
    extra,
  };
}

/** Konvertiert GridPlantPoints in ein GeoJSON-FeatureCollection (pmtiles-kompatibel). */
export function gridPlantsToGeoJSON(points: GridPlantPoint[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((pt) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [pt.lon, pt.lat] },
      properties: {
        id: pt.id,
        name: pt.name,
        energy_type: pt.energyType,
        power_kw: pt.bruttoleistungKw,
        power: pt.bruttoleistungKw,
        ...pt.extra,
      },
    })),
  };
}

export function gridPlantsBbox(
  points: GridPlantPoint[],
): [number, number, number, number] | null {
  if (!points.length) return null;
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  for (const pt of points) {
    if (pt.lon < minLon) minLon = pt.lon;
    if (pt.lon > maxLon) maxLon = pt.lon;
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
  }
  return [minLon, minLat, maxLon, maxLat];
}
