/**
 * Shared layer config for PowerGridMap and the /map/settings settings page.
 * Must NOT import maplibre or any browser-only modules.
 */
import type { FilterSpecification } from "maplibre-gl";
import generationPalette from "../../shared/generation-source-colors.json";

/** i18n keys under `map.layer_*` — resolve via `getLayerLabel()` / `translate()`. */
export const LAYER_LABEL_KEYS: Record<string, string> = {
  lines_hv_plus: "layer_lines_hv_plus",
  lines_hv: "layer_lines_hv",
  lines_voltage_class: "layer_lines_voltage_class",
  lines_hvdc: "layer_lines_hvdc",
  lines_mv_high: "layer_lines_mv_high",
  lines_mv: "layer_lines_mv",
  lines_lv: "layer_lines_lv",
  lines_distribution_mv: "layer_lines_distribution_mv",
  gen_xlarge: "layer_gen_xlarge",
  gen_wind_farm: "layer_gen_wind_farm",
  gen_solar_farm: "layer_gen_solar_farm",
  gen_large: "layer_gen_large",
  gen_medium: "layer_gen_medium",
  gen_small: "layer_gen_small",
  gen_offshore: "layer_gen_offshore",
  substations: "layer_substations",
  converters: "layer_converters",
  transformers: "layer_transformers",
  towers: "layer_towers",
  gen_osm_xlarge: "layer_gen_osm_xlarge",
  gen_osm_large: "layer_gen_osm_large",
  gen_osm_medium: "layer_gen_osm_medium",
  gen_osm_small: "layer_gen_osm_small",
  tyndp2024_fill: "layer_tyndp2024_fill",
  tyndp2024_line: "layer_tyndp2024_line",
  tyndp2024_point: "layer_tyndp2024_point",
  netzausbau_trassen_solid: "layer_netzausbau_trassen_solid",
  netzausbau_trassen_dash: "layer_netzausbau_trassen_dash",
  netzausbau_offshore: "layer_netzausbau_offshore",
  netzausbau_nvp: "layer_netzausbau_nvp",
};

export const LAYER_GROUP_LINES = "lines";
export const LAYER_GROUP_GENERATORS = "generators";
export const LAYER_GROUP_GRID_INFRA = "gridInfra";
export const LAYER_GROUP_OSM_GENERATORS = "osmGenerators";

export const LAYER_GROUPS: { groupKey: string; ids: string[] }[] = [
  {
    groupKey: LAYER_GROUP_LINES,
    ids: ["lines_hv_plus", "lines_hv", "lines_hvdc", "lines_voltage_class", "lines_mv_high", "lines_mv", "lines_distribution_mv", "lines_lv"],
  },
  {
    groupKey: LAYER_GROUP_GENERATORS,
    ids: ["gen_xlarge", "gen_offshore", "gen_wind_farm", "gen_solar_farm", "gen_large", "gen_medium", "gen_small"],
  },
  {
    groupKey: LAYER_GROUP_GRID_INFRA,
    ids: ["substations", "converters", "transformers", "towers"],
  },
  {
    groupKey: LAYER_GROUP_OSM_GENERATORS,
    ids: ["gen_osm_xlarge", "gen_osm_large", "gen_osm_medium", "gen_osm_small"],
  },
];

/** Gruppen für `/map/settings`: nur **Leitungen** (keine Erzeuger-MW-Bände, keine Netzinfrastruktur). */
export const LAYER_GROUPS_KARTE_EINSTELLUNGEN = LAYER_GROUPS.filter(
  (g) => g.groupKey !== LAYER_GROUP_GENERATORS && g.groupKey !== LAYER_GROUP_GRID_INFRA,
);

/** Nur diese Layer-IDs werden in den Einstellungen geschaltet und in `pgm-layer-visibility` persistiert. */
export const LAYER_IDS_KARTE_EINSTELLUNGEN: readonly string[] =
  LAYER_GROUPS_KARTE_EINSTELLUNGEN.flatMap((g) => g.ids);

const LAYER_IDS_KARTE_EINSTELLUNGEN_SET = new Set(LAYER_IDS_KARTE_EINSTELLUNGEN);

export const LAYER_VIS_KEY = "pgm-layer-visibility";

export const PGM_MAP_LEGEND_OPEN_KEY = "pgm-map-legend-open";

