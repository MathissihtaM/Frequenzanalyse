import "@/lib/i18n/ns/mastr";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import type { HexbinAggregate, MastrEnergyType, VizChannel, VizScale } from "@/lib/thematic-maps/types";
import { resolveChannelRange } from "@/lib/thematic-maps/legend-utils";
import { HEXBIN_DENSITY_RANGE_BY_TYPE } from "@/lib/thematic-maps/hexbin-density";

const SUMMABLE_FIELDS = new Set([
  "bruttoleistungKw",
  "nettonennleistungKw",
  "thermischeLeistungKw",
  "anzahlModule",
  "nutzbareSpeicherkapazitaet",
]);

export function isSummableHexField(field: string): boolean {
  return SUMMABLE_FIELDS.has(field);
}

export function defaultHexbinAggregate(field: string): HexbinAggregate {
  return field === "bruttoleistungKw" ? "sum" : "mean";
}

export function hexbinAggregateSymbol(aggregate: HexbinAggregate): string {
  if (aggregate === "sum") return "Σ";
  if (aggregate === "median") return "Median";
  return "Ø";
}

export function hexbinAggregateLabel(aggregate: HexbinAggregate, locale: SupportedLocale = getClientLocale()): string {
  return translate(`mastr.aggregate_${aggregate}` as TranslationKey, locale);
}

export function resolveHexbinChannelRange(
  channel: VizChannel,
  energyType: MastrEnergyType,
  aggregate: HexbinAggregate,
): { min: number; max: number } {
  if (aggregate === "mean" || aggregate === "median") {
    return resolveChannelRange(channel, energyType);
  }
  switch (channel.field) {
    case "bruttoleistungKw":
    case "nettonennleistungKw":
    case "thermischeLeistungKw": {
      // Leistungsdichte pro Hex-Zelle (kW/km²), zoom-stabiler als reine Summe.
      return HEXBIN_DENSITY_RANGE_BY_TYPE[energyType] ?? { min: 2, max: 300 };
    }
    case "anzahlModule":
      return { min: 100, max: 50_000 };
    case "nutzbareSpeicherkapazitaet":
      return { min: 10_000, max: 2_000_000 };
    default:
      return resolveChannelRange(channel, energyType);
  }
}

export function effectiveHexbinScale(
  channel: VizChannel,
  aggregate: HexbinAggregate,
): VizScale {
  if (aggregate !== "sum") return channel.scale;
  if (
    channel.field === "bruttoleistungKw" ||
    channel.field === "nettonennleistungKw" ||
    channel.field === "thermischeLeistungKw" ||
    channel.field === "nutzbareSpeicherkapazitaet"
  ) {
    return "log";
  }
  return channel.scale;
}

export function hexbinStopInput(
  channel: VizChannel,
  energyType: MastrEnergyType,
  aggregate: HexbinAggregate,
  t: number,
): number {
  const { min, max } = resolveHexbinChannelRange(channel, energyType, aggregate);
  const scale = effectiveHexbinScale(channel, aggregate);
  if (scale === "log") {
    const logMin = Math.log(Math.max(0.001, min));
    const logMax = Math.log(Math.max(0.001, max));
    return logMin + t * (logMax - logMin);
  }
  return min + t * (max - min);
}

export function hexbinStopDisplayValue(
  channel: VizChannel,
  energyType: MastrEnergyType,
  aggregate: HexbinAggregate,
  t: number,
): number {
  const { min, max } = resolveHexbinChannelRange(channel, energyType, aggregate);
  const scale = effectiveHexbinScale(channel, aggregate);
  if (scale === "log") {
    const logMin = Math.log(Math.max(0.001, min));
    const logMax = Math.log(Math.max(0.001, max));
    return Math.exp(logMin + t * (logMax - logMin));
  }
  return min + t * (max - min);
}
