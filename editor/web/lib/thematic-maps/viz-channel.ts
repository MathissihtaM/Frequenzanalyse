import type { ExpressionSpecification } from "maplibre-gl";

import { pmtilesProp } from "@/lib/thematic-maps/field-registry";
import { resolveChannelRange } from "@/lib/thematic-maps/legend-utils";
import type { MastrEnergyType, VizChannel } from "@/lib/thematic-maps/types";

export function isYearField(field: string): boolean {
  return field === "inbetriebnahme";
}

function prop(field: string): string {
  return pmtilesProp(field);
}

function numericProp(field: string): ExpressionSpecification {
  const key = prop(field);
  return ["to-number", ["get", key]] as ExpressionSpecification;
}

/** MapLibre-Ausdruck für den Skalen-Input (inkl. Jahr aus Datum, log-Transform). */
export function channelInputExpression(channel: VizChannel): ExpressionSpecification {
  if (isYearField(channel.field)) {
    const key = prop(channel.field);
    return ["to-number", ["slice", ["to-string", ["get", key]], 0, 4]] as ExpressionSpecification;
  }
  if (channel.scale === "log") {
    return ["max", 0.001, ["ln", ["max", 0.001, numericProp(channel.field)]]] as ExpressionSpecification;
  }
  return numericProp(channel.field);
}

/** Interpolations-Stopp in Input-Raum (linear oder ln). */
export function channelStopInput(
  channel: VizChannel,
  energyType: MastrEnergyType,
  t: number,
): number {
  const { min, max } = resolveChannelRange(channel, energyType);
  if (channel.scale === "log") {
    const logMin = Math.log(Math.max(0.001, min));
    const logMax = Math.log(Math.max(0.001, max));
    return logMin + t * (logMax - logMin);
  }
  return min + t * (max - min);
}

/** Anzuzeigender Datenwert für Legende (immer im Originalmaßstab). */
export function channelStopDisplayValue(
  channel: VizChannel,
  energyType: MastrEnergyType,
  t: number,
): number {
  const { min, max } = resolveChannelRange(channel, energyType);
  if (channel.scale === "log") {
    const logMin = Math.log(Math.max(0.001, min));
    const logMax = Math.log(Math.max(0.001, max));
    return Math.exp(logMin + t * (logMax - logMin));
  }
  return min + t * (max - min);
}