export function readMapLegendOpenPref(fallback = true): boolean {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(PGM_MAP_LEGEND_OPEN_KEY);
    if (raw === null) return fallback;
    return raw !== "false";
  } catch {
    return fallback;
  }
}

export function writeMapLegendOpenPref(open: boolean): void {
  try {
    localStorage.setItem(PGM_MAP_LEGEND_OPEN_KEY, open ? "true" : "false");
  } catch {
    // ignore
  }
}

/** Einheitliche Event-Bezeichnung: Karte/settings lesen localStorage neu aus (gleicher Tab). */
export const PGM_SETTINGS_CHANGED_EVENT = "pgm-settings-changed";

/** Skalierung Erzeugerkreise: Standard je Layer-Band; optional linear einheitlich oder logarithmisch. */
export type GenRadiusScaleMode = "log_area" | "linear_sqrt" | "per_layer";

export const GEN_RADIUS_SCALE_KEY = "pgm-gen-radius-scale";

/** Tippecanoe-`maxzoom` von `power.pmtiles` — mit `tiles/README.md` / Backend-Header abstimmen. */
export const POWER_PMTILES_MAX_ZOOM = 14;

/**
 * Grobe Europa-Grenze für `world-*`-Layer (MapLibre `within`-Filter).
 * OSM-Welt (`power-world.pmtiles`) nur **außerhalb** — in Europa bleibt `power.pmtiles`.
 */
export const POWER_WORLD_EUROPE_EXCLUSION_GEOMETRY = {
  type: "Polygon" as const,
  coordinates: [
    [
      [-25, 34],
      [45, 34],
      [45, 72],
      [-25, 72],
      [-25, 34],
    ],
  ],
};

/** Russland: Welt-OSM trotz Europa-Rechteck anzeigen (nicht in `power.pmtiles`). */
export const POWER_WORLD_RUSSIA_INCLUSION_GEOMETRY = {
  type: "Polygon" as const,
  coordinates: [
    [
      [19, 41],
      [180, 41],
      [180, 82],
      [19, 82],
      [19, 41],
    ],
  ],
};

export const GEN_RADIUS_SCALE_DEFAULT: GenRadiusScaleMode = "per_layer";

export const GEN_RADIUS_SCALE_OPTIONS: {
  id: GenRadiusScaleMode;
  labelKey: string;
}[] = [
  {
    id: "per_layer",
    labelKey: "genRadius_perLayer",
  },
  {
    id: "linear_sqrt",
    labelKey: "genRadius_linearSqrt",
  },
  {
    id: "log_area",
    labelKey: "genRadius_logArea",
  },
];

/** UI + MapLibre-Filter (`energy_type` in den Kacheln). pv/solar = gemeinsam „Photovoltaik“.
 * Farben = Diagramm-Palette (`shared/generation-source-colors.json`, PSR B01–B20), damit Karte und Plots gleich aussehen. */
export const ENERGY_TYPE_FILTER_OPTIONS = [
  { key: "wind", labelKey: "energy_wind", color: "#38bdf8", values: ["wind"] },
  { key: "pv", labelKey: "energy_pv", color: "#eab308", values: ["pv", "solar"] },
  { key: "biomass", labelKey: "energy_biomass", color: "#65a30d", values: ["biomass"] },
  { key: "hydro", labelKey: "energy_hydro", color: "#0284c7", values: ["hydro"] },
  { key: "combustion", labelKey: "energy_combustion", color: "#78716c", values: ["combustion"] },
  { key: "combustion_lignite", labelKey: "energy_combustion_lignite", color: "#92400e", values: ["combustion_lignite"] },
  { key: "combustion_coal", labelKey: "energy_combustion_coal", color: "#57534e", values: ["combustion_coal"] },
  { key: "combustion_gas", labelKey: "energy_combustion_gas", color: generationPalette.sources.B04.color.toLowerCase(), values: ["combustion_gas"] },
  { key: "combustion_oil", labelKey: "energy_combustion_oil", color: "#78350f", values: ["combustion_oil"] },
  { key: "combustion_waste", labelKey: "energy_combustion_waste", color: "#ea580c", values: ["combustion_waste"] },
  { key: "combustion_other", labelKey: "energy_combustion_other", color: "#64748b", values: ["combustion_other"] },
  { key: "nuclear", labelKey: "energy_nuclear", color: generationPalette.sources.B14.color.toLowerCase(), values: ["nuclear"] },
  { key: "storage", labelKey: "energy_storage", color: "#7c3aed", values: ["storage"] },
  { key: "gsgk", labelKey: "energy_gsgk", color: "#0d9488", values: ["gsgk"] },
] as const;

