import type { ExpressionSpecification, Map as MapLibreMap } from "maplibre-gl";

import type { PgmWebMapStyleId } from "@/figures/power-grid-config";
import type { SupportedLocale } from "@/lib/i18n/locales";

/** OSM and OpenMapTiles use both colon and underscore language-name fields. */
export function localizedNameTextField(locale: SupportedLocale): ExpressionSpecification {
  const properties = [...new Set([`name:${locale}`, `name_${locale}`, "name", "name:latin", "name_en"])];
  return ["coalesce", ...properties.map((property) => ["get", property]) ] as ExpressionSpecification;
}

export const GERMAN_NAME_TEXT_FIELD = localizedNameTextField("de");

export function isVectorCartoBasemapStyle(styleId: PgmWebMapStyleId): boolean {
  return styleId === "positron" || styleId === "dark" || styleId === "voyager";
}

function textFieldUsesPlaceName(textField: unknown): boolean {
  if (typeof textField === "string") {
    return textField.includes("name");
  }
  try {
    return JSON.stringify(textField).includes("name");
  } catch {
    return false;
  }
}

function textFieldIsHouseNumberOnly(textField: unknown): boolean {
  if (typeof textField === "string") {
    return textField.includes("housenumber") && !textField.includes("name");
  }
  try {
    const s = JSON.stringify(textField);
    return s.includes("housenumber") && !s.includes("name");
  } catch {
    return false;
  }
}

/** Prefer place names in the selected UI language, retaining local-name fallbacks. */
export function applyLocalizedBasemapLabels(
  map: MapLibreMap,
  locale: SupportedLocale,
  skipLayerIds?: ReadonlySet<string>,
): void {
  const style = map.getStyle();
  if (!style?.layers) return;

  for (const layer of style.layers) {
    if (layer.type !== "symbol") continue;
    if (skipLayerIds?.has(layer.id)) continue;
    if (!map.getLayer(layer.id)) continue;

    const textField = (layer.layout as { "text-field"?: unknown } | undefined)?.["text-field"];
    if (textField === undefined) continue;
    if (textFieldIsHouseNumberOnly(textField)) continue;
    if (!textFieldUsesPlaceName(textField)) continue;

    try {
      map.setLayoutProperty(layer.id, "text-field", localizedNameTextField(locale));
    } catch {
      /* Style kann kurz während des Ladens inkonsistent sein. */
    }
  }
}

/** @deprecated Pass the current UI locale to applyLocalizedBasemapLabels. */
export function applyGermanBasemapLabels(map: MapLibreMap, skipLayerIds?: ReadonlySet<string>): void {
  applyLocalizedBasemapLabels(map, "de", skipLayerIds);
}
