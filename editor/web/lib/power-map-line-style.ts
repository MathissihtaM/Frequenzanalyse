import type { ExpressionSpecification } from "maplibre-gl";
import networkOverrides from "./map-network-overrides.json";

export const POWER_LINE_GEOMETRY_FILTER: ExpressionSpecification = ["==", ["geometry-type"], "LineString"];

function numericVoltage(field: string): ExpressionSpecification {
  // MapLibre 4 supports typeof at runtime but omits it from this TypeScript union.
  const valueType = ["typeof", ["get", field]] as unknown as ExpressionSpecification;
  return ["case", ["in", valueType, ["literal", ["number", "string"]]],
    ["to-number", ["get", field], -1], -1];
}

function validVoltage(value: ExpressionSpecification): ExpressionSpecification {
  return ["all", [">", value, 0], ["<=", value, Number.MAX_VALUE]];
}

const VOLTAGE = numericVoltage("voltage");
const VOLTAGE_V = numericVoltage("voltage_v");
const LINE_VOLTAGE: ExpressionSpecification = ["case", validVoltage(VOLTAGE), VOLTAGE, validVoltage(VOLTAGE_V), VOLTAGE_V, -1];
export const POWER_AT_LEAST_220_KV_FILTER: ExpressionSpecification = ["all",
  POWER_LINE_GEOMETRY_FILTER, [">=", LINE_VOLTAGE, 220_000]];

/** A documented class can place a line without inventing its nominal voltage. */
function knownVoltageClassFallback(voltageClass: "medium" | "low" | "high"): ExpressionSpecification {
  return ["all", ["<=", LINE_VOLTAGE, 0], ["==", ["get", "voltage_class"], voltageClass]];
}

export const POWER_DISTRIBUTION_MV_FILTER: ExpressionSpecification = ["any",
  ["all", [">=", LINE_VOLTAGE, 1000], ["<", LINE_VOLTAGE, 50000]], knownVoltageClassFallback("medium")];
export const POWER_DISTRIBUTION_LV_FILTER: ExpressionSpecification = ["any",
  ["all", [">", LINE_VOLTAGE, 0], ["<", LINE_VOLTAGE, 1000]], knownVoltageClassFallback("low")];
export const POWER_KNOWN_CLASS_HV_FILTER: ExpressionSpecification = knownVoltageClassFallback("high");

function reviewedIds(releaseId: string | undefined, ids: readonly string[]): ExpressionSpecification {
  return releaseId === networkOverrides.release_id && ids.length
    ? ["match", ["string", ["get", "canonical_id"], ""], [...ids], true, false]
    : ["literal", false];
}

/** DC must have high voltage; zero Hz alone also occurs in tram/rail networks. */
export function buildHvdcLineFilter(releaseId?: string): ExpressionSpecification {
  const current: ExpressionSpecification = ["downcase", ["to-string", ["coalesce", ["get", "current_type"], ["get", "current"], ""]]];
  const frequency: ExpressionSpecification = ["coalesce", ["get", "frequency_hz"], ["get", "frequency"], -1];
  const frequencyNumber: ExpressionSpecification = ["to-number", frequency, -1];
  const frequencyText: ExpressionSpecification = ["downcase", ["to-string", frequency]];
  const dcFrequency: ExpressionSpecification = ["any", ["==", frequencyNumber, 0],
    ["in", frequencyText, ["literal", ["0 hz", "0hz", "0;0", "0.0 hz"]]]];
  const hasMixedFrequencies: ExpressionSpecification = ["all", ["in", ";", frequencyText], ["!", dcFrequency]];
  const explicitDc: ExpressionSpecification = ["all", ["in", current, ["literal", ["dc", "direct_current", "direct current"]]],
    ["<=", frequencyNumber, 0], ["!", hasMixedFrequencies]];
  const pureDc: ExpressionSpecification = ["all",
    ["!", ["in", current, ["literal", ["ac", "mixed", "conflict"]]]], ["any", explicitDc, dcFrequency]];
  return ["all", POWER_LINE_GEOMETRY_FILTER,
    [">=", ["to-number", ["coalesce", ["get", "voltage"], ["get", "voltage_v"]], -1], 50000],
    ["any", pureDc, reviewedIds(releaseId, networkOverrides.hvdc_canonical_ids)],
  ];
}

export function buildActiveNetworkFilter(releaseId?: string): ExpressionSpecification {
  const projected = networkOverrides as typeof networkOverrides & { excluded_planned_canonical_ids?: string[] };
  return ["!", reviewedIds(releaseId, projected.excluded_planned_canonical_ids ?? [])];
}
