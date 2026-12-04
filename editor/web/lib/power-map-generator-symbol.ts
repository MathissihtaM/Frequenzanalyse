import type { ExpressionSpecification, FilterSpecification, Map as MapLibreMap, SymbolLayerSpecification } from "maplibre-gl";

export const GENERATOR_CIRCLE_IMAGE_ID = "power-generator-circle";
const IMAGE_SIZE = 64;
const CIRCLE_SIZE = 32;
const RADIUS_TO_ICON_SIZE = 2 / CIRCLE_SIZE;
type Radius = number | ExpressionSpecification;
type Color = string | ExpressionSpecification;

function circleImage() {
  const data = new Uint8Array(IMAGE_SIZE * IMAGE_SIZE * 4);
  for (let y = 0; y < IMAGE_SIZE; y++) {
    for (let x = 0; x < IMAGE_SIZE; x++) {
      const distance = CIRCLE_SIZE / 2 - Math.hypot(x + 0.5 - IMAGE_SIZE / 2, y + 0.5 - IMAGE_SIZE / 2);
      const offset = (y * IMAGE_SIZE + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      data[offset + 3] = Math.round(Math.max(0, Math.min(255, 192 + 32 * distance)));
    }
  }
  return { width: IMAGE_SIZE, height: IMAGE_SIZE, data };
}

/** A single tintable circle per style, anchored once per point/line/polygon feature. */
export function ensureGeneratorCircleImage(map: Pick<MapLibreMap, "hasImage" | "addImage">): void {
  if (!map.hasImage(GENERATOR_CIRCLE_IMAGE_ID)) {
    map.addImage(GENERATOR_CIRCLE_IMAGE_ID, circleImage(), { sdf: true, pixelRatio: 1 });
  }
}

function scaleValue(value: unknown): unknown {
  return typeof value === "number" ? value * RADIUS_TO_ICON_SIZE : ["*", RADIUS_TO_ICON_SIZE, value];
}

function hasZoom(value: unknown): boolean {
  return Array.isArray(value) && (value[0] === "zoom" || value.some(hasZoom));
}

function iconSize(radius: Radius): Radius {
  if (typeof radius === "number") return radius * RADIUS_TO_ICON_SIZE;
  const expression = radius as unknown[];
  const operation = expression[0];
  if (operation === "let") {
    const result = [...expression];
    result[result.length - 1] = iconSize(result[result.length - 1] as Radius);
    return result as ExpressionSpecification;
  }
  const inputIndex = operation === "step" ? 1 : operation === "interpolate" ? 2 : -1;
  const input = expression[inputIndex];
  if (inputIndex >= 0 && Array.isArray(input) && input.length === 1 && input[0] === "zoom") {
    const result = [...expression];
    for (let index = operation === "step" ? 2 : 4; index < result.length; index += 2) {
      result[index] = scaleValue(result[index]);
    }
    return result as ExpressionSpecification;
  }
  if (hasZoom(expression)) throw new Error("Generator radius must keep zoom in an outer interpolate or step expression");
  return ["*", RADIUS_TO_ICON_SIZE, radius];
}

export function buildGeneratorSymbolLayer({ id, source, sourceLayer, radius, color, minzoom = 4, maxzoom, filter }: {
  id: string;
  source: string;
  sourceLayer?: string;
  radius: Radius;
  color: Color;
  minzoom?: number;
  maxzoom?: number;
  filter?: FilterSpecification;
}): SymbolLayerSpecification {
  return {
    id, type: "symbol", source, minzoom,
    ...(sourceLayer === undefined ? {} : { "source-layer": sourceLayer }),
    ...(maxzoom === undefined ? {} : { maxzoom }),
    ...(filter === undefined ? {} : { filter }),
    layout: {
      "symbol-placement": "point",
      "icon-image": GENERATOR_CIRCLE_IMAGE_ID,
      "icon-size": iconSize(radius),
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
    },
    paint: { "icon-color": color, "icon-halo-width": 0 },
  };
}

export function updateGeneratorSymbolPaint(map: Pick<MapLibreMap, "getLayer" | "setLayoutProperty" | "setPaintProperty">, id: string, radius?: Radius, color?: Color): void {
  try {
    if (map.getLayer(id)?.type !== "symbol") return;
    if (radius !== undefined) map.setLayoutProperty(id, "icon-size", iconSize(radius));
    if (color !== undefined) map.setPaintProperty(id, "icon-color", color);
  } catch {
    // A style replacement or map removal can race appearance updates.
  }
}