export type EnergyTypeFilterKey = (typeof ENERGY_TYPE_FILTER_OPTIONS)[number]["key"];

export const ALL_ENERGY_TYPE_KEYS: EnergyTypeFilterKey[] = ENERGY_TYPE_FILTER_OPTIONS.map((o) => o.key);

export const ENERGY_TYPE_FILTER_KEY = "pgm-energy-type-filter";
export const ENERGY_TYPE_FILTER_VERSION_KEY = "pgm-energy-type-filter-version";

/** Shared by native tile rendering, legend choices, and the settings preview. */
export function buildEnergyTypeFilterExpr(activeKeys: ReadonlySet<string>): FilterSpecification | null {
  if (activeKeys.size === 0) return ["==", "1", "0"];
  if (ALL_ENERGY_TYPE_KEYS.every((key) => activeKeys.has(key))) return null;
  const values = ENERGY_TYPE_FILTER_OPTIONS.filter((option) => activeKeys.has(option.key)).flatMap((option) => [...option.values]);
  if (!values.length) return ["==", "1", "0"];
  return ["in", ["downcase", ["to-string", ["coalesce", ["get", "energy_type"], ""]]], ["literal", values]];
}

/** Standard-Farben und -Linienstärken (MapLibre paint). */
export const DEFAULT_LINE_STYLES: Record<string, { color: string; width: number }> = {
  lines_hvdc: { color: "#d9822b", width: 1.8 },
  lines_hv_plus: { color: "#c2577a", width: 2.2 },
  lines_hv: { color: "#8e6cc9", width: 1.8 },
  lines_voltage_class: { color: "#9a86c9", width: 1.8 },
  lines_mv_high: { color: "#5b7fc7", width: 1.4 },
  lines_mv: { color: "#5c9cc2", width: 1.1 },
  lines_distribution_mv: { color: "#5f9e95", width: 1.3 },
  lines_lv: { color: "#7f9a86", width: 1.2 },
};

export type InfraStyle = { color: string; r: number; stroke: string };

export const DEFAULT_INFRA_STYLES: Record<string, InfraStyle> = {
  substations: { color: "rgba(129,140,168,0.9)", r: 3.2, stroke: "#3f4a5e" },
  cabinets: { color: "rgba(161,161,170,0.75)", r: 2.2, stroke: "#52525b" },
  converters: { color: "rgba(217,130,43,0.9)", r: 2.6, stroke: "#9a5a1c" },
  transformers: { color: "rgba(129,140,168,0.7)", r: 2, stroke: "#3f4a5e" },
  towers: { color: "rgba(100,116,139,0.55)", r: 1.4, stroke: "#475569" },
};

export type LineStyleOverride = { color?: string; width?: number };
export type InfraStyleOverride = { color?: string; r?: number; stroke?: string };

/** Teilweise Overrides für Darstellung (Leitungen, Erzeugertyp-Farben, Netzinfrastruktur). */
export type PgmVisualCustomOverrides = {
  lines?: Partial<Record<string, LineStyleOverride>>;
  energyTypes?: Partial<Record<EnergyTypeFilterKey, string>>;
  infrastructure?: Partial<Record<string, InfraStyleOverride>>;
};

export const PGM_VISUAL_CUSTOM_KEY = "pgm-visual-custom";

export type ResolvedVisualStyles = {
  lines: Record<string, { color: string; width: number }>;
  energyTypes: Record<EnergyTypeFilterKey, string>;
  infrastructure: Record<string, InfraStyle>;
};

export function defaultEnergyTypeColors(): Record<EnergyTypeFilterKey, string> {
  return Object.fromEntries(
    ENERGY_TYPE_FILTER_OPTIONS.map((o) => [o.key, o.color]),
  ) as Record<EnergyTypeFilterKey, string>;
}

