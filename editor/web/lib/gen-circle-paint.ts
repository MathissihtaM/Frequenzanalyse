import type maplibregl from "maplibre-gl";

import type { GenRadiusScaleMode, ResolvedVisualStyles } from "@/figures/power-grid-config";

/** Kalibrier-Anker (kW); gleicher Referenzpunkt für linear und logarithmisch. */
const GEN_ANCHOR_KW = 2_000_000;
const GEN_ANCHOR_RADIUS_PX = 24;
const GEN_RADIUS_K = GEN_ANCHOR_RADIUS_PX / Math.sqrt(GEN_ANCHOR_KW);
const GEN_LOG_REF_KW = 100;
const GEN_ANCHOR_RADIUS_PX_LOG = 13;
const GEN_LOG_RADIUS_EXP = 0.4;
const GEN_LOG_SPAN_ANCHOR = Math.max(
  1e-9,
  Math.log10(GEN_ANCHOR_KW) - Math.log10(GEN_LOG_REF_KW),
);
const GEN_RADIUS_K_LOG = GEN_ANCHOR_RADIUS_PX_LOG / Math.pow(GEN_LOG_SPAN_ANCHOR, GEN_LOG_RADIUS_EXP);
const GEN_RADIUS_R_MIN = 0.35;
const GEN_RADIUS_R_MAX = 27;

export type GenLayerLinearScale = { k: number; rMin: number; rMax: number };

export type GenLayerDef = {
  id: string;
  minzoom: number;
  maxzoom?: number;
  sourceLayer?: string;
  baseFilter?: maplibregl.FilterSpecification;
  perLayerLinear: GenLayerLinearScale;
};

/** MaStR-Leistungsstufen (kW) — analog zu PMTiles-Layer gen_* . */
export const GEN_POWER_TIERS = {
  xlarge: { minKw: 100_000, scale: { k: 0.0099, rMin: 3, rMax: 16 } },
  large: { minKw: 10_000, scale: { k: 0.026, rMin: 2.5, rMax: 11 } },
  medium: { minKw: 1_000, scale: { k: 0.048, rMin: 2, rMax: 8 } },
  small: { minKw: 100, scale: { k: 0.11, rMin: 1.6, rMax: 5.5 } },
} as const;

export function genPowerKwExpr(): maplibregl.ExpressionSpecification {
  return [
    "max",
    1,
    ["to-number", ["coalesce", ["get", "power"], 0], 1],
  ] as unknown as maplibregl.ExpressionSpecification;
}

function clampLinearSqrtKw(k: number, rMin: number, rMax: number): maplibregl.ExpressionSpecification {
  const scaledRaw = ["*", k, ["sqrt", genPowerKwExpr()]] as const;
  return ["max", rMin, ["min", rMax, scaledRaw]] as unknown as maplibregl.ExpressionSpecification;
}

function clampLogAreaKw(): maplibregl.ExpressionSpecification {
  const logRef = Math.log10(GEN_LOG_REF_KW);
  const kw = genPowerKwExpr();
  const logP = ["log10", kw] as const;
  const logShift = ["max", 0, ["-", logP, logRef]] as const;
  const scaledRaw = ["*", GEN_RADIUS_K_LOG, ["^", logShift, GEN_LOG_RADIUS_EXP]] as const;
  return ["max", GEN_RADIUS_R_MIN, ["min", GEN_RADIUS_R_MAX, scaledRaw]] as unknown as maplibregl.ExpressionSpecification;
}

export function wrapGenRadiusZoom(
  clamped: maplibregl.ExpressionSpecification,
): maplibregl.ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    2,
    ["*", 0.75, clamped],
    3,
    ["*", 0.88, clamped],
    4,
    ["*", 1, clamped],
    9,
    ["*", 1, clamped],
    11,
    ["*", 1.35, clamped],
    13,
    ["*", 2, clamped],
    15,
    ["*", 2.85, clamped],
    17,
    ["*", 3.9, clamped],
    19,
    ["*", 5, clamped],
  ] as unknown as maplibregl.ExpressionSpecification;
}

export function buildGenCircleRadiusExpr(
  mode: GenRadiusScaleMode,
  g: GenLayerDef,
): maplibregl.ExpressionSpecification {
  let inner: maplibregl.ExpressionSpecification;
  switch (mode) {
    case "log_area":
      inner = clampLogAreaKw();
      break;
    case "linear_sqrt":
      inner = clampLinearSqrtKw(GEN_RADIUS_K, GEN_RADIUS_R_MIN, GEN_RADIUS_R_MAX);
      break;
    case "per_layer": {
      const pl = g.perLayerLinear;
      inner = clampLinearSqrtKw(pl.k, pl.rMin, pl.rMax);
      break;
    }
  }
  return wrapGenRadiusZoom(inner);
}

