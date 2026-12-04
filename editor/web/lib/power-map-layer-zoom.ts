import type { LayerSpecification } from "maplibre-gl";

export const POWER_SUBSTATION_MIN_ZOOM = 12;

/** Apply the detail threshold to stations/cabinets without hiding mixed infrastructure. */
export function withPowerLayerZoom(layer: LayerSpecification): LayerSpecification {
  if (!("source-layer" in layer)) return layer;
  const sourceLayer = layer["source-layer"];
  const detailInfrastructure = sourceLayer === "substations" || sourceLayer === "cabinets" || sourceLayer === "cabinet"
    || (sourceLayer === "infrastructure_other" && layer.id === "distribution-cabinets");
  if (!detailInfrastructure) return layer;
  return { ...layer, minzoom: Math.max(layer.minzoom ?? 0, POWER_SUBSTATION_MIN_ZOOM) };
}