export function mergeVisualStyles(
  overrides: PgmVisualCustomOverrides | null | undefined,
): ResolvedVisualStyles {
  const lines: ResolvedVisualStyles["lines"] = {};
  for (const [id, def] of Object.entries(DEFAULT_LINE_STYLES)) {
    const o = overrides?.lines?.[id];
    lines[id] = {
      color: o?.color ?? def.color,
      width: o?.width ?? def.width,
    };
  }

  const energyTypes = { ...defaultEnergyTypeColors() };
  for (const key of ALL_ENERGY_TYPE_KEYS) {
    const c = overrides?.energyTypes?.[key];
    if (typeof c === "string" && c.trim()) energyTypes[key] = c.trim();
  }

  const infrastructure: ResolvedVisualStyles["infrastructure"] = {};
  for (const [id, def] of Object.entries(DEFAULT_INFRA_STYLES)) {
    const o = overrides?.infrastructure?.[id];
    infrastructure[id] = {
      color: o?.color ?? def.color,
      r: o?.r ?? def.r,
      stroke: o?.stroke ?? def.stroke,
    };
  }

  return { lines, energyTypes, infrastructure };
}

export function readPgmVisualCustom(): PgmVisualCustomOverrides {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(PGM_VISUAL_CUSTOM_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as PgmVisualCustomOverrides;
  } catch {
    return {};
  }
}

export function writePgmVisualCustom(overrides: PgmVisualCustomOverrides): void {
  try {
    localStorage.setItem(PGM_VISUAL_CUSTOM_KEY, JSON.stringify(overrides));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PGM_SETTINGS_CHANGED_EVENT));
    }
  } catch {
    // ignore
  }
}

export function readResolvedVisualStyles(): ResolvedVisualStyles {
  return mergeVisualStyles(readPgmVisualCustom());
}

/** Speichert nur Abweichungen von den Standardwerten. */
export function compactVisualOverrides(styles: ResolvedVisualStyles): PgmVisualCustomOverrides {
  const lines: NonNullable<PgmVisualCustomOverrides["lines"]> = {};
  for (const [id, def] of Object.entries(DEFAULT_LINE_STYLES)) {
    const cur = styles.lines[id];
    if (!cur) continue;
    const patch: LineStyleOverride = {};
    if (cur.color !== def.color) patch.color = cur.color;
    if (cur.width !== def.width) patch.width = cur.width;
    if (Object.keys(patch).length > 0) lines[id] = patch;
  }

  const defaults = defaultEnergyTypeColors();
  const energyTypes: NonNullable<PgmVisualCustomOverrides["energyTypes"]> = {};
  for (const key of ALL_ENERGY_TYPE_KEYS) {
    if (styles.energyTypes[key] !== defaults[key]) {
      energyTypes[key] = styles.energyTypes[key];
    }
  }

  const infrastructure: NonNullable<PgmVisualCustomOverrides["infrastructure"]> = {};
  for (const [id, def] of Object.entries(DEFAULT_INFRA_STYLES)) {
    const cur = styles.infrastructure[id];
    if (!cur) continue;
    const patch: InfraStyleOverride = {};
    if (cur.color !== def.color) patch.color = cur.color;
    if (cur.r !== def.r) patch.r = cur.r;
    if (cur.stroke !== def.stroke) patch.stroke = cur.stroke;
    if (Object.keys(patch).length > 0) infrastructure[id] = patch;
  }

  const out: PgmVisualCustomOverrides = {};
  if (Object.keys(lines).length > 0) out.lines = lines;
  if (Object.keys(energyTypes).length > 0) out.energyTypes = energyTypes;
  if (Object.keys(infrastructure).length > 0) out.infrastructure = infrastructure;
  return out;
}

/** Für Farbwähler: `#rrggbb` aus Hex oder einfachem `rgb()`/`rgba()`. */
export function colorToHexForPicker(color: string): string {
  const c = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c;
  if (/^#[0-9a-fA-F]{3}$/.test(c)) {
    const r = c[1];
    const g = c[2];
    const b = c[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (rgb) {
    const hex = (n: number) => Math.min(255, Math.max(0, n)).toString(16).padStart(2, "0");
    return `#${hex(Number(rgb[1]))}${hex(Number(rgb[2]))}${hex(Number(rgb[3]))}`;
  }
  return "#94a3b8";
}

/** Gültige MapLibre-Farben: Hex, rgb(), rgba(). */
export function isValidMapColor(color: string): boolean {
  const c = color.trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(c)) return true;
  return /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(\s*,\s*[\d.]+\s*)?\)$/i.test(c);
}

