import type { FilterSpecification, Map as MapLibreMap, SymbolLayerSpecification } from "maplibre-gl";
import { POWER_SUBSTATION_MIN_ZOOM } from "./power-map-layer-zoom";

export const SUBSTATION_SQUARE_IMAGE_ID = "power-substation-square";
const IMAGE_SIZE = 16;
const SQUARE_SIZE = 8;

function squareImage() {
  const data = new Uint8Array(IMAGE_SIZE * IMAGE_SIZE * 4);
  for (let y = 0; y < IMAGE_SIZE; y++) {
    for (let x = 0; x < IMAGE_SIZE; x++) {
      const dx = Math.abs(x + 0.5 - IMAGE_SIZE / 2) - SQUARE_SIZE / 2;
      const dy = Math.abs(y + 0.5 - IMAGE_SIZE / 2) - SQUARE_SIZE / 2;
      const distance = -(Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0));
      const offset = (y * IMAGE_SIZE + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      // MapLibre's SDF shader puts the visible edge at alpha 0.75.
      data[offset + 3] = Math.round(Math.max(0, Math.min(255, 192 + 32 * distance)));
    }
  }
  return { width: IMAGE_SIZE, height: IMAGE_SIZE, data };
}

/** Each style owns one reusable, tintable square; no per-object DOM or images. */
export function ensureSubstationSquareImage(map: Pick<MapLibreMap, "hasImage" | "addImage">): void {
  if (!map.hasImage(SUBSTATION_SQUARE_IMAGE_ID)) {
    map.addImage(SUBSTATION_SQUARE_IMAGE_ID, squareImage(), { sdf: true, pixelRatio: 1 });
  }
}

function squareIconSize(radius: number): number {
  return (2 * (Number.isFinite(radius) && radius >= 0 ? radius : 3.2)) / SQUARE_SIZE;
}

export function buildSubstationSymbolLayer({ id, source, sourceLayer = "substations", minzoom = POWER_SUBSTATION_MIN_ZOOM, color, radius, filter, maxzoom }: {
  id: string;
  source: string;
  sourceLayer?: string;
  minzoom?: number;
  color: string;
  radius: number;
  filter?: FilterSpecification;
  maxzoom?: number;
}): SymbolLayerSpecification {
  return {
    id, type: "symbol", source, "source-layer": sourceLayer,
    minzoom: Math.max(minzoom, POWER_SUBSTATION_MIN_ZOOM),
    ...(maxzoom === undefined ? {} : { maxzoom }),
    ...(filter === undefined ? {} : { filter }),
    layout: {
      "icon-image": SUBSTATION_SQUARE_IMAGE_ID,
      "icon-size": squareIconSize(radius),
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
    },
    paint: { "icon-color": color, "icon-halo-width": 0 },
  };
}

export function updateSubstationSymbolStyle(map: Pick<MapLibreMap, "getLayer" | "setPaintProperty" | "setLayoutProperty">, id: string, { color, radius }: {
  color: string;
  radius: number;
}): void {
  if (map.getLayer(id)?.type !== "symbol") return;
  map.setPaintProperty(id, "icon-color", color);
  map.setLayoutProperty(id, "icon-size", squareIconSize(radius));
}
