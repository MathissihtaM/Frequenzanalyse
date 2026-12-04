import type { ExpressionSpecification, FilterSpecification } from "maplibre-gl";

import { pmtilesProp } from "@/lib/thematic-maps/field-registry";
import { normalizeOperatorQuery } from "@/lib/mastr-operator-utils";
import { vizEnergyType } from "@/lib/thematic-maps/thematic-config-utils";
import { channelValueToInterpolationInput } from "@/lib/thematic-maps/color-stops-utils";
import { resolveColorStops } from "@/lib/thematic-maps/legend-utils";
import { effectiveHexbinScale } from "@/lib/thematic-maps/hexbin-aggregate";
import { channelInputExpression, channelStopInput } from "@/lib/thematic-maps/viz-channel";
import type {
  FilterGroup,
  MissingDataMode,
  MastrEnergyType,
  ThematicConstraint,
  ThematicMapConfig,
  VizChannel,
  VizScale,
} from "@/lib/thematic-maps/types";

function prop(field: string): string {
  return pmtilesProp(field);
}

function numericProp(field: string): ExpressionSpecification {
  const key = prop(field);
  return ["to-number", ["get", key]] as ExpressionSpecification;
}

function containsFilter(pmtilesKey: string, rawValue: unknown): FilterSpecification {
  const needle = normalizeOperatorQuery(String(rawValue ?? ""));
  if (!needle) {
    return [">=", ["index-of", String(rawValue ?? ""), ["to-string", ["get", pmtilesKey]]], 0];
  }
  return [">=", ["index-of", needle, ["to-string", ["get", pmtilesKey]]], 0] as FilterSpecification;
}

function constraintToFilter(c: ThematicConstraint): FilterSpecification | null {
  const key = prop(c.field);

  if (c.field === "netzbetreiberName" && (c.operator === "contains" || c.operator === "=")) {
    const gridFilter = containsFilter("grid_operator_name", c.value);
    const zoneFilter = containsFilter("tso_zone_norm", c.value);
    return c.operator === "="
      ? ([
          "any",
          ["==", ["get", "grid_operator_name"], String(c.value ?? "")],
          ["==", ["get", "tso_zone_norm"], normalizeOperatorQuery(String(c.value ?? ""))],
        ] as FilterSpecification)
      : (["any", gridFilter, zoneFilter] as FilterSpecification);
  }

  if (c.field === "betreiberName" && (c.operator === "contains" || c.operator === "=")) {
    if (c.operator === "=") {
      return ["==", ["get", key], normalizeOperatorQuery(String(c.value ?? ""))] as FilterSpecification;
    }
    return containsFilter(key, c.value);
  }

  if (c.field === "regelzone" && (c.operator === "contains" || c.operator === "=")) {
    if (c.operator === "=") {
      return ["==", ["get", key], normalizeOperatorQuery(String(c.value ?? ""))] as FilterSpecification;
    }
    return containsFilter(key, c.value);
  }

  switch (c.operator) {
    case "is_set":
      return ["has", key];
    case "is_empty":
      return ["!", ["has", key]];
    case "=":
      return ["==", ["get", key], c.value as string | number | boolean];
    case "!=":
      return ["!=", ["get", key], c.value as string | number | boolean];
    case ">":
      return [">", numericProp(c.field), c.value as number];
    case ">=":
      return [">=", numericProp(c.field), c.value as number];
    case "<":
      return ["<", numericProp(c.field), c.value as number];
    case "<=":
      return ["<=", numericProp(c.field), c.value as number];
    case "between": {
      const [lo, hi] = c.value as number[];
      return [
        "all",
        [">=", numericProp(c.field), lo],
        ["<=", numericProp(c.field), hi],
      ];
    }
    case "in": {
      const vals = c.value as (string | number)[];
      return ["in", ["get", key], ["literal", vals]];
    }
    case "contains":
      return [">=", ["index-of", String(c.value ?? ""), ["to-string", ["get", key]]], 0];
    default:
      return null;
  }
}

function groupToFilter(group: FilterGroup): FilterSpecification | null {
  const parts = group.constraints
    .map(constraintToFilter)
    .filter((f): f is FilterSpecification => f !== null);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return ["all", ...parts] as FilterSpecification;
}

export function buildMapLibreFilter(config: ThematicMapConfig): FilterSpecification | undefined {
  const groups = config.filterGroups
    .map(groupToFilter)
    .filter((f): f is FilterSpecification => f !== null);
  if (groups.length === 0) return undefined;
  if (groups.length === 1) return groups[0];
  return ["any", ...groups] as FilterSpecification;
}

function missingFilter(field: string, mode: MissingDataMode): FilterSpecification | null {
  if (mode !== "hide") return null;
  const key = prop(field);
  return ["all", ["has", key], ["!=", ["to-string", ["get", key]], ""]] as FilterSpecification;
}