/** Sichtbarkeit der optionalen TYNDP-2024-Schicht (`PowerGridMap`, opt-in). */
export const TYNDP_OVERLAY_STORAGE_KEY = "pgm-tyndp-overlay";

/**
 * Nur **iOS** (MapKit): `standard` | `standard_muted` | `standard_light` | `standard_dark` | `satellite` | `hybrid`.
 * Die Web-Karte nutzt MapLibre-Basistiles (`positron`/`dark`/…) und liest diesen Key nicht.
 */
export const MK_MAP_BASE_STYLE_STORAGE_KEY = "pgm-mk-map-base-style";

/** MapLibre-Basiskarte im Web (`PowerGridMap`). */
export const PGM_WEB_MAP_STYLE_STORAGE_KEY = "pgm-web-map-style";

export type PgmWebMapStyleId = "positron" | "dark" | "voyager" | "satellite" | "hybrid";

export const PGM_WEB_MAP_STYLE_OPTIONS: { id: PgmWebMapStyleId; labelKey: string }[] = [
  { id: "voyager", labelKey: "mapStyle_voyager" },
  { id: "positron", labelKey: "mapStyle_positron" },
  { id: "dark", labelKey: "mapStyle_dark" },
  { id: "satellite", labelKey: "mapStyle_satellite" },
  { id: "hybrid", labelKey: "mapStyle_hybrid" },
];

export type BasemapLayerToggleKey =
  | "labels"
  | "roads"
  | "boundaries"
  | "water"
  | "landcover"
  | "buildings";

export type BasemapLayerToggles = Record<BasemapLayerToggleKey, boolean>;

export type PgmBasemapPresentation = {
  saturation: number;
  brightness: number;
  contrast: number;
  layers: BasemapLayerToggles;
};

export const BASEMAP_LAYER_TOGGLE_OPTIONS: {
  key: BasemapLayerToggleKey;
  labelKey: string;
}[] = [
  { key: "labels", labelKey: "basemap_labels" },
  { key: "roads", labelKey: "basemap_roads" },
  { key: "boundaries", labelKey: "basemap_boundaries" },
  { key: "water", labelKey: "basemap_water" },
  { key: "landcover", labelKey: "basemap_landcover" },
  { key: "buildings", labelKey: "basemap_buildings" },
];

export const DEFAULT_BASEMAP_LAYER_TOGGLES: BasemapLayerToggles = {
  labels: true,
  roads: true,
  boundaries: true,
  water: true,
  landcover: true,
  buildings: true,
};

/** Einzelne Basiskarten-Inhalte — nur bei Vektor-CARTO; Hybrid nur Beschriftungen. */
export function isBasemapLayerToggleSupported(
  styleId: PgmWebMapStyleId,
  key: BasemapLayerToggleKey,
): boolean {
  if (styleId === "positron" || styleId === "dark" || styleId === "voyager") return true;
  if (styleId === "hybrid" && key === "labels") return true;
  return false;
}

export const DEFAULT_BASEMAP_PRESENTATION: PgmBasemapPresentation = {
  saturation: 100,
  brightness: 100,
  contrast: 100,
  layers: DEFAULT_BASEMAP_LAYER_TOGGLES,
};

export const PGM_BASEMAP_PRESENTATION_KEY = "pgm-basemap-presentation";

function clampPercent(n: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(200, Math.max(0, n));
}

export function mergeBasemapPresentation(
  overrides: Partial<PgmBasemapPresentation> | null | undefined,
): PgmBasemapPresentation {
  return {
    saturation: clampPercent(overrides?.saturation ?? NaN, DEFAULT_BASEMAP_PRESENTATION.saturation),
    brightness: clampPercent(overrides?.brightness ?? NaN, DEFAULT_BASEMAP_PRESENTATION.brightness),
    contrast: clampPercent(overrides?.contrast ?? NaN, DEFAULT_BASEMAP_PRESENTATION.contrast),
    layers: {
      ...DEFAULT_BASEMAP_LAYER_TOGGLES,
      ...overrides?.layers,
    },
  };
}

export function readBasemapPresentation(): Partial<PgmBasemapPresentation> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(PGM_BASEMAP_PRESENTATION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as Partial<PgmBasemapPresentation>;
  } catch {
    return {};
  }
}

