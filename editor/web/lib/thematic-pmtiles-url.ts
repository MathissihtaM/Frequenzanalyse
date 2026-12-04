import type { MastrEnergyType } from "@/lib/thematic-maps/types";
import { firebaseStoragePmtilesUrl } from "@/lib/pmtiles-storage-url";

/**
 * PMTiles-URL für thematische MaStR-Karten.
 * Standard: Firebase Storage (Range-GET + CORS). Override: NEXT_PUBLIC_MASTR_{TYPE}_PMTILES_URL.
 * `/api/pmtiles/thematic/…` über Hosting funktioniert nicht — der CDN-Rewrite entfernt Range-Header.
 */
export function getThematicPmtilesUrl(energyType: MastrEnergyType): string {
  if (energyType === "all") return getThematicAllPmtilesUrl();
  // Next.js only inlines statically referenced NEXT_PUBLIC environment variables.
  const overrides = {
    pv: process.env.NEXT_PUBLIC_MASTR_PV_PMTILES_URL,
    wind: process.env.NEXT_PUBLIC_MASTR_WIND_PMTILES_URL,
    biomass: process.env.NEXT_PUBLIC_MASTR_BIOMASS_PMTILES_URL,
    hydro: process.env.NEXT_PUBLIC_MASTR_HYDRO_PMTILES_URL,
    combustion: process.env.NEXT_PUBLIC_MASTR_COMBUSTION_PMTILES_URL,
    storage: process.env.NEXT_PUBLIC_MASTR_STORAGE_PMTILES_URL,
    gsgk: process.env.NEXT_PUBLIC_MASTR_GSGK_PMTILES_URL,
    nuclear: process.env.NEXT_PUBLIC_MASTR_NUCLEAR_PMTILES_URL,
  };
  if (overrides[energyType]) return overrides[energyType];
  return firebaseStoragePmtilesUrl(`tiles/mastr-${energyType}.pmtiles`);
}

/** PMTiles-URL für kombinierte thematische MaStR-Karte (alle Erzeugungsarten). */
export function getThematicAllPmtilesUrl(): string {
  if (typeof process !== "undefined") {
    const fromEnv = process.env.NEXT_PUBLIC_MASTR_ALL_PMTILES_URL;
    if (fromEnv) return fromEnv;
  }
  return firebaseStoragePmtilesUrl("tiles/mastr-all.pmtiles");
}

export function thematicSourceLayerForEnergyType(energyType: MastrEnergyType): string {
  if (energyType === "all") return thematicAllSourceLayer();
  return `mastr_${energyType}`;
}

export function thematicSourceId(energyType: MastrEnergyType): string {
  if (energyType === "all") return thematicAllSourceId();
  return `mastr-${energyType}`;
}

export function thematicLayerId(energyType: MastrEnergyType): string {
  return `mastr-${energyType}-points`;
}

export function thematicHexLayerId(energyType: MastrEnergyType): string {
  return `mastr-${energyType}-hex`;
}

export function thematicHexSourceId(energyType: MastrEnergyType): string {
  return `mastr-${energyType}-hex-geojson`;
}

export function thematicAllSourceId(): string {
  return "mastr-all";
}

export function thematicAllSourceLayer(): string {
  return "mastr_all";
}