function interpolateColor(
  channel: VizChannel,
  energyType: MastrEnergyType,
  scaleOverride?: VizScale,
): ExpressionSpecification {
  const stops = resolveColorStops(channel, energyType);
  const scale = scaleOverride ?? channel.scale;
  const input = channelInputExpression(channel);
  const expr: unknown[] = ["interpolate", ["linear"], input];
  for (const stop of stops) {
    expr.push(channelValueToInterpolationInput(channel.field, stop.value, scale));
    expr.push(stop.color);
  }
  return expr as ExpressionSpecification;
}

export function buildCategoryMatchExpression(
  cfg: import("@/lib/thematic-maps/types").CategoryColorConfig,
): ExpressionSpecification {
  const key = pmtilesProp(cfg.field);
  // MapLibre match: ["match", input, label_or_labels, output, ..., fallback]
  // to-string stellt sicher, dass sowohl String- als auch Int-Speicherung matcht
  const expr: unknown[] = ["match", ["to-string", ["get", key]]];
  for (const cat of cfg.categories) {
    if (cat.match.length === 0) continue;
    // Werte als Strings normalisieren (PMTiles speichert Katalog-IDs als Strings)
    const labels = cat.match.map(String);
    // Einzelner Wert direkt, mehrere als Array
    expr.push(labels.length === 1 ? labels[0]! : labels);
    expr.push(cat.color);
  }
  expr.push(cfg.otherColor);
  return expr as ExpressionSpecification;
}

export function buildCircleColor(config: ThematicMapConfig): string | ExpressionSpecification {
  if (config.categoryColor) return buildCategoryMatchExpression(config.categoryColor);
  if (!config.color) return "#2563eb";
  return interpolateColor(config.color, vizEnergyType(config.energyType));
}

export function buildCircleRadius(config: ThematicMapConfig): ExpressionSpecification {
  const pointScale = config.pointScale ?? 1;
  if (!config.size) {
    return [
      "interpolate",
      ["linear"],
      ["zoom"],
      4,
      2 * pointScale,
      8,
      4 * pointScale,
      12,
      6 * pointScale,
    ] as ExpressionSpecification;
  }
  const ch = config.size;
  const input = channelInputExpression(ch);
  const minR = 2;
  const maxR = 24;
  const lo = channelStopInput(ch, vizEnergyType(config.energyType), 0);
  const hi = channelStopInput(ch, vizEnergyType(config.energyType), 1);
  const baseRadius: ExpressionSpecification = [
    "interpolate",
    ["linear"],
    input,
    lo,
    minR,
    hi,
    maxR,
  ] as ExpressionSpecification;
  // Kleine Punkte bei niedrigem Zoom etwas vergrößern, damit die Dichte sichtbar wird.
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    4,
    ["*", baseRadius, 0.45],
    8,
    ["*", baseRadius, 0.75],
    12,
    baseRadius,
    14,
    ["*", baseRadius, 1.15],
  ] as ExpressionSpecification;
}

export function buildCombinedFilter(config: ThematicMapConfig): FilterSpecification | undefined {
  const parts: FilterSpecification[] = [];
  const base = buildMapLibreFilter(config);
  if (base) parts.push(base);
  if (config.color && config.missingData === "hide") {
    const mf = missingFilter(config.color.field, config.missingData);
    if (mf) parts.push(mf);
  }
  if (config.size && config.missingData === "hide") {
    const mf = missingFilter(config.size.field, config.missingData);
    if (mf) parts.push(mf);
  }
  if (parts.length === 0) return undefined;
  if (parts.length === 1) return parts[0];
  return ["all", ...parts] as FilterSpecification;
}

function hexValueInput(
  channel: VizChannel,
  aggregate: NonNullable<ThematicMapConfig["hexbinAggregate"]>,
): ExpressionSpecification {
  const prop: ExpressionSpecification = ["to-number", ["get", "value"]];
  if (effectiveHexbinScale(channel, aggregate) === "log") {
    return [
      "max",
      0.001,
      ["ln", ["max", 0.001, prop]],
    ] as ExpressionSpecification;
  }
  return prop;
}

export function buildHexFillColor(config: ThematicMapConfig): string | ExpressionSpecification {
  if (!config.color) return "#4292c6";
  const aggregate = config.hexbinAggregate ?? "mean";
  const scale = effectiveHexbinScale(config.color, aggregate);
  const input = hexValueInput(config.color, aggregate);
  const stops = resolveColorStops(config.color, vizEnergyType(config.energyType));
  const expr: unknown[] = ["interpolate", ["linear"], input];
  for (const stop of stops) {
    expr.push(channelValueToInterpolationInput(config.color.field, stop.value, scale));
    expr.push(stop.color);
  }
  return expr as ExpressionSpecification;
}

export { defaultVizRange } from "@/lib/thematic-maps/legend-utils";
