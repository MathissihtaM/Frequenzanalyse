import "@/lib/i18n/ns/catalog";
import type { CatalogEntry } from "@/lib/data-catalog-types";
import { getPsrLabel } from "@/lib/generation-source-colors";
import {
  flowExportLabel,
  flowImportLabel,
} from "@/lib/entsoe-neighbor-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { formatZoneCode, zoneLabel, zoneSlug } from "@/lib/zone-labels";

import { CATALOG_SOURCE_LABEL_KEYS } from "@/lib/i18n/catalog-source-label-keys.generated";
import { CATALOG_PHRASES } from "@/lib/i18n/catalog-phrases.generated";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { statisticsSourceName } from "@/lib/statistics-source-names";

function catalogMessage(leaf: string, locale: SupportedLocale, params?: Record<string, string>): string {
  return translate(`catalog.${leaf}` as TranslationKey, locale, params);
}

function applyPhraseMap(label: string, locale: SupportedLocale): string {
  let out = label;
  for (const [source, leaf] of CATALOG_PHRASES) {
    if (out.includes(source)) {
      const leading = source.match(/^\s*/)?.[0] ?? "";
      const trailing = source.match(/\s*$/)?.[0] ?? "";
      const replacement = `${leading}${catalogMessage(leaf, locale).trim()}${trailing}`;
      out = out.split(source).join(replacement);
    }
  }
  return out;
}

function localizeCatalogLabelForEntry(entry: CatalogEntry, locale: SupportedLocale): string {
  if (locale === "de") return entry.label;
  const border = entry.blobPath.match(/^international\/physical_flows\/(export_to|import_from)_([A-Z0-9_]+)\.json$/);
  if (border) return border[1] === "export_to"
    ? flowExportLabel(border[2]!, locale)
    : flowImportLabel(border[2]!, locale);
  const fullKey = CATALOG_SOURCE_LABEL_KEYS[entry.label];
  if (fullKey) return catalogMessage(fullKey, locale);

  const psrMatch = entry.id.match(/^gen\.(B\d{2})$/);
  if (psrMatch) {
    const psr = psrMatch[1]!;
    if (entry.label.startsWith("Ist-Erzeugung")) {
      return catalogMessage("actualGeneration", locale, { source: getPsrLabel(psr, locale) });
    }
  }

  const fcMatch = entry.id.match(/^gen\.fc(WindOn|WindOff|Solar)(Da|Id)$/);
  if (fcMatch) {
    const [, kind, horizon] = fcMatch;
    const fuel = getPsrLabel(kind === "Solar" ? "B16" : kind === "WindOn" ? "B19" : "B18", locale);
    const h = catalogMessage(horizon === "Da" ? "dayAhead" : "intraday", locale);
    return catalogMessage("generationForecast", locale, { source: fuel, horizon: h });
  }

  const entryKeys: Record<string, string> = {
    "load.total": "load_total", "load.fcDa": "load_fcDa", "load.fcWeek": "load_fcWeek",
    "load.fcMonth": "load_fcMonth", "load.fcYear": "load_fcYear", "mkt.da": "mkt_da",
    "mkt.intradayIx": "mkt_intradayIx", "grid.nrvMin": "grid_nrvMin",
  };
  if (entryKeys[entry.id]) return catalogMessage(entryKeys[entry.id]!, locale);

  return applyPhraseMap(entry.label, locale);
}

export function localizeCatalogLabel(label: string, locale: SupportedLocale): string {
  if (locale === "de") return label;
  const fullKey = CATALOG_SOURCE_LABEL_KEYS[label];
  return fullKey ? catalogMessage(fullKey, locale) : applyPhraseMap(label, locale);
}

export function localizeCatalogGroup(group: string | undefined, locale: SupportedLocale): string {
  if (!group || locale === "de") return group ?? "";
  const key = `catalog.group_${group}` as TranslationKey;
  const localized = translate(key, locale);
  return localized === key ? group : localized;
}