export function readResolvedBasemapPresentation(): PgmBasemapPresentation {
  return mergeBasemapPresentation(readBasemapPresentation());
}

export function writeBasemapPresentation(presentation: PgmBasemapPresentation): void {
  try {
    localStorage.setItem(
      PGM_BASEMAP_PRESENTATION_KEY,
      JSON.stringify(compactBasemapPresentation(presentation)),
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PGM_SETTINGS_CHANGED_EVENT));
    }
  } catch {
    // ignore
  }
}

export function compactBasemapPresentation(presentation: PgmBasemapPresentation): Partial<PgmBasemapPresentation> {
  const out: Partial<PgmBasemapPresentation> = {};
  if (presentation.saturation !== DEFAULT_BASEMAP_PRESENTATION.saturation) {
    out.saturation = presentation.saturation;
  }
  if (presentation.brightness !== DEFAULT_BASEMAP_PRESENTATION.brightness) {
    out.brightness = presentation.brightness;
  }
  if (presentation.contrast !== DEFAULT_BASEMAP_PRESENTATION.contrast) {
    out.contrast = presentation.contrast;
  }
  const layerPatch: Partial<BasemapLayerToggles> = {};
  for (const opt of BASEMAP_LAYER_TOGGLE_OPTIONS) {
    if (presentation.layers[opt.key] !== DEFAULT_BASEMAP_LAYER_TOGGLES[opt.key]) {
      layerPatch[opt.key] = presentation.layers[opt.key];
    }
  }
  if (Object.keys(layerPatch).length > 0) out.layers = layerPatch as BasemapLayerToggles;
  return out;
}

function isPgmWebMapStyleId(s: string): s is PgmWebMapStyleId {
  return (
    s === "positron" ||
    s === "dark" ||
    s === "voyager" ||
    s === "satellite" ||
    s === "hybrid"
  );
}

export function readPgmWebMapStyleFromStorage(): PgmWebMapStyleId | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PGM_WEB_MAP_STYLE_STORAGE_KEY);
    if (!raw || !isPgmWebMapStyleId(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

export function writePgmWebMapStyleToStorage(id: PgmWebMapStyleId): void {
  try {
    localStorage.setItem(PGM_WEB_MAP_STYLE_STORAGE_KEY, id);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PGM_SETTINGS_CHANGED_EVENT));
    }
  } catch {
    // ignore
  }
}

/** Erster Kartenstil: gespeicherte Wahl, sonst bei `prefers-color-scheme: dark` → `dark`, sonst Voyager (Normal). */
export function initialPgmWebMapStyleId(): PgmWebMapStyleId {
  const stored = readPgmWebMapStyleFromStorage();
  if (stored !== null) return stored;
  if (typeof window === "undefined") return "voyager";
  try {
    if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
  } catch {
    // ignore
  }
  return "voyager";
}

/** Sichtbarkeit optionaler Netzausbau.de-Vorhaben (ArcGIS, wie offizielle Karte). */
export const NETZAUSBAU_OVERLAY_STORAGE_KEY = "pgm-netzausbau-overlay";

/** Keys, bei denen die Karte bei `storage`-Events neu einlesen soll. */
export const PGM_SYNC_STORAGE_KEYS: readonly string[] = [
  GEN_RADIUS_SCALE_KEY,
  ENERGY_TYPE_FILTER_KEY,
  TYNDP_OVERLAY_STORAGE_KEY,
  NETZAUSBAU_OVERLAY_STORAGE_KEY,
  LAYER_VIS_KEY,
  PGM_WEB_MAP_STYLE_STORAGE_KEY,
  PGM_VISUAL_CUSTOM_KEY,
  PGM_BASEMAP_PRESENTATION_KEY,
];

