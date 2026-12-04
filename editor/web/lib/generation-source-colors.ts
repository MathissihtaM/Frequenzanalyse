import "@/lib/i18n/ns/catalog";
/**
 * Canonical PSR (B01–B20) colors — see shared/generation-source-colors.json and docs/GENERATION_SOURCE_COLORS.md.
 */

import palette from "../../shared/generation-source-colors.json";
import { PSR_ORDER } from "@/lib/psr-labels-de";
import { translate } from "@/lib/i18n/translate";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import type { SupportedLocale } from "@/lib/i18n/locales";

export type GenerationSourceGroup = "renewable" | "fossil" | "nuclear" | "storage" | "other";

export type GenerationSourceMeta = {
  labelDe: string;
  labelEn: string;
  color: string;
  group: GenerationSourceGroup;
};

const sources = palette.sources as Record<string, GenerationSourceMeta>;
const groups = palette.groups as Record<GenerationSourceGroup, string>;

export const GENERATION_SOURCE_COLORS = sources;
export const GENERATION_GROUP_COLORS = groups;

export function getPsrColor(psr: string): string {
  return sources[psr]?.color ?? "#737373";
}

export function getPsrLabelDe(psr: string): string {
  return sources[psr]?.labelDe ?? psr;
}

export function getPsrLabelEn(psr: string): string {
  return sources[psr]?.labelEn ?? psr;
}

export function getPsrGroup(psr: string): GenerationSourceGroup {
  return sources[psr]?.group ?? "other";
}

export function getPsrGroupColor(psr: string): string {
  return groups[getPsrGroup(psr)];
}

export function getPsrLabel(psr: string, locale: SupportedLocale = "de"): string {
  if (!sources[psr]) return psr;
  return translate(`catalog.psr_${psr}` as TranslationKey, locale);
}

/** Multi-series config helper for `generation/actual/{PSR}.json` paths. */
export function psrActualSeriesConfig(
  psr: string,
  dataKey?: string,
  locale: SupportedLocale = "de",
): { path: string; dataKey: string; label: string; color: string } {
  return {
    path: `generation/actual/${psr}.json`,
    dataKey: dataKey ?? `psr_${psr}`,
    label: getPsrLabel(psr, locale),
    color: getPsrColor(psr),
  };
}

export function allPsrActualSeriesConfigs(locale: SupportedLocale = "de"): ReturnType<typeof psrActualSeriesConfig>[] {
  return PSR_ORDER.map((psr) => psrActualSeriesConfig(psr, undefined, locale));
}

export const SOLAR_PSR_COLOR = getPsrColor("B16");
export const WIND_ONSHORE_PSR_COLOR = getPsrColor("B19");
export const WIND_OFFSHORE_PSR_COLOR = getPsrColor("B18");

const INSTALLED_POWER_PSR: Record<string, string> = {
  biomass: "B01",
  nuclear: "B14",
  solar: "B16",
  solar_ac: "B16",
  solar_dc: "B16",
  wind_onshore: "B19",
  wind_offshore: "B18",
  hydro: "B12",
  hydro_pumped_storage: "B10",
  fossil_gas: "B04",
  fossil_hard_coal: "B05",
  fossil_brown_coal___lignite: "B02",
  fossil_oil: "B06",
  "other_non-renewable": "B20",
};

/** PSR code behind a generation blob path, or null for non-generation series. */
export function psrForBlobPath(path: string): string | null {
  const p = path.replace(/^zones\/[^/]+\//, "");
  const actual = /^generation\/actual\/(B\d\d)(?:[_.]|$)/.exec(p);
  if (actual) return sources[actual[1]!] ? actual[1]! : null;
  if (/^generation\/consumption\/hydro_pumped_storage/.test(p)) return "B10";
  const forecast = /^generation\/forecast\/(solar|wind_onshore|wind_offshore)_/.exec(p);
  if (forecast) return forecast[1] === "solar" ? "B16" : forecast[1] === "wind_onshore" ? "B19" : "B18";
  const installed = /^generation\/installed_power\/([^/]+)\.json$/.exec(p);
  if (installed) return INSTALLED_POWER_PSR[installed[1]!] ?? null;
  return null;
}

/** Mix a hex colour with white (amount 0–1) for a second series of the same generation type. */
function lighten(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)];
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Gives generation series the canonical PSR colour (first series of a type), lighter shades for
 * further series of the same type (e.g. day-ahead vs. intraday), and leaves other series unchanged.
 */
export function withCanonicalGenerationColors<T extends { path: string; color: string }>(series: readonly T[]): T[] {
  const seen = new Map<string, number>();
  return series.map((s) => {
    const psr = psrForBlobPath(s.path);
    if (!psr) return s;
    const n = seen.get(psr) ?? 0;
    seen.set(psr, n + 1);
    const base = getPsrColor(psr);
    return { ...s, color: n === 0 ? base : lighten(base, Math.min(0.6, 0.3 * n)) };
  });
}