/** Catalog label with bidding-zone code suffix, e.g. „Ist-Erzeugung Solar (DE-LU)“. */
export function catalogLabelWithZone(
  label: string,
  zone: string,
  locale: SupportedLocale,
): string {
  const localized = localizeCatalogLabel(label, locale);
  const code = formatZoneCode(zone, locale);
  if (localized.includes(`(${code})`)) return localized;
  return `${localized} (${code})`;
}

export function localizeCatalogEntry(entry: CatalogEntry, locale: SupportedLocale): CatalogEntry {
  if (entry.blobPath.startsWith("lokal/")) return entry;
  const statisticsName = statisticsSourceName(entry.blobPath, locale);
  const base = statisticsName ?? localizeCatalogLabelForEntry(entry, locale);
  const code = formatZoneCode(entry.zone, locale);
  const label = statisticsName ? `${base} (${code})` : catalogLabelWithZone(base, entry.zone, locale);
  const group = entry.group ? localizeCatalogGroup(entry.group, locale) : entry.group;
  return { ...entry, label, group, shortLabel: statisticsName ?? localizeCatalogLabel(entry.shortLabel, locale) };
}

/**
 * Current statistics names take precedence over stale backend/cache titles.
 */
export function getCatalogDisplayLabel(
  entry: CatalogEntry,
  locale: SupportedLocale,
  cachedBlobTitle?: string | null,
): string {
  if (entry.blobPath.startsWith("lokal/")) return entry.label;
  const localized = localizeCatalogEntry(entry, locale).label;
  if (!statisticsSourceName(entry.blobPath, locale) && locale === "de" && cachedBlobTitle?.trim()) {
    return cachedBlobTitle.trim();
  }
  return localized;
}

/** Legend / UI display name for an explorer variable from a catalog entry. */
export function buildVariableDisplayName(entry: CatalogEntry, locale: SupportedLocale): string {
  return localizeCatalogEntry(entry, locale).label;
}

/** Localize a blob JSON title when no catalog entry is available. */
export function localizeBlobTitle(title: string, locale: SupportedLocale): string {
  if (locale === "de") return title;

  let out = title;
  const exportMatch = out.match(/\bExport nach ([A-Z]{2}(?:_\d)?)\b/);
  if (exportMatch) {
    out = out.replace(
      /\bExport nach [A-Z]{2}(?:_\d)?\b/,
      flowExportLabel(exportMatch[1]!, locale),
    );
  }
  const importMatch = out.match(/\bImport von ([A-Z]{2}(?:_\d)?)\b/);
  if (importMatch) {
    out = out.replace(
      /\bImport von [A-Z]{2}(?:_\d)?\b/,
      flowImportLabel(importMatch[1]!, locale),
    );
  }

  const zoneParen = out.match(/\(([A-Z]{2}(?:_\d)?)\)/g);
  if (zoneParen) {
    for (const m of zoneParen) {
      const zone = m.slice(1, -1);
      out = out.split(m).join(`(${formatZoneCode(zone, locale)})`);
    }
  }

  return localizeCatalogLabel(out, locale);
}

/** ASCII variable identifier including zone slug, e.g. at_solar, de_lu_erzeugung_gesamt. */
export function suggestVariableNameFromCatalog(entry: CatalogEntry): string {
  const z = zoneSlug(entry.zone);
  const raw = entry.shortLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  const base = entry.blobPath.startsWith("lokal/") ? raw : raw ? `${z}_${raw}` : z;
  return base.slice(0, 48) || "serie";
}

export function catalogDescriptionTemplate(
  locale: SupportedLocale,
  zone: string,
  source: string,
  detail?: string,
): string {
  const code = formatZoneCode(zone, locale);
  const name = zoneLabel(zone, locale);
  const base = catalogMessage("description", locale, { name, code, source });
  return detail ? `${base} ${detail}` : base;
}
