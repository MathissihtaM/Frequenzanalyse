import "@/lib/i18n/ns/mastr";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { colorsFromPaletteForCount } from "@/lib/thematic-maps/palettes";

export { colorsFromPaletteForCount };
import type { VizChannel, VizColorStop, VizScale } from "@/lib/thematic-maps/types";
import { isYearField } from "@/lib/thematic-maps/viz-channel";

const POWER_FIELDS = new Set([
  "bruttoleistungKw",
  "nettonennleistungKw",
  "thermischeLeistungKw",
]);

export function isPowerField(field: string): boolean {
  return POWER_FIELDS.has(field);
}

export function colorStopUnitLabel(field: string, locale: SupportedLocale = getClientLocale()): string {
  if (isPowerField(field)) return "MW";
  if (field === "nutzbareSpeicherkapazitaet") return "MWh";
  if (field === "nabenhoehe" || field === "rotordurchmesser") return "m";
  if (isYearField(field)) return translate("mastr.year" as TranslationKey, locale);
  return "";
}

/** Wert für UI-Eingabe (z. B. kW → MW). */
export function colorStopToEditorValue(field: string, value: number): number {
  if (isPowerField(field)) return value / 1000;
  if (field === "nutzbareSpeicherkapazitaet") return value / 1000;
  return value;
}

/** UI-Eingabe zurück in Speicher-Einheit. */
export function editorValueToColorStop(field: string, display: number): number {
  if (isPowerField(field)) return display * 1000;
  if (field === "nutzbareSpeicherkapazitaet") return display * 1000;
  return display;
}


export function channelValueToInterpolationInput(
  field: string,
  value: number,
  scale: VizScale,
): number {
  if (isYearField(field)) return value;
  if (scale === "log") return Math.max(0.001, Math.log(Math.max(0.001, value)));
  return value;
}

export function gradientPreviewCss(stops: VizColorStop[]): string {
  if (stops.length === 0) return "transparent";
  if (stops.length === 1) return stops[0]!.color;
  const parts = stops.map((s, i) => {
    const pct = (i / (stops.length - 1)) * 100;
    return `${s.color} ${pct}%`;
  });
  return `linear-gradient(to bottom, ${parts.join(", ")})`;
}

export function syncChannelMinMaxFromStops(channel: VizChannel): VizChannel {
  const stops = channel.colorStops;
  if (!stops?.length) return channel;
  const byValue = [...stops].sort((a, b) => a.value - b.value);
  return {
    ...channel,
    colorStops: stops,
    min: byValue[0]!.value,
    max: byValue[byValue.length - 1]!.value,
    colors: [byValue[0]!.color, byValue[byValue.length - 1]!.color],
  };
}
