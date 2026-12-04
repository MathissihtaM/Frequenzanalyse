import "@/lib/i18n/ns/catalog";
import "@/lib/i18n/ns/map";
import {
  BASEMAP_LAYER_TOGGLE_OPTIONS,
  ENERGY_TYPE_FILTER_OPTIONS,
  GEN_RADIUS_SCALE_OPTIONS,
  LAYER_LABEL_KEYS,
  PGM_WEB_MAP_STYLE_OPTIONS,
  type BasemapLayerToggleKey,
  type EnergyTypeFilterKey,
  type GenRadiusScaleMode,
  type PgmWebMapStyleId,
} from "@/figures/power-grid-config";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { translate } from "@/lib/i18n/translate";
import { MAPS_BUILTIN_ENTRIES } from "@/lib/maps-sidebar-builtin";
import { getPresetBySlug } from "@/lib/thematic-maps/presets";
import type { ThematicMapPreset } from "@/lib/thematic-maps/types";

function mapKey(leaf: string): TranslationKey {
  return `map.${leaf}` as TranslationKey;
}

export function getLayerLabel(id: string, locale: SupportedLocale = "de"): string {
  const leaf = LAYER_LABEL_KEYS[id];
  if (leaf) return translate(mapKey(leaf), locale);
  return id;
}

export function getLayerGroupTitle(groupKey: string, locale: SupportedLocale = "de"): string {
  return translate(mapKey(`group_${groupKey}`), locale);
}

export function getGenRadiusScaleLabel(id: GenRadiusScaleMode, locale: SupportedLocale = "de"): string {
  const opt = GEN_RADIUS_SCALE_OPTIONS.find((o) => o.id === id);
  if (!opt) return id;
  return translate(mapKey(opt.labelKey), locale);
}

export function getEnergyTypeLabel(key: EnergyTypeFilterKey, locale: SupportedLocale = "de"): string {
  const opt = ENERGY_TYPE_FILTER_OPTIONS.find((o) => o.key === key);
  if (!opt) return key;
  return translate(mapKey(opt.labelKey), locale);
}

export function getMapStyleLabel(id: PgmWebMapStyleId, locale: SupportedLocale = "de"): string {
  const opt = PGM_WEB_MAP_STYLE_OPTIONS.find((o) => o.id === id);
  if (!opt) return id;
  return translate(mapKey(opt.labelKey), locale);
}

export function getBasemapLayerToggleLabel(
  key: BasemapLayerToggleKey,
  locale: SupportedLocale = "de",
): string {
  const opt = BASEMAP_LAYER_TOGGLE_OPTIONS.find((o) => o.key === key);
  if (!opt) return key;
  return translate(mapKey(opt.labelKey), locale);
}

export function localizeThematicPreset(
  preset: ThematicMapPreset,
  locale: SupportedLocale,
): ThematicMapPreset {
  if (locale === "de") return preset;
  const nameKey = `catalog.preset_${preset.slug}_name` as TranslationKey;
  const descriptionKey = `catalog.preset_${preset.slug}_description` as TranslationKey;
  const name = translate(nameKey, locale);
  const description = translate(descriptionKey, locale);
  return { ...preset, name: name === nameKey ? preset.name : name, description: description === descriptionKey ? preset.description : description };
}

export function getLocalizedPresetName(slug: string, locale: SupportedLocale): string {
  const preset = getPresetBySlug(slug);
  if (!preset) return slug;
  return localizeThematicPreset(preset, locale).name;
}

export function getLocalizedBuiltinName(slug: string, locale: SupportedLocale): string {
  const entry = MAPS_BUILTIN_ENTRIES.find((b) => b.slug === slug);
  if (!entry) return slug;
  if (locale === "de") return entry.name;
  const key = `catalog.builtin_${slug}` as TranslationKey;
  const name = translate(key, locale);
  return name === key ? entry.name : name;
}

/** Localize a sidebar/manage entry name from its href (templates + built-ins). User map names pass through. */
export function localizeMapEntryName(
  name: string,
  href: string,
  locale: SupportedLocale,
): string {
  if (locale === "de") return name;
  const tplSlug = href.match(/\/maps\/templates\/([^/?]+)/)?.[1];
  if (tplSlug) return getLocalizedPresetName(tplSlug, locale);
  const builtin = MAPS_BUILTIN_ENTRIES.find(
    (b) => b.href === href || href.startsWith(`${b.href}?`) || href.startsWith(`${b.href}#`),
  );
  if (builtin) return getLocalizedBuiltinName(builtin.slug, locale);
  return name;
}