export function readTyndpOverlayPref(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(TYNDP_OVERLAY_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeTyndpOverlayPref(on: boolean): void {
  try {
    localStorage.setItem(TYNDP_OVERLAY_STORAGE_KEY, on ? "1" : "0");
  } catch {
    // ignore
  }
}

export function readNetzausbauOverlayPref(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(NETZAUSBAU_OVERLAY_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeNetzausbauOverlayPref(on: boolean): void {
  try {
    localStorage.setItem(NETZAUSBAU_OVERLAY_STORAGE_KEY, on ? "1" : "0");
  } catch {
    // ignore
  }
}

export function readLayerVis(): Record<string, boolean> {
  if (typeof localStorage === "undefined") return {};
  try {
    const s = localStorage.getItem(LAYER_VIS_KEY);
    const parsed = s ? JSON.parse(s) : {};
    if (typeof parsed !== "object" || parsed === null) return {};
    const out: Record<string, boolean> = {};
    for (const [id, visible] of Object.entries(parsed as Record<string, unknown>)) {
      if (!LAYER_IDS_KARTE_EINSTELLUNGEN_SET.has(id) || typeof visible !== "boolean") continue;
      out[id] = visible;
    }
    const hadStaleKeys = Object.keys(parsed as Record<string, unknown>).some(
      (id) => !LAYER_IDS_KARTE_EINSTELLUNGEN_SET.has(id),
    );
    if (hadStaleKeys) writeLayerVis(out);
    return out;
  } catch {
    return {};
  }
}

export function writeLayerVis(vis: Record<string, boolean>): void {
  try {
    const lineOnly: Record<string, boolean> = {};
    for (const id of LAYER_IDS_KARTE_EINSTELLUNGEN) {
      if (id in vis) lineOnly[id] = vis[id] !== false;
    }
    localStorage.setItem(LAYER_VIS_KEY, JSON.stringify(lineOnly));
  } catch {
    // ignore storage errors
  }
}

function isGenRadiusScaleMode(x: string): x is GenRadiusScaleMode {
  return x === "log_area" || x === "linear_sqrt" || x === "per_layer";
}

export function readGenRadiusScaleMode(): GenRadiusScaleMode {
  if (typeof localStorage === "undefined") return GEN_RADIUS_SCALE_DEFAULT;
  try {
    const s = localStorage.getItem(GEN_RADIUS_SCALE_KEY);
    if (s && isGenRadiusScaleMode(s)) return s;
  } catch {
    /* ignore */
  }
  return GEN_RADIUS_SCALE_DEFAULT;
}

export function writeGenRadiusScaleMode(mode: GenRadiusScaleMode): void {
  try {
    localStorage.setItem(GEN_RADIUS_SCALE_KEY, mode);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PGM_SETTINGS_CHANGED_EVENT));
    }
  } catch {
    // ignore
  }
}

function isEnergyTypeFilterKey(x: string): x is EnergyTypeFilterKey {
  return (ALL_ENERGY_TYPE_KEYS as readonly string[]).includes(x);
}

/** Aktive Erzeugertyp-Schlüssel; fehlender Eintrag = alle aktiv; `[]` = explizit keine. */
export function readEnergyTypeActiveKeys(): Set<EnergyTypeFilterKey> {
  if (typeof localStorage === "undefined") return new Set(ALL_ENERGY_TYPE_KEYS);
  try {
    const s = localStorage.getItem(ENERGY_TYPE_FILTER_KEY);
    if (s === null) return new Set(ALL_ENERGY_TYPE_KEYS);
    const parsed = JSON.parse(s) as unknown;
    if (!Array.isArray(parsed)) return new Set(ALL_ENERGY_TYPE_KEYS);
    if (parsed.length === 0) return new Set();
    const valid = parsed.filter((x): x is EnergyTypeFilterKey => typeof x === "string" && isEnergyTypeFilterKey(x));
    if (valid.length === 0) return new Set(ALL_ENERGY_TYPE_KEYS);
    // Earlier settings used one switch for every combustion fuel. Preserve that choice.
    if (localStorage.getItem(ENERGY_TYPE_FILTER_VERSION_KEY) !== "2" && valid.includes("combustion")) {
      return new Set([...valid, ...ALL_ENERGY_TYPE_KEYS.filter((key) => key.startsWith("combustion_"))]);
    }
    return new Set(valid);
  } catch {
    return new Set(ALL_ENERGY_TYPE_KEYS);
  }
}

export function writeEnergyTypeActiveKeys(active: ReadonlySet<string>): void {
  try {
    const arr = [...active].filter((k): k is EnergyTypeFilterKey => isEnergyTypeFilterKey(k));
    localStorage.setItem(ENERGY_TYPE_FILTER_KEY, JSON.stringify(arr));
    localStorage.setItem(ENERGY_TYPE_FILTER_VERSION_KEY, "2");
  } catch {
    // ignore
  }
}
