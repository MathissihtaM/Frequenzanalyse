import { formatDecimal, formatPowerKw } from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { formatDetailRow } from "@/lib/mastr-detail-display";
import { fieldDefFor, pmtilesProp } from "./field-registry";
import type { ThematicMapConfig } from "./types";

/** Show the actual fields encoded by this map, using tile data before details load. */
export function thematicPopupMetrics(
  config: ThematicMapConfig,
  properties: Record<string, unknown>,
  detail: Record<string, unknown> | null,
  locale: SupportedLocale,
): { label: string; value: string }[] {
  const fields = new Set([
    config.categoryColor?.field ?? config.color?.field,
    config.size?.field,
  ].filter((field): field is string => Boolean(field)));

  return [...fields].flatMap((field) => {
    const definition = fieldDefFor(config.energyType, field, locale);
    if (!definition) return [];
    const present = (value: unknown) => value != null && (typeof value !== "string" || value.trim() !== "");
    const tileValue = properties[pmtilesProp(field)] ?? properties[field];
    // Retain the value used to draw the map when the detail document arrives.
    const raw = present(tileValue) ? tileValue : detail?.[field];
    let value = "—";
    if (present(raw)) {
      if (definition.kind === "number") {
        const number = Number(raw);
        if (Number.isFinite(number)) {
          if (field.endsWith("Kw")) value = formatPowerKw(number, locale);
          else if (field === "nabenhoehe" || field === "rotordurchmesser") value = `${formatDecimal(number, 2, locale)} m`;
          else if (field === "nutzbareSpeicherkapazitaet") value = `${formatDecimal(number, 2, locale)} kWh`;
          else value = formatDecimal(number, 2, locale);
        }
      } else if (field === "inbetriebnahme") {
        const year = /^\d{4}/.exec(String(raw))?.[0];
        value = year ?? "—";
      } else {
        value = formatDetailRow(field, raw, field === "energy_type" ? "tile" : "firestore", locale).value;
      }
    }
    return [{ label: definition.label.replace(/\s*\((?:m|kW|kWh)\)$/, ""), value }];
  });
}