/** Radius für GeoJSON-Betreiber-Anlagen (alle Stufen in einem Layer). */
export function buildGeoJsonGenCircleRadiusExpr(
  mode: GenRadiusScaleMode,
): maplibregl.ExpressionSpecification {
  let inner: maplibregl.ExpressionSpecification;
  switch (mode) {
    case "log_area":
      inner = clampLogAreaKw();
      break;
    case "linear_sqrt":
      inner = clampLinearSqrtKw(GEN_RADIUS_K, GEN_RADIUS_R_MIN, GEN_RADIUS_R_MAX);
      break;
    case "per_layer":
      inner = [
        "case",
        [">=", genPowerKwExpr(), GEN_POWER_TIERS.xlarge.minKw],
        clampLinearSqrtKw(
          GEN_POWER_TIERS.xlarge.scale.k,
          GEN_POWER_TIERS.xlarge.scale.rMin,
          GEN_POWER_TIERS.xlarge.scale.rMax,
        ),
        [">=", genPowerKwExpr(), GEN_POWER_TIERS.large.minKw],
        clampLinearSqrtKw(
          GEN_POWER_TIERS.large.scale.k,
          GEN_POWER_TIERS.large.scale.rMin,
          GEN_POWER_TIERS.large.scale.rMax,
        ),
        [">=", genPowerKwExpr(), GEN_POWER_TIERS.medium.minKw],
        clampLinearSqrtKw(
          GEN_POWER_TIERS.medium.scale.k,
          GEN_POWER_TIERS.medium.scale.rMin,
          GEN_POWER_TIERS.medium.scale.rMax,
        ),
        clampLinearSqrtKw(
          GEN_POWER_TIERS.small.scale.k,
          GEN_POWER_TIERS.small.scale.rMin,
          GEN_POWER_TIERS.small.scale.rMax,
        ),
      ] as unknown as maplibregl.ExpressionSpecification;
      break;
  }
  return wrapGenRadiusZoom(inner);
}

export function buildEnergyTypeColorExpr(
  colors: ResolvedVisualStyles["energyTypes"],
): maplibregl.ExpressionSpecification {
  return [
    "match",
    ["downcase", ["to-string", ["coalesce", ["get", "energy_type"], ""]]],
    "wind", colors.wind,
    "pv", colors.pv,
    "solar", colors.pv,
    "biomass", colors.biomass,
    "hydro", colors.hydro,
    "combustion", colors.combustion,
    "combustion_lignite", colors.combustion_lignite,
    "combustion_coal", colors.combustion_coal,
    "combustion_gas", colors.combustion_gas,
    "combustion_oil", colors.combustion_oil,
    "combustion_waste", colors.combustion_waste,
    "combustion_other", colors.combustion_other,
    "nuclear", colors.nuclear,
    "storage", colors.storage,
    "gsgk", colors.gsgk,
    "#94a3b8",
  ] as maplibregl.ExpressionSpecification;
}

export function buildGeoJsonGenCirclePaint(
  mode: GenRadiusScaleMode,
  colors: ResolvedVisualStyles["energyTypes"],
): {
  "circle-radius": maplibregl.DataDrivenPropertyValueSpecification<number>;
  "circle-color": maplibregl.DataDrivenPropertyValueSpecification<string>;
  "circle-stroke-color": string;
  "circle-stroke-width": number;
} {
  return {
    "circle-radius": buildGeoJsonGenCircleRadiusExpr(mode) as maplibregl.DataDrivenPropertyValueSpecification<number>,
    "circle-color": buildEnergyTypeColorExpr(colors) as maplibregl.DataDrivenPropertyValueSpecification<string>,
    "circle-stroke-color": "rgba(255,255,255,0.55)",
    "circle-stroke-width": 0,
  };
}

export const GEOJSON_GEN_LAYER_ID = "geojson-gen-points";
export const GEOJSON_GEN_SOURCE_ID = "geojson-gen-points";

/** Map noch nutzbar (Style geladen, nicht zerstört). */
export function isMapStyleReady(map: maplibregl.Map | null | undefined): boolean {
  if (!map) return false;
  try {
    return map.isStyleLoaded() === true;
  } catch {
    return false;
  }
}

/** Installiert (oder aktualisiert) einen GeoJSON-Punktlayer im Netzkarten-Erzeuger-Stil. */
export function installGeoJsonGenLayer(
  map: maplibregl.Map,
  sourceId: string,
  layerId: string,
  data: GeoJSON.FeatureCollection,
  mode: GenRadiusScaleMode,
  visualStyles: ResolvedVisualStyles,
): boolean {
  if (!isMapStyleReady(map)) return false;

  const paint = buildGeoJsonGenCirclePaint(mode, visualStyles.energyTypes);
  try {
    const src = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(data);
      if (map.getLayer(layerId)) {
        map.setPaintProperty(layerId, "circle-radius", paint["circle-radius"]);
        map.setPaintProperty(layerId, "circle-color", paint["circle-color"]);
      }
      return true;
    }
    map.addSource(sourceId, { type: "geojson", data });
    if (!map.getLayer(layerId)) {
      map.addLayer({
        id: layerId,
        type: "circle",
        source: sourceId,
        paint,
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function applyGeoJsonGenLayerPaint(
  map: maplibregl.Map,
  layerId: string,
  mode: GenRadiusScaleMode,
  visualStyles: ResolvedVisualStyles,
): void {
  if (!isMapStyleReady(map) || !map.getLayer(layerId)) return;
  try {
    const paint = buildGeoJsonGenCirclePaint(mode, visualStyles.energyTypes);
    map.setPaintProperty(layerId, "circle-radius", paint["circle-radius"]);
    map.setPaintProperty(layerId, "circle-color", paint["circle-color"]);
  } catch {
    /* Map wurde gerade zerstört oder Style wechselt */
  }
}

export function removeGeoJsonGenLayer(map: maplibregl.Map, sourceId: string, layerId: string): void {
  if (!isMapStyleReady(map)) return;
  try {
    if (map.getLayer(layerId)) map.removeLayer(layerId);
    if (map.getSource(sourceId)) map.removeSource(sourceId);
  } catch {
    /* ignore */
  }
}
