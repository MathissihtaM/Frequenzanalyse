"use client";

import { operationText } from "@/lib/i18n/operations";
import {
  Fragment,
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { useSearchParams } from "next/navigation";
import maplibregl from "maplibre-gl";
import { ensurePmtilesProtocol } from "@/lib/power-map-protocol";
import { createPowerMapHover } from "@/lib/power-map-hover";
import { mapSelectionLocationMatch, nearestMapGeometryCoordinate, selectNearestMapFeatures } from "@/lib/power-map-click-selection";
import { buildGenerationPowerFilter, buildRetiredMapEntityFilter, mapReleaseId } from "@/lib/power-map-generation-visibility";
import { waitForPowerSourceRender } from "@/lib/power-map-readiness";
import { createPowerMapInstallGate } from "@/lib/power-map-install";
import { retireAbortedTileFailure } from "@/lib/power-map-tile-failures";
import {
  closeSelectionDetails,
  initialSelectionDetails,
  replaceSelectionDetails,
  revealSelectionDetails,
  SELECTION_DETAIL_PAGE_SIZE,
  uniqueCanonicalSelections,
} from "@/lib/power-map-selection-stack";
import { installSelectedLineHighlight } from "@/lib/power-map-selected-line";
import { fetchLinkedPypsaDetail, fetchMastrFirestoreDetail, fetchMastrFirestoreDetailBatch, hasMastrRegisterFields, isPypsaPlantId } from "@/lib/mastr-detail";
import { searchMastrPlants, type MastrPlantSearchHit } from "@/lib/mastr-plant-search";
import { searchOperatorGroups, type OperatorGroup } from "@/lib/mastr-operator-group";
import type { OperatorSearchHit } from "@/lib/mastr-operator-search";
import { loadOperatorPlants, operatorPlantsToGeoJSON, operatorPlantsBbox } from "@/lib/mastr-operator-plants";
import { parseMapFlyToFromSearchParams } from "@/lib/map-fly-to-url";
import {
  formatDecimal,
  formatInt,
  formatMw,
} from "@/lib/i18n/format";
import {
  flyTargetToPersistedView,
  resolveInitialMapView,
  writeMapViewToStorage,
  type MapFlyTarget,
} from "@/lib/map-view-persist";
import { getFirebaseApp } from "@/lib/firebase";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import { getLayerLabel } from "@/lib/i18n/map-labels-localize";
import { toBcp47 } from "@/lib/i18n/locales";
import {
  applyLocalizedBasemapLabels,
  isVectorCartoBasemapStyle,
} from "@/lib/basemap-german-labels";
import {
  applyGeoJsonGenLayerPaint,
  buildEnergyTypeColorExpr,
  buildGenCircleRadiusExpr,
  buildGeoJsonGenCircleRadiusExpr,
  GEOJSON_GEN_LAYER_ID,
  GEOJSON_GEN_SOURCE_ID,
  installGeoJsonGenLayer,
  removeGeoJsonGenLayer,
  type GenLayerDef,
} from "@/lib/gen-circle-paint";
import { getPowerPmtilesUrl, getPowerWorldPmtilesUrl } from "@/lib/power-pmtiles-url";
import PlantPageLinks from "@/components/map/PlantPageLinks";
import { fetchGridRelease, getGridDataBaseUrl, gridCanonicalId, gridEntityLabel, gridEntitySelectionLayer, gridSourceFilter, gridSourceMatches, gridSupplementFilter, isGridSupplement, parseGridSourceSelection, searchGridEntities, type GridRelease, type GridSearchHit } from "@/lib/grid-data";
import GridSourceDetails from "@/components/map/GridSourceDetails";
import { withPowerLayerZoom } from "@/lib/power-map-layer-zoom";
import { buildSubstationSymbolLayer, ensureSubstationSquareImage, updateSubstationSymbolStyle } from "@/lib/power-map-infrastructure";
import { buildGeneratorSymbolLayer, ensureGeneratorCircleImage, updateGeneratorSymbolPaint } from "@/lib/power-map-generator-symbol";
import { buildActiveNetworkFilter, buildHvdcLineFilter, POWER_LINE_GEOMETRY_FILTER, POWER_DISTRIBUTION_LV_FILTER, POWER_DISTRIBUTION_MV_FILTER, POWER_KNOWN_CLASS_HV_FILTER } from "@/lib/power-map-line-style";
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { POWER_GRID_MAP_VERSION as _v } from "@/lib/chunk-marker";
import {
  fetchPlantIndex,
  fetchPlantTimeSeries,
  matchPlantForTile,
  type HourlyMwPoint,
  type PlantNameMatch,
} from "@/lib/entsoe-plant";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  OUTAGE_GENERATION_BLOB_PATH,
  type EntsoeOutageDoc,
  type ParsedOutageEvent,
  filterOutageEventsForPlant,
  isOutageActiveAt,
  parseOutageEventsFromDoc,
  sortOutageEventsByStartDesc,
} from "@/lib/entsoe-outages";
import { formatDeLocalChartAxis, formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import {
  buildEnergyTypeFilterExpr,
  LAYER_IDS_KARTE_EINSTELLUNGEN,
  PGM_SETTINGS_CHANGED_EVENT,
  PGM_SYNC_STORAGE_KEYS,
  readEnergyTypeActiveKeys,
  readGenRadiusScaleMode,
  readLayerVis,
  readNetzausbauOverlayPref,
  readPgmWebMapStyleFromStorage,
  readResolvedBasemapPresentation,
  readResolvedVisualStyles,
  readTyndpOverlayPref,
  POWER_WORLD_EUROPE_EXCLUSION_GEOMETRY,
  POWER_WORLD_RUSSIA_INCLUSION_GEOMETRY,
  DEFAULT_BASEMAP_PRESENTATION,
  initialPgmWebMapStyleId,
  type BasemapLayerToggleKey,
  type EnergyTypeFilterKey,
  type GenRadiusScaleMode,
  type PgmBasemapPresentation,
  type PgmWebMapStyleId,
  type ResolvedVisualStyles,
} from "./power-grid-config";
import { MapLegend } from "./MapLegend";
import { MapClusterPopup } from "./MapClusterPopup";
import { PGM_MAP_UI, pgmMapUiTheme } from "./map-ui-theme";
import {
  TILE_DETAIL_PREVIEW_KEYS,
  TILE_DETAIL_HIDDEN_KEYS,
  OSM_LINE_TILE_PREVIEW_KEYS,
  OSM_INFRA_TILE_PREVIEW_KEYS,
  formatDetailRow,
  sortDetailKeys,
} from "@/lib/mastr-detail-display";
import {
  fetchWikidataPhotoLive,
  loadOsmPlantWikidataCache,
  mergeOsmPlantWikidataCache,
  wikidataQidFromProperties,
  type LoadedPlantPhotoCache,
  type OsmPlantWikidataEntry,
} from "@/lib/osm-plant-wikidata-cache";
import {
  PYPSA_DETAIL_PREVIEW_KEYS,
  formatPypsaDetailRow,
  isPypsaFirestoreDoc,
  sortPypsaDetailKeys,
} from "@/lib/pypsa-detail-display";

import "maplibre-gl/dist/maplibre-gl.css";
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiLineString,
  Position,
} from "geojson";

const UNIFIED_GRID = Boolean(getGridDataBaseUrl());
const NETWORK_OVERVIEW_SOURCE = "power-network-overview";
const NETWORK_OVERVIEW_LAYER = "lines_lv-overview";

/** Validate the actual archive header, reusing it for the following viewport tile requests. */
function probePmtilesUrl(url: string) {
  return ensurePmtilesProtocol()(url);
}

/** Einzelne Raster-/Basemap-Kachel-Fehler (z. B. CARTO/Esri) nicht als „Stromnetz kaputt“ ausgeben. */
function shouldIgnoreBasemapTileError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("carto") ||
    m.includes("cartocdn") ||
    m.includes("basemaps.cartocdn") ||
    m.includes("arcgisonline") ||
    m.includes("server.arcgisonline") ||
    m.includes("/reference/world_boundaries") ||
    m.includes("positron-gl-style") ||
    m.includes("dark-matter-gl-style") ||
    m.includes("voyager-gl-style") ||
    m.includes("glyph") ||
    m.includes("fontstack") ||
    m.includes("sprite") ||
    m.includes("openstreetmap.org")
  );
}

/** MapLibre meldet oft nur „Load failed“ — ohne URL nicht eindeutig Stromnetz vs. Basemap/Glyphs. */
function isGenericAmbiguousMapError(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    t === "load failed" ||
    t === "failed to fetch" ||
    t.startsWith("networkerror when attempting to fetch resource")
  );
}

/** Ob die Meldung eindeutig zur PMTiles-/Storage-URL passt (dann Nutzerhinweis zeigen). */
function isLikelyPowerOrPmtilesError(message: string, pmtilesUrl: string): boolean {
  const m = message.toLowerCase();
  if (m.includes("firebasestorage") || m.includes("googleapis") || m.includes("pmtiles")) return true;
  try {
    const host = new URL(pmtilesUrl).hostname.toLowerCase();
    if (host && m.includes(host)) return true;
  } catch {
    /* ignore */
  }
  if (m.includes("power.pmtiles") || (m.includes("/tiles/") && m.includes("power"))) return true;
  return false;
}

/** Springt zum Deep-Link-Ziel, bevor PMTiles-Kacheln angefordert werden (nur Viewport-Tiles). */
function jumpMapToFlyTarget(map: maplibregl.Map, fly: MapFlyTarget): void {
  map.jumpTo({
    center: [fly.lon, fly.lat],
    zoom: fly.zoom,
    bearing: 0,
    pitch: 0,
  });
}

async function probeAndAddPowerLayers(
  map: maplibregl.Map,
  pmtilesUrl: string,
  genRadiusScaleMode: GenRadiusScaleMode,
  getVisualStyles: () => ResolvedVisualStyles | undefined,
  flyBeforeTiles: MapFlyTarget | null | undefined,
  locale: SupportedLocale,
  isCurrent: () => boolean,
  onWorldLayersAdded: () => void,
): Promise<string | null> {
  const needsSource = !map.getSource("power");
  if (flyBeforeTiles && needsSource) {
    jumpMapToFlyTarget(map, flyBeforeTiles);
  }
  const worldUrl = getPowerWorldPmtilesUrl();
  const primaryProbe = probePmtilesUrl(pmtilesUrl);
  const worldProbe = worldUrl ? probePmtilesUrl(worldUrl) : null;
  const probe = await primaryProbe;
  if (!isCurrent()) return null;
  if (!probe.ok) return formatPmtilesProbeFailure(probe.detail, locale);
  const addErr = addSourceAndLayers(map, pmtilesUrl, genRadiusScaleMode, getVisualStyles());
  if (addErr) return formatPowerLayerAddFailure(addErr, locale);
  if (worldUrl && worldProbe) {
    // Optional world context must not hold the primary grid, its filters or readiness hostage.
    void worldProbe.then((result) => {
      if (!isCurrent() || !result.ok) return;
      const worldErr = addWorldSourceAndLayers(map, worldUrl, genRadiusScaleMode, getVisualStyles());
      if (worldErr) {
        console.warn("[PowerGridMap] Welt-PMTiles nicht geladen:", worldErr);
      } else onWorldLayersAdded();
    }).catch((error: unknown) => {
      if (isCurrent()) console.warn("[PowerGridMap] Welt-PMTiles nicht geladen:", error);
    });
  }
  return null;
}

function formatPmtilesProbeFailure(detail: string, locale: SupportedLocale): string {
  return [
    translate("map.tileLoadFailedUnreachable", locale),
    "",
    translate("map.technicalDetail", locale, { detail }),
    "",
    ...(UNIFIED_GRID ? [] : [translate("map.tileLoadCausesHint", locale)]),
  ].join("\n");
}

function formatPowerLayerAddFailure(detail: string, locale: SupportedLocale): string {
  return [
    translate("map.tileLoadFailed", locale),
    "",
    translate("map.technicalDetail", locale, { detail }),
  ].join("\n");
}

function formatPowerTileOrSourceError(message: string, locale: SupportedLocale): string {
  const hint = UNIFIED_GRID || shouldIgnoreBasemapTileError(message)
    ? ""
    : ["", translate("map.tileLoadNetworkHint", locale)].join("\n");
  return [
    translate("map.tileLoadFailed", locale),
    "",
    translate("map.technicalDetail", locale, { detail: message }),
    hint,
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Map styles ───────────────────────────────────────────────────────────────

type MapStyleId = PgmWebMapStyleId;

const ESRI_SATELLITE_SOURCE = {
  type: "raster" as const,
  tiles: [
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  ],
  tileSize: 256,
  maxzoom: 19,
  attribution: "© Esri, Maxar, Earthstar Geographics",
};

/** Namen und Grenzen über Satellitenbild (Esri Reference). */
const ESRI_LABELS_SOURCE = {
  type: "raster" as const,
  tiles: [
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  ],
  tileSize: 256,
  maxzoom: 19,
  attribution: "© Esri",
};

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "esri-satellite": ESRI_SATELLITE_SOURCE,
  },
  layers: [{ id: "satellite-bg", type: "raster", source: "esri-satellite" }],
};

const HYBRID_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "esri-satellite": ESRI_SATELLITE_SOURCE,
    "esri-labels": ESRI_LABELS_SOURCE,
  },
  layers: [
    { id: "satellite-bg", type: "raster", source: "esri-satellite" },
    { id: "hybrid-labels", type: "raster", source: "esri-labels" },
  ],
};

const MAP_STYLES: Record<MapStyleId, string | maplibregl.StyleSpecification> = {
  positron:  "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark:      "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  voyager:   "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  satellite: SATELLITE_STYLE,
  hybrid:    HYBRID_STYLE,
};

// ─── Geocoder (Nominatim) ─────────────────────────────────────────────────────

type NominatimResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  /** [min_lat, max_lat, min_lon, max_lon] */
  boundingbox: [string, string, string, string];
};

// ─── Layer config ─────────────────────────────────────────────────────────────

const LINE_LAYER_META: {
  id: string;
  sourceLayer?: string;
  baseFilter?: maplibregl.ExpressionSpecification;
  dasharray?: [number, number];
  minzoom?: number;
}[] = [
  // Zoom-Strategie: Übertragung + große Erzeuger ab Z2 (keine HVDC-only-Stufe mehr)
  { id: "lines_hvdc", dasharray: [2, 1.2], minzoom: 2 },
  { id: "lines_hv_plus", minzoom: 2 },
  { id: "lines_hv", minzoom: 2 },
  { id: "lines_mv_high", minzoom: 8 },
  { id: "lines_mv", minzoom: 9 },
  ...(UNIFIED_GRID ? [
    { id: "lines_voltage_class", minzoom: 8, baseFilter: POWER_KNOWN_CLASS_HV_FILTER },
    { id: "lines_distribution_mv", sourceLayer: "lines_lv", minzoom: 10, baseFilter: POWER_DISTRIBUTION_MV_FILTER },
    { id: "lines_lv", minzoom: 10, baseFilter: POWER_DISTRIBUTION_LV_FILTER },
  ] : []),
];
const DISTRIBUTION_LINE_IDS = new Set(["lines_lv", "lines_distribution_mv"]);
const EXPLICIT_NATIVE_LINE_ZOOMS = new Set([...DISTRIBUTION_LINE_IDS, "lines_voltage_class"]);

function buildLineLayers(styles: ResolvedVisualStyles) {
  return LINE_LAYER_META.map((meta) => ({
    ...meta,
    color: styles.lines[meta.id]?.color ?? "#94a3b8",
    width: styles.lines[meta.id]?.width ?? 1,
  })).sort((a, b) => Number(DISTRIBUTION_LINE_IDS.has(b.id)) - Number(DISTRIBUTION_LINE_IDS.has(a.id)));
}

function applyGenRadiusPaint(map: maplibregl.Map, mode: GenRadiusScaleMode) {
  for (const g of [...GEN_LAYERS, ...WORLD_GEN_OSM_LAYERS]) {
    const mapId = g.id.startsWith("gen_osm_") ? `world-${g.id}` : g.id;
    if (!map.getLayer(mapId)) continue;
    updateGeneratorSymbolPaint(map, mapId, buildGenCircleRadiusExpr(mode, g));
  }
  if (map.getLayer("plants")) {
    updateGeneratorSymbolPaint(map, "plants", buildGeoJsonGenCircleRadiusExpr(mode));
  }
}

// gen_wind_farm: Windpark-Cluster via MaStR name_windpark (ab Zoom 2, bis Zoom 12)
const GEN_LAYERS: GenLayerDef[] = [
  { id: "gen_offshore", minzoom: 2, perLayerLinear: { k: 0.0175, rMin: 3, rMax: 16 } },
  { id: "gen_wind_farm", minzoom: 2, maxzoom: 12, perLayerLinear: { k: 0.0175, rMin: 3.5, rMax: 16 } },
  { id: "gen_solar_farm", minzoom: 2, maxzoom: 12, perLayerLinear: { k: 0.0175, rMin: 3.5, rMax: 16 } },
  { id: "gen_xlarge", minzoom: 2, perLayerLinear: { k: 0.0099, rMin: 3, rMax: 16 } },
  {
    id: "gen_large",
    minzoom: 2,
    baseFilter: ["!", ["has", "wf_id"]],
    perLayerLinear: { k: 0.026, rMin: 2.5, rMax: 11 },
  },
  {
    id: "gen_medium",
    minzoom: 8,
    baseFilter: ["!", ["has", "wf_id"]],
    perLayerLinear: { k: 0.048, rMin: 2, rMax: 8 },
  },
  {
    id: "gen_large_wf",
    minzoom: 12,
    sourceLayer: "gen_large",
    baseFilter: ["has", "wf_id"],
    perLayerLinear: { k: 0.026, rMin: 2.5, rMax: 11 },
  },
  {
    id: "gen_medium_wf",
    minzoom: 12,
    sourceLayer: "gen_medium",
    baseFilter: ["has", "wf_id"],
    perLayerLinear: { k: 0.048, rMin: 2, rMax: 8 },
  },
  { id: "gen_small", minzoom: 12, perLayerLinear: { k: 0.11, rMin: 1.6, rMax: 5.5 } },
  ...(UNIFIED_GRID ? [{ id: "gen_unknown", minzoom: 0, perLayerLinear: { k: 0.04, rMin: 3, rMax: 7 } }] : []),
];

const CABINET_ENTITY_TYPES = ["cabinet", "cable_distribution_cabinet", "distribution_cabinet"];
const CABINET_FILTER: maplibregl.FilterSpecification = ["in", ["get", "entity_type"], ["literal", CABINET_ENTITY_TYPES]];

// Area/site polygons remain in the detail records; the map draws point symbols only.
const GRID_EXTRA_LAYERS: maplibregl.LayerSpecification[] = [
  { id: "infrastructure_other", source: "power", "source-layer": "infrastructure_other", type: "circle",
    filter: ["all", ["==", ["geometry-type"], "Point"], ["!", CABINET_FILTER]],
    paint: { "circle-color": "#0891b2", "circle-radius": 4, "circle-stroke-width": 0 } },
];
const GRID_EXTRA_LAYER_IDS = [...GRID_EXTRA_LAYERS.map((layer) => layer.id), "plants", "distribution-cabinets"];

/** OSM-Kraftwerke außerhalb Europa (`power-world.pmtiles`). */
const WORLD_GEN_OSM_LAYERS: GenLayerDef[] = [
  { id: "gen_osm_xlarge", minzoom: 2, perLayerLinear: { k: 0.0099, rMin: 2.5, rMax: 12 } },
  { id: "gen_osm_large", minzoom: 2, perLayerLinear: { k: 0.02, rMin: 2, rMax: 9 } },
  { id: "gen_osm_medium", minzoom: 4, perLayerLinear: { k: 0.04, rMin: 1.8, rMax: 7 } },
  { id: "gen_osm_small", minzoom: 6, perLayerLinear: { k: 0.08, rMin: 1.4, rMax: 5 } },
];

const WORLD_GEN_LAYER_IDS = new Set(WORLD_GEN_OSM_LAYERS.map((g) => g.id));

const WORLD_LINE_LAYER_META: {
  id: string;
  dasharray?: [number, number];
  minzoom?: number;
}[] = [
  { id: "lines_hvdc", dasharray: [2, 1.2], minzoom: 2 },
  { id: "lines_hv_plus", minzoom: 2 },
  { id: "lines_hv", minzoom: 2 },
  { id: "lines_mv_high", minzoom: 4 },
  { id: "lines_mv", minzoom: 5 },
];

/** Welt-OSM nur außerhalb Europa — Russland explizit einschließen. */
function buildOutsideEuropeFilter(): maplibregl.FilterSpecification {
  return [
    "any",
    ["!", ["within", POWER_WORLD_EUROPE_EXCLUSION_GEOMETRY]],
    ["within", POWER_WORLD_RUSSIA_INCLUSION_GEOMETRY],
  ];
}

/**
 * Wie OpenInfraMap: OSM-Kraftwerke mit `wikidata`-Tag bleiben auch in Europa/DE sichtbar
 * (kein MW-Filter, kein Länder-Ausschluss) — sie tragen eigene Wikidata-Fotos/Links und
 * duplizieren MaStR-Punkte praktisch nie (nur benannte Großanlagen haben i. d. R. einen Tag).
 * Leitungen/Umspannwerke bleiben weiter außerhalb Europas ausgeblendet (dort deckt
 * power.pmtiles/MaStR die Netzinfrastruktur bereits feiner ab).
 */
function buildOsmPlantVisibilityFilter(): maplibregl.FilterSpecification {
  return [
    "any",
    ["!", ["within", POWER_WORLD_EUROPE_EXCLUSION_GEOMETRY]],
    ["within", POWER_WORLD_RUSSIA_INCLUSION_GEOMETRY],
    ["has", "wikidata"],
  ];
}

const PT_LAYER_META: { id: string; minzoom: number }[] = [
  { id: "substations", minzoom: 12 },
  { id: "converters", minzoom: 10 },
  { id: "transformers", minzoom: 10 },
  { id: "towers", minzoom: 12 },
];
const PT_LAYER_IDS = PT_LAYER_META.map((p) => p.id) as readonly string[];

/** ENTSO-E TYNDP 2024 Projektkarte (GeoJSON via `/api/tyndp/maps-all`). */
const TYNDP_SOURCE_ID = "tyndp2024-projects";
const TYNDP_FILL_LAYER_ID = "tyndp2024-fill";
const TYNDP_LINE_LAYER_ID = "tyndp2024-line";
const TYNDP_POINT_LAYER_ID = "tyndp2024-point";

const TYNDP_MAP_LAYER_IDS: readonly string[] = [
  TYNDP_FILL_LAYER_ID,
  TYNDP_LINE_LAYER_ID,
  TYNDP_POINT_LAYER_ID,
];

function isFeatureCollectionJSON(x: unknown): x is FeatureCollection {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return o.type === "FeatureCollection" && Array.isArray(o.features);
}

function setTyndpLayersVisibility(map: maplibregl.Map, visible: boolean) {
  const vis = visible ? "visible" : "none";
  for (const id of TYNDP_MAP_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", id === TYNDP_FILL_LAYER_ID ? "none" : vis);
  }
}

/**
 * Entfernt nur Hover-Handler (vor `setStyle` / Neuaufbau). Layer bleiben; bei Bedarf separat entfernen.
 */
function clearTyndpHoverHandlers(ref: { current: (() => void) | null }) {
  ref.current?.();
  ref.current = null;
}

/**
 * Fügt Quelle + Fill/Line/Circle-Layer hinzu oder aktualisiert Daten; bindet Pointer-Hover.
 * Vor erneutem Aufruf wird der vorherige Hover-Cleanup aus `hoverCleanupRef` ausgeführt.
 */
function installTyndpOverlay(
  map: maplibregl.Map,
  data: FeatureCollection,
  visible: boolean,
  hoverCleanupRef: { current: (() => void) | null },
) {
  clearTyndpHoverHandlers(hoverCleanupRef);

  const vis = visible ? "visible" : "none";
  const src = map.getSource(TYNDP_SOURCE_ID);
  if (src && src.type === "geojson") {
    (src as maplibregl.GeoJSONSource).setData(data);
  } else {
    for (const id of [...TYNDP_MAP_LAYER_IDS].reverse()) {
      if (map.getLayer(id)) map.removeLayer(id);
    }
    if (map.getSource(TYNDP_SOURCE_ID)) map.removeSource(TYNDP_SOURCE_ID);
    map.addSource(TYNDP_SOURCE_ID, { type: "geojson", data });
  }

  const polyFilter: maplibregl.FilterSpecification = ["==", ["geometry-type"], "Polygon"];
  const lineFilter: maplibregl.FilterSpecification = ["==", ["geometry-type"], "LineString"];
  const pointFilter: maplibregl.FilterSpecification = ["==", ["geometry-type"], "Point"];

  if (!map.getLayer(TYNDP_FILL_LAYER_ID)) {
    map.addLayer({
      id: TYNDP_FILL_LAYER_ID,
      type: "fill",
      source: TYNDP_SOURCE_ID,
      filter: polyFilter,
      paint: {
        "fill-color": "#ca8a04",
        "fill-opacity": 0.14,
      },
      layout: { visibility: "none" },
    });
  } else {
    map.setLayoutProperty(TYNDP_FILL_LAYER_ID, "visibility", "none");
  }

  if (!map.getLayer(TYNDP_LINE_LAYER_ID)) {
    map.addLayer({
      id: TYNDP_LINE_LAYER_ID,
      type: "line",
      source: TYNDP_SOURCE_ID,
      filter: lineFilter,
      paint: {
        "line-color": "#b45309",
        "line-width": 2,
        "line-opacity": 0.9,
      },
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(TYNDP_LINE_LAYER_ID, "visibility", vis);
  }

  if (!map.getLayer(TYNDP_POINT_LAYER_ID)) {
    map.addLayer({
      id: TYNDP_POINT_LAYER_ID,
      type: "circle",
      source: TYNDP_SOURCE_ID,
      filter: pointFilter,
      paint: {
        "circle-radius": 4,
        "circle-color": "#b45309",
        "circle-opacity": 0.88,
        "circle-stroke-width": 1,
        "circle-stroke-color": "#ffffff",
      },
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(TYNDP_POINT_LAYER_ID, "visibility", vis);
  }

  const enter = () => {
    map.getCanvas().style.cursor = "pointer";
  };
  const leave = () => {
    map.getCanvas().style.cursor = "";
  };
  const offs: (() => void)[] = [];
  for (const lid of TYNDP_MAP_LAYER_IDS) {
    if (!map.getLayer(lid)) continue;
    map.on("mouseenter", lid, enter);
    map.on("mouseleave", lid, leave);
    offs.push(() => {
      map.off("mouseenter", lid, enter);
      map.off("mouseleave", lid, leave);
    });
  }
  hoverCleanupRef.current = () => {
    for (const off of offs) off();
  };
}

/** Pixel-Offset für Netzausbau-Linien: etwas seitlich zur Basiskarte; Duplikate stufenweise weiter auseinander. */
const NZ_LINE_OFFSET_BASE_PX = 2.5;
const NZ_LINE_OFFSET_DUP_STEP_PX = 2.5;

/** MapLibre: `line-offset` senkrecht zur Linienrichtung (px), data-driven via `nz_line_offset_px`. */
const NZ_LINE_OFFSET_PAINT: maplibregl.ExpressionSpecification = [
  "coalesce",
  ["get", "nz_line_offset_px"],
  NZ_LINE_OFFSET_BASE_PX,
];

function roundCoordSig(c: number): number {
  return Math.round(c * 1e5) / 1e5;
}

/** Signatur für doppelte Geometrien; LineString auch Richtung normalisiert (A→B vs B→A). */
function netzausbauLineSignature(geom: LineString | MultiLineString): string {
  const pairStr = (coords: Position[]) =>
    coords
      .map((p) => `${roundCoordSig(Number(p[0]))},${roundCoordSig(Number(p[1]))}`)
      .join("|");

  if (geom.type === "LineString") {
    const fwd = pairStr(geom.coordinates);
    const rev = pairStr([...geom.coordinates].reverse());
    return fwd <= rev ? `LS:${fwd}` : `LS:${rev}`;
  }
  return `MLS:${geom.coordinates.map((ring) => pairStr(ring)).join("||")}`;
}

/**
 * Weist jeder Linien-Geometrie `nz_line_offset_px` zu: Basisabstand zur Basiskarte +
 * Staffelung bei mehreren Features auf derselben Geometrie (ArcGIS-Duplikate / BBPlG+EnLAG).
 */
function withNetzausbauLineOffsets(fc: FeatureCollection): FeatureCollection {
  const lineIndices: { idx: number; sig: string }[] = [];
  fc.features.forEach((f, idx) => {
    const g = f.geometry;
    if (g && (g.type === "LineString" || g.type === "MultiLineString")) {
      lineIndices.push({ idx, sig: netzausbauLineSignature(g) });
    }
  });

  const buckets = new Map<string, number[]>();
  for (const { idx, sig } of lineIndices) {
    const arr = buckets.get(sig);
    if (arr) arr.push(idx);
    else buckets.set(sig, [idx]);
  }

  const dupExtra = new Map<number, number>();
  for (const indices of buckets.values()) {
    if (indices.length < 2) continue;
    const n = indices.length;
    const mid = (n - 1) / 2;
    indices.forEach((featIdx, k) => {
      dupExtra.set(featIdx, (k - mid) * NZ_LINE_OFFSET_DUP_STEP_PX);
    });
  }

  const features: Feature[] = fc.features.map((f, idx) => {
    const g = f.geometry;
    if (!g || (g.type !== "LineString" && g.type !== "MultiLineString")) {
      return f;
    }
    const extra = dupExtra.get(idx) ?? 0;
    const nz_line_offset_px = NZ_LINE_OFFSET_BASE_PX + extra;
    const props =
      typeof f.properties === "object" && f.properties !== null && !Array.isArray(f.properties)
        ? f.properties
        : {};
    return {
      ...f,
      properties: {
        ...props,
        nz_line_offset_px,
      },
    };
  });

  return { type: "FeatureCollection", features };
}

/** Netzausbau.de (BBPlG / EnLAG / Offshore / NVP), GeoJSON via `/api/netzausbau/geojson`. */
const NETZAUSBAU_SOURCE_ID = "netzausbau-vorhaben";
const NETZAUSBAU_TRASSEN_SOLID_LAYER_ID = "netzausbau_trassen_solid";
const NETZAUSBAU_TRASSEN_DASH_LAYER_ID = "netzausbau_trassen_dash";
const NETZAUSBAU_OFFSHORE_LAYER_ID = "netzausbau_offshore";
const NETZAUSBAU_NVP_LAYER_ID = "netzausbau_nvp";

const NETZAUSBAU_MAP_LAYER_IDS: readonly string[] = [
  NETZAUSBAU_TRASSEN_SOLID_LAYER_ID,
  NETZAUSBAU_TRASSEN_DASH_LAYER_ID,
  NETZAUSBAU_OFFSHORE_LAYER_ID,
  NETZAUSBAU_NVP_LAYER_ID,
];

/** Entspricht dem Esri-Unique-Value-Renderer auf netzausbau.de (`F_FilterAtt`). */
const NZ_FATT_DASH: readonly string[] = [
  "Luftlinie_Vorhaben vor/im Planfeststellungsverfahren",
  "Luftlinie_Vorhaben nicht im Genehmigungsverfahren",
  "Luftlinie_Vorhaben im Raumordnungs- bzw. Bundesfachplanungsverfahren",
];

const NZ_MONITORING_LINE_COLOR_EXPR: maplibregl.ExpressionSpecification = [
  "match",
  ["to-string", ["coalesce", ["get", "F_FilterAtt"], ""]],
  "Korridorverlauf_Vorhaben vor/im Planfeststellungsverfahren",
  "#ee7f00",
  "Trassenverlauf_Vorhaben vor/im Planfeststellungsverfahren",
  "#ee7f00",
  "Trassenverlauf_Vorhaben genehmigt oder im Bau",
  "#fff200",
  "Trassenverlauf_Vorhaben fertiggestellt",
  "#5cc263",
  "Trassenverlauf_Vorhaben in Betrieb",
  "#346938",
  "Luftlinie_Vorhaben vor/im Planfeststellungsverfahren",
  "#ee7f00",
  "Luftlinie_Vorhaben nicht im Genehmigungsverfahren",
  "#0978a4",
  "Luftlinie_Vorhaben im Raumordnungs- bzw. Bundesfachplanungsverfahren",
  "#d2232a",
  "#94a3b8",
];

function setNetzausbauLayersVisibility(map: maplibregl.Map, visible: boolean) {
  const vis = visible ? "visible" : "none";
  for (const id of NETZAUSBAU_MAP_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
  }
}

function clearNetzausbauHoverHandlers(ref: { current: (() => void) | null }) {
  ref.current?.();
  ref.current = null;
}

function installNetzausbauOverlay(
  map: maplibregl.Map,
  data: FeatureCollection,
  visible: boolean,
  hoverCleanupRef: { current: (() => void) | null },
) {
  clearNetzausbauHoverHandlers(hoverCleanupRef);

  const prepared = withNetzausbauLineOffsets(data);

  const vis = visible ? "visible" : "none";
  const src = map.getSource(NETZAUSBAU_SOURCE_ID);
  if (src && src.type === "geojson") {
    (src as maplibregl.GeoJSONSource).setData(prepared);
  } else {
    for (const id of [...NETZAUSBAU_MAP_LAYER_IDS].reverse()) {
      if (map.getLayer(id)) map.removeLayer(id);
    }
    if (map.getSource(NETZAUSBAU_SOURCE_ID)) map.removeSource(NETZAUSBAU_SOURCE_ID);
    map.addSource(NETZAUSBAU_SOURCE_ID, { type: "geojson", data: prepared });
  }

  const nzLineGeom: maplibregl.FilterSpecification = [
    "in",
    ["geometry-type"],
    ["literal", ["LineString", "MultiLineString"]],
  ];

  const nzTrassenSolidFilter: maplibregl.FilterSpecification = [
    "all",
    ["in", ["get", "nz_cat"], ["literal", ["bbplg", "enlag"]]],
    nzLineGeom,
    [
      "!",
      [
        "in",
        ["to-string", ["coalesce", ["get", "F_FilterAtt"], ""]],
        ["literal", [...NZ_FATT_DASH]],
      ],
    ],
  ];

  const nzTrassenDashFilter: maplibregl.FilterSpecification = [
    "all",
    ["in", ["get", "nz_cat"], ["literal", ["bbplg", "enlag"]]],
    nzLineGeom,
    [
      "in",
      ["to-string", ["coalesce", ["get", "F_FilterAtt"], ""]],
      ["literal", [...NZ_FATT_DASH]],
    ],
  ];

  const nzOffshoreFilter: maplibregl.FilterSpecification = [
    "all",
    ["==", ["get", "nz_cat"], "offshore"],
    nzLineGeom,
  ];

  const nzNvpFilter: maplibregl.FilterSpecification = [
    "all",
    ["==", ["get", "nz_cat"], "nvp"],
    ["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]],
  ];

  const monitoringLinePaint = {
    "line-color": NZ_MONITORING_LINE_COLOR_EXPR as unknown as maplibregl.DataDrivenPropertyValueSpecification<string>,
    "line-width": 2,
    "line-opacity": 0.92,
    "line-offset": NZ_LINE_OFFSET_PAINT as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>,
  };

  if (!map.getLayer(NETZAUSBAU_TRASSEN_SOLID_LAYER_ID)) {
    map.addLayer({
      id: NETZAUSBAU_TRASSEN_SOLID_LAYER_ID,
      type: "line",
      source: NETZAUSBAU_SOURCE_ID,
      filter: nzTrassenSolidFilter,
      paint: monitoringLinePaint,
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(NETZAUSBAU_TRASSEN_SOLID_LAYER_ID, "visibility", vis);
    map.setPaintProperty(
      NETZAUSBAU_TRASSEN_SOLID_LAYER_ID,
      "line-offset",
      NZ_LINE_OFFSET_PAINT as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>,
    );
  }

  if (!map.getLayer(NETZAUSBAU_TRASSEN_DASH_LAYER_ID)) {
    map.addLayer({
      id: NETZAUSBAU_TRASSEN_DASH_LAYER_ID,
      type: "line",
      source: NETZAUSBAU_SOURCE_ID,
      filter: nzTrassenDashFilter,
      paint: {
        ...monitoringLinePaint,
        "line-dasharray": [2, 2],
      },
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(NETZAUSBAU_TRASSEN_DASH_LAYER_ID, "visibility", vis);
    map.setPaintProperty(
      NETZAUSBAU_TRASSEN_DASH_LAYER_ID,
      "line-offset",
      NZ_LINE_OFFSET_PAINT as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>,
    );
  }

  const nzOffshoreLinePaint = {
    "line-color": "#111827",
    "line-width": 1.5,
    "line-opacity": 0.88,
    "line-dasharray": [2, 2],
    "line-offset": NZ_LINE_OFFSET_PAINT as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>,
  };

  if (!map.getLayer(NETZAUSBAU_OFFSHORE_LAYER_ID)) {
    map.addLayer({
      id: NETZAUSBAU_OFFSHORE_LAYER_ID,
      type: "line",
      source: NETZAUSBAU_SOURCE_ID,
      filter: nzOffshoreFilter,
      paint: nzOffshoreLinePaint,
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(NETZAUSBAU_OFFSHORE_LAYER_ID, "visibility", vis);
    map.setPaintProperty(
      NETZAUSBAU_OFFSHORE_LAYER_ID,
      "line-offset",
      NZ_LINE_OFFSET_PAINT as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>,
    );
  }

  if (!map.getLayer(NETZAUSBAU_NVP_LAYER_ID)) {
    map.addLayer({
      id: NETZAUSBAU_NVP_LAYER_ID,
      type: "circle",
      source: NETZAUSBAU_SOURCE_ID,
      filter: nzNvpFilter,
      paint: {
        "circle-radius": 4,
        "circle-color": "#646464",
        "circle-opacity": 0.88,
        "circle-stroke-width": 1,
        "circle-stroke-color": "#ffffff",
      },
      layout: { visibility: vis },
    });
  } else {
    map.setLayoutProperty(NETZAUSBAU_NVP_LAYER_ID, "visibility", vis);
  }

  const enter = () => {
    map.getCanvas().style.cursor = "pointer";
  };
  const leave = () => {
    map.getCanvas().style.cursor = "";
  };
  const offs: (() => void)[] = [];
  for (const lid of NETZAUSBAU_MAP_LAYER_IDS) {
    if (!map.getLayer(lid)) continue;
    map.on("mouseenter", lid, enter);
    map.on("mouseleave", lid, leave);
    offs.push(() => {
      map.off("mouseenter", lid, enter);
      map.off("mouseleave", lid, leave);
    });
  }
  hoverCleanupRef.current = () => {
    for (const off of offs) off();
  };
}

const INTERACTIVE_LAYER_IDS: string[] = [
  NETWORK_OVERVIEW_LAYER,
  ...GRID_EXTRA_LAYER_IDS,
  ...LINE_LAYER_META.map((l) => l.id),
  ...LINE_LAYER_META.filter((l) => l.id !== "lines_hvdc").map((l) => `${l.id}-hvdc`),
  ...GEN_LAYERS.map((g) => g.id),
  ...WORLD_LINE_LAYER_META.map((l) => `world-${l.id}`),
  ...WORLD_GEN_OSM_LAYERS.map((g) => `world-${g.id}`),
  ...PT_LAYER_IDS,
  ...PT_LAYER_IDS.map((id) => `world-${id}`),
  ...TYNDP_MAP_LAYER_IDS,
  ...NETZAUSBAU_MAP_LAYER_IDS,
];

function normalizeMapLayerId(layerId: string): string {
  const worldNormalized = layerId.startsWith("world-") ? layerId.slice(6) : layerId;
  const normalized = worldNormalized.endsWith("-overview") ? worldNormalized.slice(0, -9) : worldNormalized;
  return normalized.endsWith("-hvdc") ? normalized.slice(0, -5) : normalized;
}

function isGeneratorLayerId(layerId: string): boolean {
  const n = normalizeMapLayerId(layerId);
  return GEN_LAYER_IDS.has(n) || WORLD_GEN_LAYER_IDS.has(n);
}

/** Betreiber-Overlay: alle Anlagen eines Betreibers im Erzeuger-Stil der Netzkarte. */
const OPERATOR_SOURCE_ID = GEOJSON_GEN_SOURCE_ID;
const OPERATOR_LAYER_POINT_ID = GEOJSON_GEN_LAYER_ID;

function installOperatorOverlay(
  map: maplibregl.Map,
  data: GeoJSON.FeatureCollection,
  genRadiusScaleMode: GenRadiusScaleMode,
  visualStyles?: ResolvedVisualStyles,
): void {
  installGeoJsonGenLayer(
    map,
    OPERATOR_SOURCE_ID,
    OPERATOR_LAYER_POINT_ID,
    data,
    genRadiusScaleMode,
    visualStyles ?? readResolvedVisualStyles(),
  );
}

function removeOperatorOverlay(map: maplibregl.Map): void {
  removeGeoJsonGenLayer(map, OPERATOR_SOURCE_ID, OPERATOR_LAYER_POINT_ID);
}

const INTERACTIVE_LAYER_ID_SET = new Set(INTERACTIVE_LAYER_IDS);

/**
 * Größere Tap-Toleranz für MapLibre (`clickTolerance`) und Feature-Slop.
 * Nicht nur `(pointer: coarse)`: **iPadOS** (Desktop-Site), manche **WKWebView**-Apps
 * melden `pointer: fine`, obwohl primär Touch genutzt wird — dann wäre Toleranz 3 px.
 */
function prefersTouchLikePointer(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia("(pointer: coarse)").matches) return true;
    if (window.matchMedia("(any-pointer: coarse)").matches) return true;
    const touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0;
    if (touchPoints > 0 && window.matchMedia("(hover: none)").matches) return true;
    return false;
  } catch {
    return false;
  }
}

function interactiveFeatureQueryPoint(point: maplibregl.PointLike): [number, number] {
  return Array.isArray(point) ? [point[0], point[1]] : [point.x, point.y];
}

/** Touch: Trefferfläche um den Tap — `queryRenderedFeatures` mit 1-Px-Punkt verfehlt kleine Kreise leicht. */
function queryInteractiveFeaturesAt(
  map: maplibregl.Map,
  point: maplibregl.PointLike,
  hitSlopPx: number,
): maplibregl.MapGeoJSONFeature[] {
  const layers = INTERACTIVE_LAYER_IDS.filter((id) => !!map.getLayer(id));
  if (!layers.length) return [];
  if (hitSlopPx <= 0) {
    return map.queryRenderedFeatures(point, { layers });
  }
  const [x, y] = interactiveFeatureQueryPoint(point);
  const s = hitSlopPx;
  return map.queryRenderedFeatures(
    [
      [x - s, y - s],
      [x + s, y + s],
    ],
    { layers },
  );
}

const GEN_LAYER_IDS = new Set([
  ...GEN_LAYERS.map((g) => g.id),
  ...(UNIFIED_GRID ? ["plants"] : []),
]);

function parseMapCoord(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())) return parseFloat(v.trim());
  return null;
}

function recordedFeatureLngLat(feature: maplibregl.MapGeoJSONFeature): [number, number] | null {
  const props = feature.properties as Record<string, unknown> | null;
  if (props) {
    const lon = parseMapCoord(props.lon) ?? parseMapCoord(props.longitude);
    const lat = parseMapCoord(props.lat) ?? parseMapCoord(props.latitude);
    if (lon != null && lat != null && Math.abs(lat) <= 90) return [lon, lat];
  }
  return null;
}

/** Prefer recorded coordinates when present; vector-tile points may be quantized. */
function genFeatureLngLat(feature: maplibregl.MapGeoJSONFeature): [number, number] | null {
  const recorded = recordedFeatureLngLat(feature);
  if (recorded) return recorded;
  const geom = feature.geometry;
  if (geom?.type === "Point") {
    const [lng, lat] = geom.coordinates as [number, number];
    if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat];
  }
  if (geom?.type === "MultiPoint" && geom.coordinates.length > 0) {
    const [lng, lat] = geom.coordinates[0] as [number, number];
    if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat];
  }
  return null;
}

function selectionLngLatForFeature(
  layerId: string,
  feature: maplibregl.MapGeoJSONFeature,
  clickLngLat: [number, number],
): [number, number] {
  if (!GEN_LAYER_IDS.has(layerId) && !WORLD_GEN_LAYER_IDS.has(layerId)) return clickLngLat;
  return genFeatureLngLat(feature) ?? clickLngLat;
}

/** Keep windpark membership and plant geometry predicates when technology filters change. */
const GEN_LAYER_BASE_FILTERS: Map<string, maplibregl.FilterSpecification> = new Map(
  [
    ...GEN_LAYERS.flatMap((g) => (!UNIFIED_GRID && g.baseFilter ? [[g.id, g.baseFilter] as const] : [])),
    ...GRID_EXTRA_LAYERS.flatMap((layer) => (
      "source-layer" in layer && layer["source-layer"] === "plants" && "filter" in layer && layer.filter
        ? [[layer.id, layer.filter] as const] : []
    )),
  ],
);

/** Kombiniert mehrere Filter per AND; gibt null zurück wenn kein Filter aktiv. */
function combineFilters(
  ...filters: (maplibregl.FilterSpecification | null | undefined)[]
): maplibregl.FilterSpecification | null {
  const valid = filters.filter((f): f is maplibregl.FilterSpecification => f != null);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];
  return ["all", ...valid] as maplibregl.FilterSpecification;
}


function applyEnergyTypeFilters(
  map: maplibregl.Map,
  activeKeys: Set<string>,
  layerVis: Record<string, boolean> = readLayerVis(),
) {
  const hideAll = activeKeys.size === 0;
  const etExpr = buildEnergyTypeFilterExpr(activeKeys);
  const capacityFilter = buildGenerationPowerFilter();
  const lifecycleFilter = buildRetiredMapEntityFilter(GRID_RELEASE_FOR_MAP.get(map));

  for (const id of GEN_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    if (hideAll) {
      map.setLayoutProperty(id, "visibility", "none");
      continue;
    }
    map.setLayoutProperty(id, "visibility", "visible");
    const base = GEN_LAYER_BASE_FILTERS.get(id) ?? null;
    map.setFilter(id, combineFilters(base, etExpr, capacityFilter, lifecycleFilter));
  }
  const plantVisibility = buildOsmPlantVisibilityFilter();
  for (const g of WORLD_GEN_OSM_LAYERS) {
    const mapId = `world-${g.id}`;
    if (!map.getLayer(mapId)) continue;
    if (hideAll) {
      map.setLayoutProperty(mapId, "visibility", "none");
      continue;
    }
    const visible = layerVis[g.id] !== false ? "visible" : "none";
    map.setLayoutProperty(mapId, "visibility", visible);
    map.setFilter(mapId, combineFilters(plantVisibility, etExpr, capacityFilter));
  }

  if (map.getLayer(OPERATOR_LAYER_POINT_ID)) {
    if (hideAll) {
      map.setLayoutProperty(OPERATOR_LAYER_POINT_ID, "visibility", "none");
    } else {
      map.setLayoutProperty(OPERATOR_LAYER_POINT_ID, "visibility", "visible");
      map.setFilter(OPERATOR_LAYER_POINT_ID, combineFilters(etExpr, capacityFilter));
    }
  }
  if (UNIFIED_GRID) applyGridSupplementFilters(map, GRID_SUPPLEMENT_MODE.get(map) ?? false);
}

const GRID_SUPPLEMENT_MODE = new WeakMap<maplibregl.Map, boolean>();
const GRID_SOURCE_SELECTION = new WeakMap<maplibregl.Map, readonly string[]>();
const GRID_RELEASE_FOR_MAP = new WeakMap<maplibregl.Map, string>();

/** Filter every layer reading the local archive, including polygon/line/point variants. */
function applyGridSupplementFilters(map: maplibregl.Map, onlySupplements: boolean) {
  GRID_SUPPLEMENT_MODE.set(map, onlySupplements);
  for (const layer of map.getStyle()?.layers ?? []) {
    if (!("source" in layer) || !["power", NETWORK_OVERVIEW_SOURCE].includes(layer.source) || !map.getLayer(layer.id)) continue;
    const base = gridSupplementFilter(map.getFilter(layer.id) as maplibregl.FilterSpecification | undefined, onlySupplements);
    map.setFilter(layer.id, gridSourceFilter(base, GRID_SOURCE_SELECTION.get(map) ?? []));
  }
}

const ENTSOE_PLANT_LAYERS = new Set<string>([
  "gen_xlarge",
  "gen_offshore",
  "gen_osm_xlarge",
  "gen_osm_large",
]);

const ENTSOE_SINGLE_KEY = "__single__";

type EntsoeUnitState = {
  matches: PlantNameMatch[];
  pickedEic: string | null;
  hourly: HourlyMwPoint[];
  seriesLoading: boolean;
  seriesErr: string | null;
};

function buildEntsoeTargets(
  selected: PowerGridMapSelection,
  firestoreDetail: Record<string, unknown> | null,
  firestoreClusterRows: FirestoreClusterRow[] | null,
): { key: string; plantName: string }[] {
  const rawId = selected.properties.id;
  const unitId = rawId !== undefined && rawId !== null ? String(rawId) : "";
  const tileName = String(selected.properties.name ?? "").trim();

  if (isClusterId(unitId)) {
    if (!firestoreClusterRows?.length) return [];
    return firestoreClusterRows
      .filter((r) => {
        if (!r.data || r.loadErr) return false;
        // Endgültig stillgelegte Einheiten (betriebsstatus 38) kein ENTSO-E-Target
        const st = r.data.betriebsstatus;
        if (st !== undefined && st !== null) {
          try { if (Number(st) === 38) return false; } catch { /* ignore */ }
        }
        return true;
      })
      .map((r) => {
        const mast = String(r.data!.nameStromerzeugungseinheit ?? "").trim();
        return {
          key: r.unitId,
          plantName: mast || tileName || r.unitId,
        };
      });
  }

  const mastName =
    firestoreDetail && typeof firestoreDetail.nameStromerzeugungseinheit === "string"
      ? firestoreDetail.nameStromerzeugungseinheit.trim()
      : "";
  const plantName = mastName || tileName;
  if (!plantName) return [];
  return [{ key: ENTSOE_SINGLE_KEY, plantName }];
}

// ─── Layer visibility (localStorage, nur Leitungen) ──────────────────────────

/** Applies saved line-layer visibility; Erzeuger nur über applyEnergyTypeFilters. */
function applyLayerVis(map: maplibregl.Map, vis: Record<string, boolean>) {
  for (const id of LAYER_IDS_KARTE_EINSTELLUNGEN) {
    if (id.startsWith("gen_osm_")) continue;
    const visible = vis[id] !== false ? "visible" : "none";
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible);
    const worldId = `world-${id}`;
    if (map.getLayer(worldId)) map.setLayoutProperty(worldId, "visibility", visible);
    if (map.getLayer(`${id}-hvdc`)) map.setLayoutProperty(`${id}-hvdc`, "visibility", vis.lines_hvdc !== false ? "visible" : "none");
  }
  for (const id of PT_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "visible");
  }
  if (map.getLayer(NETWORK_OVERVIEW_LAYER)) map.setLayoutProperty(NETWORK_OVERVIEW_LAYER, "visibility", vis.lines_lv !== false ? "visible" : "none");
  if (map.getLayer("lines_lv-hvdc")) map.setLayoutProperty("lines_lv-hvdc", "visibility", vis.lines_hvdc !== false ? "visible" : "none");
}

/** Adds the PMTiles source and all power-grid layers to the map. Returns `null` on success, otherwise an error message string. */
function addSourceAndLayers(
  map: maplibregl.Map,
  pmtilesUrl: string,
  genRadiusScaleMode: GenRadiusScaleMode,
  visualStyles?: ResolvedVisualStyles,
): string | null {
  if (map.getSource("power")) return null;
  try {
    map.addSource("power", { type: "vector", url: `pmtiles://${pmtilesUrl}` });
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }

  const styles = visualStyles ?? readResolvedVisualStyles();
  const releaseId = mapReleaseId(pmtilesUrl);
  if (releaseId) GRID_RELEASE_FOR_MAP.set(map, releaseId);
  const lineLayers = buildLineLayers(styles);
  const energyColorExpr = buildEnergyTypeColorExpr(styles.energyTypes);
  const hvdcFilter = buildHvdcLineFilter(releaseId);
  const activeNetworkFilter = buildActiveNetworkFilter(releaseId);
  const addPowerLayer = (layer: maplibregl.LayerSpecification) => map.addLayer(withPowerLayerZoom(layer));

  if (UNIFIED_GRID) {
    for (const layer of GRID_EXTRA_LAYERS) {
      if (map.getLayer(layer.id)) continue;
      addPowerLayer(layer);
    }
    ensureGeneratorCircleImage(map);
    addPowerLayer(buildGeneratorSymbolLayer({ id: "plants", source: "power", sourceLayer: "plants",
      radius: buildGeoJsonGenCircleRadiusExpr(genRadiusScaleMode), color: energyColorExpr, minzoom: 4 }));
    ensureSubstationSquareImage(map);
    const cabinet = styles.infrastructure.cabinets;
    addPowerLayer(buildSubstationSymbolLayer({ id: "distribution-cabinets", source: "power", sourceLayer: "infrastructure_other",
      filter: CABINET_FILTER, minzoom: 12, color: cabinet.color, radius: cabinet.r }));
  }

  for (const L of lineLayers) {
    if (map.getLayer(L.id)) continue;
    addPowerLayer(
      {
        id: L.id,
        type: "line",
        source: "power",
        "source-layer": L.sourceLayer ?? L.id,
        minzoom: UNIFIED_GRID && !EXPLICIT_NATIVE_LINE_ZOOMS.has(L.id) ? 0 : L.minzoom ?? 0,
        filter: combineFilters(POWER_LINE_GEOMETRY_FILTER, L.baseFilter ?? null, activeNetworkFilter,
          L.id === "lines_hvdc" ? null : ["!", hvdcFilter]) ?? undefined,
        paint: {
          "line-color": L.color,
          "line-width": L.width,
          "line-opacity": 0.92,
          ...(L.dasharray ? { "line-dasharray": L.dasharray } : {}),
        },
      } as maplibregl.LayerSpecification,
    );
    if (L.id !== "lines_hvdc" && !map.getLayer(`${L.id}-hvdc`)) {
      const hvdc = styles.lines.lines_hvdc;
      addPowerLayer({ id: `${L.id}-hvdc`, source: "power", "source-layer": L.sourceLayer ?? L.id, type: "line",
        minzoom: UNIFIED_GRID && !EXPLICIT_NATIVE_LINE_ZOOMS.has(L.id) ? 0 : L.minzoom ?? 0, filter: combineFilters(hvdcFilter, L.baseFilter ?? null, activeNetworkFilter) ?? undefined,
        paint: { "line-color": hvdc.color, "line-width": hvdc.width, "line-opacity": 0.92, "line-dasharray": [2, 1.2] } });
    }
  }

  // Distribution cables use native detail tiles from zoom 10 onward.
  // Remove the earlier zoom-8/9 preview if restoring an existing map style.
  if (map.getLayer(NETWORK_OVERVIEW_LAYER)) map.removeLayer(NETWORK_OVERVIEW_LAYER);
  if (map.getSource(NETWORK_OVERVIEW_SOURCE)) map.removeSource(NETWORK_OVERVIEW_SOURCE);

  for (const g of GEN_LAYERS) {
    if (UNIFIED_GRID && g.id.endsWith("_wf")) continue;
    if (map.getLayer(g.id)) continue;
    ensureGeneratorCircleImage(map);
    addPowerLayer(buildGeneratorSymbolLayer({
        id: g.id, source: "power", sourceLayer: g.sourceLayer ?? g.id,
        minzoom: !UNIFIED_GRID && g.id.endsWith("_wf") ? g.minzoom : 4,
        ...(g.maxzoom != null ? { maxzoom: g.maxzoom } : {}),
        ...(!UNIFIED_GRID && g.baseFilter != null ? { filter: g.baseFilter } : {}),
        radius: buildGenCircleRadiusExpr(genRadiusScaleMode, g), color: energyColorExpr,
    }));
  }

  for (const id of PT_LAYER_IDS) {
    const p = styles.infrastructure[id];
    if (!p || map.getLayer(id)) continue;
    const meta = PT_LAYER_META.find((m) => m.id === id);
    if (id === "substations") {
      ensureSubstationSquareImage(map);
      addPowerLayer(buildSubstationSymbolLayer({ id, source: "power",
        minzoom: UNIFIED_GRID ? 0 : meta?.minzoom ?? 12,
        color: p.color, radius: p.r,
      }));
      continue;
    }
    ensureGeneratorCircleImage(map);
    addPowerLayer(buildGeneratorSymbolLayer({ id, source: "power", sourceLayer: id,
      minzoom: UNIFIED_GRID ? 0 : meta?.minzoom ?? 10, radius: p.r, color: p.color }));
  }

  return null;
}

/** OSM-Welt (power-world.pmtiles): nur außerhalb Europa, bei Zoom über Kacheln hinaus. */
function addWorldSourceAndLayers(
  map: maplibregl.Map,
  pmtilesUrl: string,
  genRadiusScaleMode: GenRadiusScaleMode,
  visualStyles?: ResolvedVisualStyles,
): string | null {
  if (map.getSource("power-world")) return null;
  try {
    map.addSource("power-world", { type: "vector", url: `pmtiles://${pmtilesUrl}` });
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }

  const styles = visualStyles ?? readResolvedVisualStyles();
  const lineLayers = WORLD_LINE_LAYER_META.map((meta) => ({
    ...meta,
    color: styles.lines[meta.id]?.color ?? "#94a3b8",
    width: (styles.lines[meta.id]?.width ?? 1) * 0.85,
  }));
  const energyColorExpr = buildEnergyTypeColorExpr(styles.energyTypes);
  const outsideEu = buildOutsideEuropeFilter();
  const plantVisibility = buildOsmPlantVisibilityFilter();

  for (const L of lineLayers) {
    if (map.getLayer(`world-${L.id}`)) continue;
    map.addLayer(
      {
        id: `world-${L.id}`,
        type: "line",
        source: "power-world",
        "source-layer": L.id,
        minzoom: L.minzoom ?? 0,
        filter: combineFilters(outsideEu, POWER_LINE_GEOMETRY_FILTER) ?? undefined,
        paint: {
          "line-color": L.color,
          "line-width": L.width,
          "line-opacity": 0.72,
          ...(L.dasharray ? { "line-dasharray": L.dasharray } : {}),
        },
      } as maplibregl.LayerSpecification,
    );
  }

  for (const g of WORLD_GEN_OSM_LAYERS) {
    if (map.getLayer(`world-${g.id}`)) continue;
    ensureGeneratorCircleImage(map);
    map.addLayer(buildGeneratorSymbolLayer({
        id: `world-${g.id}`, source: "power-world", sourceLayer: g.id,
        minzoom: 4,
        filter: plantVisibility,
        radius: buildGenCircleRadiusExpr(genRadiusScaleMode, g), color: energyColorExpr,
    }));
  }

  for (const meta of PT_LAYER_META) {
    const id = meta.id;
    const p = styles.infrastructure[id];
    if (!p || map.getLayer(`world-${id}`)) continue;
    if (id === "substations") {
      ensureSubstationSquareImage(map);
      map.addLayer(withPowerLayerZoom(buildSubstationSymbolLayer({
        id: `world-${id}`, source: "power-world", minzoom: meta.minzoom,
        color: p.color, radius: Math.max(1.2, p.r * 0.75), filter: outsideEu,
      })));
      continue;
    }
    ensureGeneratorCircleImage(map);
    map.addLayer(buildGeneratorSymbolLayer({ id: `world-${id}`, source: "power-world", sourceLayer: id,
      minzoom: meta.minzoom, filter: outsideEu, radius: Math.max(1.2, p.r * 0.75), color: p.color }));
  }

  return null;
}

/** Wendet gespeicherte Farb-/Stärke-Anpassungen auf bestehende Layer an. */
function applyVisualCustomization(map: maplibregl.Map, visualStyles?: ResolvedVisualStyles) {
  const styles = visualStyles ?? readResolvedVisualStyles();
  if (map.getLayer(NETWORK_OVERVIEW_LAYER)) {
    map.setPaintProperty(NETWORK_OVERVIEW_LAYER, "line-color", styles.lines.lines_lv.color);
    map.setPaintProperty(NETWORK_OVERVIEW_LAYER, "line-width", styles.lines.lines_lv.width);
  }
  const lineLayers = buildLineLayers(styles);
  for (const L of lineLayers) {
    if (map.getLayer(L.id)) {
      map.setPaintProperty(L.id, "line-color", L.color);
      map.setPaintProperty(L.id, "line-width", L.width);
    }
    if (map.getLayer(`${L.id}-hvdc`)) {
      map.setPaintProperty(`${L.id}-hvdc`, "line-color", styles.lines.lines_hvdc.color);
      map.setPaintProperty(`${L.id}-hvdc`, "line-width", styles.lines.lines_hvdc.width);
    }
    const worldId = `world-${L.id}`;
    if (map.getLayer(worldId)) {
      map.setPaintProperty(worldId, "line-color", L.color);
      map.setPaintProperty(worldId, "line-width", (L.width ?? 1) * 0.85);
    }
  }
  const energyColorExpr = buildEnergyTypeColorExpr(styles.energyTypes);
  for (const g of [...GEN_LAYERS, ...WORLD_GEN_OSM_LAYERS]) {
    const id = g.id.startsWith("gen_osm_") ? `world-${g.id}` : g.id;
    updateGeneratorSymbolPaint(map, id, undefined, energyColorExpr);
  }
  updateGeneratorSymbolPaint(map, "plants", undefined, energyColorExpr);
  if (map.getLayer("distribution-cabinets")) {
    updateSubstationSymbolStyle(map, "distribution-cabinets", { color: styles.infrastructure.cabinets.color, radius: styles.infrastructure.cabinets.r });
  }
  for (const id of PT_LAYER_IDS) {
    const p = styles.infrastructure[id];
    if (!p || !map.getLayer(id)) continue;
    if (id === "substations") {
      updateSubstationSymbolStyle(map, id, { color: p.color, radius: p.r });
      if (map.getLayer(`world-${id}`)) {
        updateSubstationSymbolStyle(map, `world-${id}`, { color: p.color, radius: Math.max(1.2, p.r * 0.75) });
      }
      continue;
    }
    updateGeneratorSymbolPaint(map, id, p.r, p.color);
    updateGeneratorSymbolPaint(map, `world-${id}`, Math.max(1.2, p.r * 0.75), p.color);
  }
}

const POWER_STYLE_LAYER_IDS = new Set<string>([
  NETWORK_OVERVIEW_LAYER,
  ...GRID_EXTRA_LAYER_IDS,
  ...LINE_LAYER_META.map((l) => l.id),
  ...LINE_LAYER_META.filter((l) => l.id !== "lines_hvdc").map((l) => `${l.id}-hvdc`),
  ...GEN_LAYERS.map((g) => g.id),
  ...PT_LAYER_IDS,
  ...WORLD_LINE_LAYER_META.map((l) => `world-${l.id}`),
  ...WORLD_GEN_OSM_LAYERS.map((g) => `world-${g.id}`),
  ...PT_LAYER_IDS.map((id) => `world-${id}`),
  ...TYNDP_MAP_LAYER_IDS,
  ...NETZAUSBAU_MAP_LAYER_IDS,
]);

function classifyBasemapLayer(
  layer: maplibregl.LayerSpecification,
): BasemapLayerToggleKey | null {
  const id = layer.id.toLowerCase();
  if (id === "hybrid-labels" || id.includes("label") || id.includes("place") || id.includes("poi")) {
    return "labels";
  }
  if (
    id.includes("road") ||
    id.includes("transport") ||
    id.includes("highway") ||
    id.includes("bridge") ||
    id.includes("tunnel") ||
    id.includes("rail") ||
    id.includes("aeroway")
  ) {
    return "roads";
  }
  if (id.includes("boundary") || id.includes("admin")) return "boundaries";
  if (id.includes("water") || id.includes("ocean") || id.includes("marine")) return "water";
  if (id.includes("building")) return "buildings";
  if (
    id.includes("landcover") ||
    id.includes("landuse") ||
    id.includes("park") ||
    id.includes("grass") ||
    id.includes("wood")
  ) {
    return "landcover";
  }
  if (layer.type === "symbol") return "labels";
  return null;
}

const BASEMAP_VECTOR_PAINT_KEYS: Partial<Record<string, string[]>> = {
  fill: ["fill-color", "fill-outline-color"],
  line: ["line-color"],
  circle: ["circle-color", "circle-stroke-color"],
  symbol: ["text-color", "icon-color"],
  background: ["background-color"],
};

type BasemapPaintSnapshot = Map<string, Record<string, unknown>>;
const basemapPaintSnapshots = new WeakMap<maplibregl.Map, BasemapPaintSnapshot>();

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

function parseCssColor(input: string): [number, number, number, number] | null {
  const s = input.trim();
  const hex = s.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
        255,
      ];
    }
    if (h.length === 6) {
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255];
    }
    if (h.length === 8) {
      return [
        parseInt(h.slice(0, 2), 16),
        parseInt(h.slice(2, 4), 16),
        parseInt(h.slice(4, 6), 16),
        parseInt(h.slice(6, 8), 16),
      ];
    }
  }
  const rgb = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgb) {
    const a = rgb[4] !== undefined ? Number(rgb[4]) : 1;
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), a * 255];
  }
  return null;
}

function formatCssColor(r: number, g: number, b: number, a = 255): string {
  if (a >= 255) return `rgb(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)})`;
  return `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${Math.min(1, Math.max(0, a / 255)).toFixed(3)})`;
}

function adjustCssColor(color: string, pres: PgmBasemapPresentation): string {
  const parsed = parseCssColor(color);
  if (!parsed) return color;
  let [r, g, b, a] = parsed;

  const brightness = pres.brightness / 100;
  r *= brightness;
  g *= brightness;
  b *= brightness;

  const contrast = pres.contrast / 100;
  r = (r - 128) * contrast + 128;
  g = (g - 128) * contrast + 128;
  b = (b - 128) * contrast + 128;

  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  const saturation = pres.saturation / 100;
  r = gray + (r - gray) * saturation;
  g = gray + (g - gray) * saturation;
  b = gray + (b - gray) * saturation;

  return formatCssColor(r, g, b, a);
}

function isAdjustablePaintValue(value: unknown): value is string {
  return typeof value === "string" && parseCssColor(value) !== null;
}

function mapRasterTonePercent(percent: number): number {
  return Math.min(1, Math.max(-1, percent / 100 - 1));
}

export function resetBasemapPaintSnapshot(map: maplibregl.Map) {
  basemapPaintSnapshots.delete(map);
}

function captureBasemapPaintSnapshot(map: maplibregl.Map) {
  const style = map.getStyle();
  if (!style?.layers) return;
  const snap: BasemapPaintSnapshot = new Map();
  for (const layer of style.layers) {
    if (POWER_STYLE_LAYER_IDS.has(layer.id) || !map.getLayer(layer.id)) continue;
    if (layer.type === "raster") {
      snap.set(layer.id, { __raster: true });
      continue;
    }
    const keys = BASEMAP_VECTOR_PAINT_KEYS[layer.type];
    if (!keys?.length) continue;
    const props: Record<string, unknown> = {};
    for (const key of keys) {
      try {
        props[key] = map.getPaintProperty(layer.id, key);
      } catch {
        /* ignore */
      }
    }
    if (Object.keys(props).length > 0) snap.set(layer.id, props);
  }
  basemapPaintSnapshots.set(map, snap);
}

function applyBasemapLocale(map: maplibregl.Map, styleId: MapStyleId, presentation?: PgmBasemapPresentation, locale: SupportedLocale = getClientLocale()) {
  if (isVectorCartoBasemapStyle(styleId)) {
    applyLocalizedBasemapLabels(map, locale, POWER_STYLE_LAYER_IDS);
  }
  applyBasemapPresentation(map, presentation);
}

/** Farbanpassung nur auf Basiskarten-Layer (Stromnetz unverändert). */
function applyBasemapPresentation(map: maplibregl.Map, presentation?: PgmBasemapPresentation) {
  const pres = presentation ?? readResolvedBasemapPresentation();
  map.getCanvasContainer().style.filter = "";

  let snap = basemapPaintSnapshots.get(map);
  if (!snap?.size) {
    captureBasemapPaintSnapshot(map);
    snap = basemapPaintSnapshots.get(map);
  }

  const style = map.getStyle();
  if (!style?.layers) return;
  const defaults =
    pres.saturation === DEFAULT_BASEMAP_PRESENTATION.saturation &&
    pres.brightness === DEFAULT_BASEMAP_PRESENTATION.brightness &&
    pres.contrast === DEFAULT_BASEMAP_PRESENTATION.contrast;

  for (const layer of style.layers) {
    if (POWER_STYLE_LAYER_IDS.has(layer.id)) continue;
    if (!map.getLayer(layer.id)) continue;

    const category = classifyBasemapLayer(layer);
    if (category !== null) {
      map.setLayoutProperty(layer.id, "visibility", pres.layers[category] ? "visible" : "none");
    } else {
      map.setLayoutProperty(layer.id, "visibility", "visible");
    }

    const original = snap?.get(layer.id);
    if (!original) continue;

    if (original.__raster) {
      if (defaults) {
        map.setPaintProperty(layer.id, "raster-saturation", 0);
        map.setPaintProperty(layer.id, "raster-contrast", 0);
        map.setPaintProperty(layer.id, "raster-brightness-min", 0);
        map.setPaintProperty(layer.id, "raster-brightness-max", 1);
      } else {
        map.setPaintProperty(layer.id, "raster-saturation", mapRasterTonePercent(pres.saturation));
        map.setPaintProperty(layer.id, "raster-contrast", mapRasterTonePercent(pres.contrast));
        map.setPaintProperty(layer.id, "raster-brightness-min", 0);
        map.setPaintProperty(layer.id, "raster-brightness-max", pres.brightness / 100);
      }
      continue;
    }

    for (const [key, value] of Object.entries(original)) {
      if (key === "__raster") continue;
      if (defaults) {
        map.setPaintProperty(layer.id, key, value);
      } else if (isAdjustablePaintValue(value)) {
        map.setPaintProperty(layer.id, key, adjustCssColor(value, pres));
      }
    }
  }
}

// ─── Utility functions ────────────────────────────────────────────────────────

export type PowerGridMapSelection = {
  layerId: string;
  properties: Record<string, unknown>;
  lngLat: [number, number];
  geometry?: GeoJSON.Geometry;
  resolvedGeometry?: GeoJSON.Geometry;
  coordinateExact?: boolean;
  locationConfirmed?: boolean;
};

function GridSelectionDetailCard({ selection, release, mapUi, onClose, onGeometryResolved, hidden = false }: {
  selection: PowerGridMapSelection;
  release: GridRelease | null;
  mapUi: (typeof PGM_MAP_UI)[keyof typeof PGM_MAP_UI];
  onClose: (canonicalId: string) => void;
  onGeometryResolved: (canonicalId: string, geometry: GeoJSON.Geometry) => void;
  hidden?: boolean;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const headingId = useId();
  const canonicalId = gridCanonicalId(selection.properties);
  if (!canonicalId) return null;
  const typeLabel = selection.layerId === "lines_hvdc"
    ? getLayerLabel("lines_hvdc", locale)
    : gridEntityLabel(String(selection.properties.entity_type ?? ""), locale);
  const name = typeof selection.properties.name === "string" ? selection.properties.name.trim() : "";
  const heading = name || typeLabel;
  return <article
    hidden={hidden}
    data-testid="map-grid-detail-card"
    data-canonical-id={canonicalId}
    aria-labelledby={headingId}
    className={`shrink-0 rounded-md p-3 text-xs ${mapUi.detailPanel}`}
  >
    <div className="flex items-start justify-between gap-2 border-b border-neutral-200 pb-2 pgm-dark:border-[var(--border-default)]">
      <div className="min-w-0">
        <h3 id={headingId} className="font-semibold text-sm text-neutral-800 pgm-dark:text-[var(--fg-strong)] leading-snug">{heading}</h3>
        {heading !== typeLabel && <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5">{typeLabel}</p>}
        <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5 font-mono break-all">
          {selection.lngLat[1].toFixed(5)}, {selection.lngLat[0].toFixed(5)}
        </p>
      </div>
      <button type="button" className={`shrink-0 rounded px-2 py-0.5 ${mapUi.detailClose}`}
        onClick={() => onClose(canonicalId)} aria-label={t("common.close")} title={heading}>
        <Icon name="close" size={14} />
      </button>
    </div>
    {/* Plants, generators and untyped energy objects (OSM "Block G"); never lines, substations, masts or areas. */}
    {!/line|cable|substation|transformer|converter|tower|pole|area|portal|switch|busbar|compensator/.test(String(selection.properties.entity_type ?? "")) && selection.layerId !== "lines_hvdc" ? (
      <PlantPageLinks lngLat={selection.lngLat} name={name} />
    ) : null}
    <GridSourceDetails canonicalId={canonicalId} releaseId={release?.release_id}
      tileProperties={selection.properties} sourceRegistry={release?.source_registry}
      onGeometryResolved={onGeometryResolved}
      renderPhoto={(properties) => <OsmPlantPhotoBlock properties={properties} mapUi={mapUi} />} />
  </article>;
}

function OsmPlantPhotoBlock({
  properties,
  mapUi,
}: {
  properties: Record<string, unknown>;
  mapUi: (typeof PGM_MAP_UI)[keyof typeof PGM_MAP_UI];
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const imageUrl = typeof properties.image_url === "string" ? properties.image_url.trim() : "";
  if (!imageUrl) return null;
  const isSatellite = properties.image_kind === "satellite";
  const isAerial = properties.image_kind === "aerial";
  const modifications = typeof properties.image_modifications === "string" ? properties.image_modifications : "";
  const acquiredAt = typeof properties.image_acquired_at === "string" ? properties.image_acquired_at.slice(0, 10) : "";
  const credit =
    typeof properties.image_credit === "string" && properties.image_credit.trim()
      ? properties.image_credit.trim()
      : "Wikimedia Commons";
  const wikipediaUrl =
    typeof properties.wikipedia_url === "string" ? properties.wikipedia_url.trim() : "";
  const imageSourceUrl =
    typeof properties.image_source_url === "string" ? properties.image_source_url.trim() : "";
  const imageLicense =
    typeof properties.image_license === "string" ? properties.image_license.trim() : "";
  const imageLicenseUrl =
    typeof properties.image_license_url === "string" ? properties.image_license_url.trim() : "";
  const creditUrl = imageSourceUrl || wikipediaUrl;

  return (
    <div className="mt-2 overflow-hidden rounded-md border border-neutral-200/90 bg-neutral-50/80 pgm-dark:border-[var(--border-default)] pgm-dark:bg-[var(--bg-surface-muted)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- geprüfte Commons-Vorschau oder statisches Satellitenbild */}
      <img
        src={imageUrl}
        alt=""
        className={`block w-full max-h-40 ${isSatellite || isAerial ? "object-contain" : "object-cover"}`}
        loading="lazy"
        decoding="async"
      />
      <p className={`px-2 py-1.5 text-[10px] leading-snug ${mapUi.detailMuted}`}>
        {t("mastr.photoCredit" as Parameters<typeof t>[0], { credit: "" })}{" "}
        {creditUrl ? (
          <a
            href={creditUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-neutral-700 pgm-dark:hover:text-[var(--fg-muted)]"
          >
            {credit}
          </a>
        ) : (
          credit
        )}{" "}
        {imageLicense ? (
          <>
            · {imageLicenseUrl ? (
              <a
                href={imageLicenseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-neutral-700 pgm-dark:hover:text-[var(--fg-muted)]"
              >
                {imageLicense}
              </a>
            ) : (
              imageLicense
            )}
          </>
        ) : null}{" "}
        {isSatellite
          ? `(${locale === "de" ? "Satellitenaufnahme" : "Satellite image"}${acquiredAt ? ` · ${acquiredAt}` : ""})`
          : isAerial ? `(${locale === "de" ? "Luftbild" : "Aerial image"}${acquiredAt ? ` · ${acquiredAt}` : ""})` : "(Wikimedia Commons)"}
        {modifications ? ` · ${modifications}` : null}
      </p>
    </div>
  );
}

function DetailPropertyDl({
  data,
  source,
  previewKeys,
  t,
}: {
  data: Record<string, unknown>;
  source: "tile" | "firestore";
  previewKeys?: readonly string[];
  t: ReturnType<typeof useTranslations>;
}) {
  const { locale } = useLocale();
  const [moreOpen, setMoreOpen] = useState(false);
  const hidden = new Set<string>(TILE_DETAIL_HIDDEN_KEYS);
  const keys = sortDetailKeys(
    Object.keys(data).filter((k) => !hidden.has(k)),
    source,
  );

  const primaryKeys = previewKeys?.length
    ? previewKeys.filter((pk) => keys.includes(pk))
    : keys;
  const extraKeys = previewKeys?.length ? keys.filter((k) => !previewKeys.includes(k)) : [];

  const renderDl = (keyList: string[]) => (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
      {keyList.map((k) => {
        const row = formatDetailRow(k, data[k], source, locale);
        return (
          <Fragment key={k}>
            <dt className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] shrink-0 max-w-[11rem] leading-snug">
              {row.label}
            </dt>
            <dd className="m-0 min-w-0 text-neutral-900 pgm-dark:text-[var(--fg-strong)] break-words leading-snug">
              {row.href ? (
                <a
                  href={row.href}
                  className="text-[11px] underline hover:text-neutral-700 pgm-dark:hover:text-[var(--fg-muted)]"
                  {...(row.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {row.value}
                </a>
              ) : (
                <span className="text-[11px]">{row.value}</span>
              )}
              {row.hint ? (
                <span className="block font-mono text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5 leading-snug">
                  {row.hint}
                </span>
              ) : null}
            </dd>
          </Fragment>
        );
      })}
    </dl>
  );

  return (
    <div className="space-y-1.5">
      {renderDl(primaryKeys)}
      {extraKeys.length > 0 ? (
        moreOpen ? (
          <>
            {renderDl(extraKeys)}
            <button
              type="button"
              className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
              onClick={() => setMoreOpen(false)}
            >
              {t("map.showLess")}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
            onClick={() => setMoreOpen(true)}
          >
            {t("map.showMore", { count: extraKeys.length })}
          </button>
        )
      ) : null}
    </div>
  );
}

function PypsaDetailPropertyDl({
  data,
  previewKeys,
  t,
}: {
  data: Record<string, unknown>;
  previewKeys?: readonly string[];
  t: ReturnType<typeof useTranslations>;
}) {
  const { locale } = useLocale();
  const [moreOpen, setMoreOpen] = useState(false);
  const keys = sortPypsaDetailKeys(Object.keys(data));
  const primaryKeys = previewKeys?.length
    ? previewKeys.filter((pk) => keys.includes(pk))
    : keys;
  const extraKeys = previewKeys?.length ? keys.filter((k) => !previewKeys.includes(k)) : [];

  const renderDl = (keyList: string[]) => (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
      {keyList.map((k) => {
        const row = formatPypsaDetailRow(k, data[k], locale);
        if (!row) return null;
        return (
          <Fragment key={k}>
            <dt className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] shrink-0 max-w-[11rem] leading-snug">
              {row.label}
            </dt>
            <dd className="m-0 min-w-0 text-neutral-900 pgm-dark:text-[var(--fg-strong)] break-words leading-snug">
              <span className="text-[11px]">{row.display}</span>
            </dd>
          </Fragment>
        );
      })}
    </dl>
  );

  return (
    <div className="space-y-1.5">
      {renderDl(primaryKeys)}
      {extraKeys.length > 0 ? (
        moreOpen ? (
          <>
            {renderDl(extraKeys)}
            <button
              type="button"
              className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
              onClick={() => setMoreOpen(false)}
            >
              {t("map.showLess")}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
            onClick={() => setMoreOpen(true)}
          >
            {t("map.showMore", { count: extraKeys.length })}
          </button>
        )
      ) : null}
    </div>
  );
}

/** Tile-Cluster (`id` = `c:SEE…,SEE…`) oder Windpark-Cluster (`id` = `wf:SEE…,SEE…`) oder Solarpark-Cluster (`id` = `sf:SEE…`) → Liste der EinheitMastrNummern. */
function parseClusterUnitIds(rawId: string): string[] {
  const s = rawId.trim();
  const prefix = s.startsWith("c:") ? "c:" : s.startsWith("wf:") ? "wf:" : s.startsWith("sf:") ? "sf:" : null;
  if (!prefix) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of s.slice(prefix.length).split(",")) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** Gibt true zurück wenn die id zu einem Mehrturbinen-Cluster gehört (c:, wf: oder sf:). */
function isClusterId(rawId: string): boolean {
  return rawId.startsWith("c:") || rawId.startsWith("wf:") || rawId.startsWith("sf:");
}

type FirestoreClusterRow = {
  unitId: string;
  data: Record<string, unknown> | null;
  loadErr?: string;
};

// ─── SVG chart ────────────────────────────────────────────────────────────────

function EntsoePlantMwChart({
  points,
  emptyMode = "message",
  t,
}: {
  points: HourlyMwPoint[];
  emptyMode?: "message" | "silent";
  t: ReturnType<typeof useTranslations>;
}) {
  const w = 280;
  const h = 112;
  const pad = { l: 38, r: 6, t: 6, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  if (points.length < 2) {
    if (emptyMode === "silent") return null;
    return null;
  }

  const tMin = points[0].t;
  const tMax = points[points.length - 1].t;
  const mwVals = points.map((p) => p.mw).filter((x) => Number.isFinite(x));
  const mwMax = Math.max(...mwVals, 1e-6);
  const span = tMax - tMin || 1;

  const xAt = (t: number) => pad.l + ((t - tMin) / span) * plotW;
  const yAt = (mw: number) => pad.t + plotH - (mw / mwMax) * plotH;

  const pathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(p.t).toFixed(1)} ${yAt(p.mw).toFixed(1)}`)
    .join(" ");

  return (
    <svg
      className="mt-2 w-full max-w-[280px]"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={t("map.entsoeGenerationAria")}
    >
      <rect x={pad.l} y={pad.t} width={plotW} height={plotH} fill="rgba(148,163,184,0.06)" rx={2} />
      <line
        x1={pad.l} x2={pad.l + plotW}
        y1={pad.t + plotH} y2={pad.t + plotH}
        stroke="currentColor"
        className="text-neutral-300 pgm-dark:text-[var(--fg-muted)]"
        strokeWidth={1}
      />
      <path d={pathD} fill="none" stroke="#171717" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      <text x={pad.l} y={h - 6} fontSize={9} className="fill-neutral-500 pgm-dark:fill-[var(--fg-subtle)]">
        {formatDeLocalChartAxis(tMin)}
      </text>
      <text x={pad.l + plotW} y={h - 6} fontSize={9} textAnchor="end" className="fill-neutral-500 pgm-dark:fill-[var(--fg-subtle)]">
        {formatDeLocalChartAxis(tMax)}
      </text>
      <text x={pad.l} y={pad.t + 10} fontSize={9} className="fill-neutral-500 pgm-dark:fill-[var(--fg-subtle)]">
        {t("map.chartMaxMw", { value: formatInt(mwMax) })}
      </text>
    </svg>
  );
}

function fmtOutageRangeBrief(ev: ParsedOutageEvent): string {
  const a = ev.startMs != null ? formatDeLocalDateTimeShort(ev.startMs) : "?";
  const b = ev.endMs != null ? formatDeLocalDateTimeShort(ev.endMs) : "…";
  return `${a} – ${b}`;
}

function outageGenUnitsTableHref(opts: {
  plantLabel: string;
  pickedEic: string | null;
  productionResourceIds: Iterable<string>;
}): string {
  const parts = [opts.plantLabel.trim()];
  const pe = opts.pickedEic?.trim();
  if (pe) parts.push(pe);
  for (const rid of opts.productionResourceIds) {
    const s = rid?.trim();
    if (s) parts.push(s);
  }
  const uniq = [...new Set(parts.filter(Boolean))];
  const q = uniq.join(" ");
  const params = q.length >= 2 ? `?${new URLSearchParams({ q }).toString()}` : "";
  return `/statistics/generation/outages-generation-units${params}`;
}

function UnitGenerationOutagesBlock({
  plantLabel,
  entsoeState,
  outageEvents,
  outageLoading,
  outageErr,
  t,
}: {
  plantLabel: string;
  entsoeState: EntsoeUnitState | undefined;
  outageEvents: ParsedOutageEvent[];
  outageLoading: boolean;
  outageErr: string | null;
  t: ReturnType<typeof useTranslations>;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const filtered =
    outageEvents.length > 0
      ? sortOutageEventsByStartDesc(
          filterOutageEventsForPlant(outageEvents, {
            pickedEic: entsoeState?.pickedEic ?? null,
            matches: entsoeState?.matches ?? [],
            plantLabel,
          }),
        )
      : [];

  const newest = filtered[0];
  const now = Date.now();
  /* eslint-disable-next-line react-hooks/purity -- Aktivitäts-Anzeige bezieht sich auf „jetzt“. */
  const anyActiveNow = filtered.some((ev) => isOutageActiveAt(ev, now));

  const tableHref = outageGenUnitsTableHref({
    plantLabel,
    pickedEic: entsoeState?.pickedEic ?? null,
    productionResourceIds: filtered.map((e) => e.production_resource_id),
  });

  if (outageErr) {
    return (
      <div className="mt-2 border-t border-neutral-200/80 pt-2 pgm-dark:border-[var(--border-default)]">
        <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
          {t("map.outagesGenUnitsTitle")}
        </p>
        <p className="text-[11px] text-red-600 pgm-dark:text-red-400 mt-1">{outageErr}</p>
      </div>
    );
  }

  if (outageLoading && outageEvents.length === 0) {
    return (
      <div className="mt-2 border-t border-neutral-200/80 pt-2 pgm-dark:border-[var(--border-default)]">
        <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
          {t("map.outagesGenUnitsTitle")}
        </p>
        <p className="text-[11px] text-neutral-600 pgm-dark:text-[var(--fg-subtle)] mt-1 animate-pulse">{t("map.outagesLoadingA80")}</p>
      </div>
    );
  }

  return (
    <div className="mt-2 border-t border-neutral-200/80 pt-2 pgm-dark:border-[var(--border-default)]">
      <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
        {t("map.outagesGenUnitsTitle")}
      </p>
      <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5">
        {t("map.outagesEntsoeHint")}
      </p>
      {!newest && !outageLoading ? (
        <p className="text-[11px] text-neutral-600 pgm-dark:text-[var(--fg-muted)] mt-1">{t("map.outagesNoMatches")}</p>
      ) : null}
      {newest ? (
        <div className="mt-1.5 rounded-md bg-neutral-50/90 px-2 py-1.5 pgm-dark:bg-[var(--bg-surface-muted)]">
          <p className="text-[11px] text-neutral-700 pgm-dark:text-[var(--fg-muted)]">
            <strong className="font-medium text-neutral-900 pgm-dark:text-[var(--fg-strong)]">{t("map.outagesLastInterval")}</strong>
            {": "}
            <span>{fmtOutageRangeBrief(newest)}</span>
          </p>
          {anyActiveNow ? (
            <p className="mt-1 text-[10px] font-medium text-rose-700 pgm-dark:text-rose-300">{t("map.outagesActiveNow")}</p>
          ) : null}
          <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-1">
            {filtered.length === 1
              ? t("map.outagesOneReport")
              : filtered.length <= 999
                ? t("map.outagesReportsNewest", { count: filtered.length })
                : t("map.outagesReportsCount", { count: filtered.length })}
          </p>
        </div>
      ) : null}
      {newest ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {filtered.length > 1 ? (
            moreOpen ? (
              <button
                type="button"
                className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
                onClick={() => setMoreOpen(false)}
              >
                {t("map.showLess")}
              </button>
            ) : (
              <button
                type="button"
                className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]"
                onClick={() => setMoreOpen(true)}
              >
                {t("map.showMoreReports", { count: filtered.length })}
              </button>
            )
          ) : null}
          <Link href={tableHref} className="text-[11px] font-medium text-neutral-800 hover:text-neutral-900 hover:underline dark:text-neutral-300 dark:hover:text-neutral-100 pgm-dark:text-[var(--fg-default)]">
            {t("map.outagesAllInStatistics")}
          </Link>
        </div>
      ) : outageLoading ? (
        <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-1 animate-pulse">{t("map.outagesUpdating")}</p>
      ) : null}

      {moreOpen && filtered.length > 1 ? (
        <ul className="mt-2 max-h-40 overflow-y-auto space-y-1 pr-1 text-[10px] text-neutral-700 pgm-dark:text-[var(--fg-muted)]">
          {filtered.map((ev) => (
            <li key={ev.mrid} className="rounded border border-neutral-200/80 px-2 py-1 pgm-dark:border-[var(--border-default)]">
              <span className="block font-medium text-neutral-900 pgm-dark:text-[var(--fg-strong)]">
                {ev.production_resource_name || t("map.unitWithoutName")}
              </span>
              <span className="font-mono text-[9px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] break-all">
                {ev.production_resource_id || "–"}
              </span>
              <span className="block text-neutral-600 pgm-dark:text-[var(--fg-subtle)] mt-0.5">{fmtOutageRangeBrief(ev)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function UnitEntsoeBlock({
  unitKey,
  state,
  indexLoading,
  indexErr,
  onPickEic,
  t,
}: {
  unitKey: string;
  state: EntsoeUnitState | undefined;
  indexLoading: boolean;
  indexErr: string | null;
  onPickEic: (key: string, eic: string) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  if (indexErr) return null;
  /* Globales „Lade Index…“ oben im Panel; hier nicht pro Einheit wiederholen. */
  if (indexLoading && !state) return null;
  if (!state) return null;

  const perPlantHref =
    state.pickedEic && !state.seriesLoading
      ? `/statistics/generation/per-plant?${new URLSearchParams({
          eic: state.pickedEic,
          preset: "30d",
        }).toString()}`
      : null;

  return (
    <div className="mt-2 border-t border-neutral-200/80 pt-2 pgm-dark:border-[var(--border-default)]">
      <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
        {t("map.entsoeGenerationTitle")}
      </p>
      <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5">
        {t("map.entsoeGenerationHint")}
      </p>

      {state.matches.length > 1 ? (
        <div className="mt-1 space-y-1">
          <p className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] text-[11px]">{t("map.entsoeMultipleUnits")}</p>
          <ul className="max-h-24 overflow-y-auto space-y-0.5 pr-1">
            {state.matches.map((m) => (
              <li key={m.eic}>
                <button
                  type="button"
                  className={[
                    "w-full text-left rounded px-1.5 py-0.5 text-[11px] font-mono",
                    state.pickedEic === m.eic
                      ? "bg-neutral-100 pgm-dark:bg-[var(--bg-active)] text-neutral-900 pgm-dark:text-[var(--fg-strong)]"
                      : "hover:bg-neutral-100 pgm-dark:hover:bg-[var(--bg-hover)] text-neutral-700 pgm-dark:text-[var(--fg-muted)]",
                  ].join(" ")}
                  onClick={() => onPickEic(unitKey, m.eic)}
                >
                  <span className="text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mr-1">{m.eic}</span>
                  {m.plant_name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {state.matches.length === 1 ? (
        <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-1 font-mono break-all">
          EIC {state.matches[0].eic} — {state.matches[0].plant_name}
        </p>
      ) : null}

      {state.matches.length > 1 && state.pickedEic ? (
        <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-1 font-mono break-all">
          {t("map.entsoeSelection", { eic: state.pickedEic })}
        </p>
      ) : null}

      {state.seriesLoading ? (
        <p className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] mt-1 animate-pulse text-[11px]">{t("map.entsoeLoadingSeries")}</p>
      ) : null}
      {state.seriesErr && state.pickedEic && !state.seriesLoading ? (
        <p className="text-red-600 pgm-dark:text-red-400 mt-1 text-[11px]">
          {dataLoadFailedMessage(state.seriesErr)}
        </p>
      ) : null}
      {state.pickedEic && !state.seriesLoading && !state.seriesErr ? (
        <EntsoePlantMwChart points={state.hourly} emptyMode="message" t={t} />
      ) : null}
      {perPlantHref ? (
        <Link
          href={perPlantHref}
          className="mt-2 flex min-h-9 items-center justify-between rounded-lg bg-neutral-900 px-3 text-[13px] font-semibold text-white hover:bg-neutral-800 pgm-dark:bg-[#f0efec] pgm-dark:text-[#171717] pgm-dark:hover:bg-white"
        >
          <span>{t("map.plantProfile")}</span>
          <span aria-hidden>›</span>
        </Link>
      ) : null}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export type PowerGridMapPreview = {
  mapStyleId: PgmWebMapStyleId;
  basemapPresentation: PgmBasemapPresentation;
  visualStyles: ResolvedVisualStyles;
  layerVisibility?: Record<string, boolean>;
  energyTypeKeys?: Set<EnergyTypeFilterKey>;
  genRadiusScale?: GenRadiusScaleMode;
  tyndpOn?: boolean;
  netzausbauOn?: boolean;
};

export function PowerGridMap({
  className,
  variant = "embedded",
  preview,
  onOpenSettings,
}: {
  className?: string;
  variant?: "embedded" | "fullscreen" | "preview";
  preview?: PowerGridMapPreview;
  onOpenSettings?: () => void;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const searchParams = useSearchParams();
  const isPreview = variant === "preview";
  const flyToFromUrl = useMemo(
    () => parseMapFlyToFromSearchParams(searchParams),
    [searchParams],
  );
  const flyToFromUrlRef = useRef(flyToFromUrl);
  flyToFromUrlRef.current = flyToFromUrl;
  const suppressViewPersistRef = useRef(false);
  const container = useRef<HTMLDivElement>(null);

  // Map instance refs
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapInitializedRef = useRef(false);
  const appliedMapStyleRef = useRef<MapStyleId | null>(null);
  const geolocateControlRef = useRef<maplibregl.GeolocateControl | null>(null);
  const addPowerRef = useRef<(() => void) | null>(null);
  const geocodeSearchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const plantSearchMarkerRef = useRef<maplibregl.Marker | null>(null);
  /** Pin/Marker für die aktuelle Kartenauswahl (wird nach Basiskarten-Wechsel neu gesetzt). */
  const plantSelectionMarkerRef = useRef<maplibregl.Marker | null>(null);
  const flyToParamKeyRef = useRef<string | null>(null);
  const pickParamKeyRef = useRef<string | null>(null);

  // Search
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Core state
  const [err, setErr] = useState<string | null>(null);
  const [mapFatal, setMapFatal] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadLabel, setLoadLabel] = useState("");
  const [mapLoadIssue, setMapLoadIssue] = useState(false);
  const [mapLoadSlow, setMapLoadSlow] = useState(false);
  const [geolocateTracking, setGeolocateTracking] = useState(false);
  const [selectionDetails, setSelectionDetails] = useState(initialSelectionDetails<PowerGridMapSelection>);
  const [selectionGeneration, setSelectionGeneration] = useState(0);
  const selectionStack = selectionDetails.selections;
  const visibleSelectionCount = Math.min(selectionDetails.visibleCount, selectionStack.length);
  const visibleSelectionStack = useMemo(() => selectionStack.slice(0, visibleSelectionCount),
    [selectionStack, visibleSelectionCount]);
  const setSelectionStack = useCallback((next: PowerGridMapSelection[]) => {
    setSelectionGeneration((current) => current + 1);
    const selections = next.map((selection, index) => ({ ...selection,
      locationConfirmed: index === 0 || Boolean(selection.coordinateExact && next[0]?.coordinateExact) }));
    setSelectionDetails((current) => replaceSelectionDetails(current, selections,
      (selection) => gridCanonicalId(selection.properties)));
  }, []);
  const selected = selectionStack[0] ?? null;
  const [hoveredPlant, setHoveredPlant] = useState<PowerGridMapSelection | null>(null);
  // Keep the picked object on screen and out from under the detail panel
  // (right column on desktop, top sheet below the search on phones).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected || isPreview) return;
    const [lng, lat] = selected.lngLat;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
    let cancelled = false;
    let frame = 0;
    const ensureVisible = () => {
      if (cancelled) return;
      const container = map.getContainer();
      const width = container.clientWidth, height = container.clientHeight;
      if (!width || !height) return;
      const box = container.getBoundingClientRect();
      // The panel is a sibling overlay of the MapLibre container, not a child.
      const rect = document.querySelector<HTMLElement>("[data-pgm-detail-panel], .map-popup-mount .pop")?.getBoundingClientRect();
      const panel = rect && rect.width > 0 && rect.height > 0
        ? { left: rect.left - box.left, top: rect.top - box.top, right: rect.right - box.left, bottom: rect.bottom - box.top } : null;
      const margin = 36;
      const point = map.project([lng, lat]);
      const inView = point.x >= margin && point.x <= width - margin && point.y >= margin && point.y <= height - margin;
      const underPanel = !!panel && point.x >= panel.left - margin && point.x <= panel.right + margin
        && point.y >= panel.top - margin && point.y <= panel.bottom + margin;
      if (inView && !underPanel) return;
      // Free area: left of the panel on desktop, below the top sheet on phones.
      const free = { left: 0, top: 0, right: width, bottom: height };
      if (panel) {
        if (width < 640) free.top = Math.min(height - 96, panel.bottom + 8);
        else free.right = Math.max(160, panel.left - 8);
      }
      const center = map.project(map.getCenter());
      const target = { x: (free.left + free.right) / 2, y: (free.top + free.bottom) / 2 };
      map.easeTo({ center: map.unproject([center.x + point.x - target.x, center.y + point.y - target.y]), duration: 450 });
    };
    const schedule = () => { frame = requestAnimationFrame(() => { frame = requestAnimationFrame(ensureVisible); }); };
    if (map.isMoving()) map.once("moveend", schedule); else schedule();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      map.off("moveend", schedule);
    };
  }, [selected, isPreview]);
  // Search, deep links, blank clicks and the legacy popup all replace the whole
  // stack, so objects from an earlier map click cannot linger underneath them.
  const setSelected = useCallback((next: PowerGridMapSelection | null) => {
    setSelectionStack(next ? [next] : []);
  }, [setSelectionStack]);
  const closeGridSelection = useCallback((canonicalId: string) => {
    setSelectionGeneration((current) => current + 1);
    setSelectionDetails((current) => {
      const selections = current.selections.filter((selection, index) => index === 0 || selection.locationConfirmed);
      return closeSelectionDetails({ ...current, selections }, canonicalId,
        (selection) => gridCanonicalId(selection.properties));
    });
  }, []);
  const showMoreGridSelections = useCallback(() => {
    setSelectionDetails(revealSelectionDetails);
  }, []);
  // Reuse the detail/highlight lookup; never fetch another catalog just for a pin.
  const refineGridSelectionPosition = useCallback((canonicalId: string, geometry: GeoJSON.Geometry) => {
    const map = mapRef.current;
    if (!map) return;
    setSelectionDetails((current) => {
      let changed = false;
      let selections = current.selections.map((selection) => {
        if (gridCanonicalId(selection.properties) !== canonicalId) return selection;
        // A polygon rendered as a point keeps that symbol's representative anchor.
        const coordinate = selection.geometry?.type === "Point" && geometry.type !== "Point"
          ? selection.lngLat : nearestMapGeometryCoordinate(geometry, map.project(selection.lngLat), {
            project: (position) => map.project(position),
            unproject: (point) => map.unproject([point.x, point.y]).toArray(),
            referenceLongitude: selection.lngLat[0],
          });
        if (!coordinate || (selection.resolvedGeometry && Math.abs(coordinate[0] - selection.lngLat[0]) < 1e-10
          && Math.abs(coordinate[1] - selection.lngLat[1]) < 1e-10)) return selection;
        changed = true;
        return { ...selection, lngLat: coordinate, resolvedGeometry: geometry };
      });
      if (!changed) return current;
      const anchor = selections[0];
      let removedVisible = 0;
      selections = selections.flatMap((selection, index) => {
        const match = index === 0 ? true : mapSelectionLocationMatch(selection, anchor, {
          project: (position) => map.project(position),
          unproject: (point) => map.unproject([point.x, point.y]).toArray(),
        });
        if (match === false && index < current.visibleCount) removedVisible++;
        return match === false ? [] : [{ ...selection, locationConfirmed: match === true }];
      });
      // Rejecting a rounded tile tie must not automatically fetch the next page.
      return { ...current, selections, visibleCount: Math.max(1, current.visibleCount - removedVisible) };
    });
  }, []);
  // Tile rounding alone cannot confirm another asset at the same real location.
  // Pending extras use only the already bounded detail page to resolve their location.
  const highlightedIds = visibleSelectionStack.filter((selection) => selection === selected || selection.locationConfirmed)
    .map((selection) => gridCanonicalId(selection.properties) ?? selection.layerId).join("\0");
  // Refining coordinates reads the latest selection without restarting unchanged route lookups.
  const readHighlightSelections = useEffectEvent(() => visibleSelectionStack
    .filter((selection) => selection === selected || selection.locationConfirmed));
  const [gridRelease, setGridRelease] = useState<GridRelease | null>(null);
  const [gridReleaseError, setGridReleaseError] = useState(false);
  const onlyGridSupplements = false;
  const gridSourcesQuery = searchParams.get("sources");
  const selectedGridSources = useMemo(() => UNIFIED_GRID ? parseGridSourceSelection(gridSourcesQuery) : [], [gridSourcesQuery]);
  const gridReleasePending = UNIFIED_GRID && !gridRelease;
  useEffect(() => {
    if (!UNIFIED_GRID) return;
    const controller = new AbortController();
    void fetchGridRelease(AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])).then(
      (release) => {
        if (!controller.signal.aborted) {
          ensurePmtilesProtocol(release);
          setGridRelease(release);
        }
      },
      () => { if (!controller.signal.aborted) setGridReleaseError(true); },
    );
    return () => controller.abort();
  }, []);
  const selectedGridId = selected ? gridCanonicalId(selected.properties) : null;
  const selectedRef = useRef<PowerGridMapSelection | null>(null);
  selectedRef.current = selected;

  // Firestore state
  const [firestoreDetail, setFirestoreDetail] = useState<Record<string, unknown> | null>(null);
  const [linkedPypsaDetail, setLinkedPypsaDetail] = useState<Record<string, unknown> | null>(null);
  const [linkedPypsaLoading, setLinkedPypsaLoading] = useState(false);
  const [firestoreClusterRows, setFirestoreClusterRows] = useState<FirestoreClusterRow[] | null>(null);
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [firestoreErr, setFirestoreErr] = useState<string | null>(null);
  const [firestoreClusterTruncated, setFirestoreClusterTruncated] = useState(false);
  const firestoreRequestSeqRef = useRef(0);

  // ENTSO-E: gemeinsamer Index + Zustand je Einheit (Cluster-Zeile bzw. __single__)
  const [entsoeIndexLoading, setEntsoeIndexLoading] = useState(false);
  const [entsoeIndexErr, setEntsoeIndexErr] = useState<string | null>(null);
  const [entsoeUnits, setEntsoeUnits] = useState<Record<string, EntsoeUnitState>>({});

  const [generationOutageEvents, setGenerationOutageEvents] = useState<ParsedOutageEvent[]>([]);
  const [generationOutagesLoading, setGenerationOutagesLoading] = useState(false);
  const [generationOutagesErr, setGenerationOutagesErr] = useState<string | null>(null);
  const [osmWikidataCache, setOsmWikidataCache] = useState<LoadedPlantPhotoCache | null>(null);
  const [livePhotoPatch, setLivePhotoPatch] = useState<OsmPlantWikidataEntry | null>(null);

  const entsoeOutageTargets = useMemo(() => {
    if (!selected || gridCanonicalId(selected.properties) || !ENTSOE_PLANT_LAYERS.has(selected.layerId)) return [];
    const rawId = String(selected.properties.id ?? "");
    if (isClusterId(rawId) && firestoreLoading) return [];
    if (isClusterId(rawId) && firestoreClusterRows === null) return [];
    return buildEntsoeTargets(selected, firestoreDetail, firestoreClusterRows);
  }, [selected, firestoreDetail, firestoreClusterRows, firestoreLoading]);
  const pickEntsoeEic = useCallback((unitKey: string, eic: string) => {
    const end = new Date();
    const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
    setEntsoeUnits((prev) => {
      const cur = prev[unitKey];
      if (!cur) return prev;
      return {
        ...prev,
        [unitKey]: { ...cur, pickedEic: eic, seriesLoading: true, seriesErr: null, hourly: [] },
      };
    });
    fetchPlantTimeSeries(eic, start.toISOString(), end.toISOString()).then((res) => {
      setEntsoeUnits((prev) => {
        const cur = prev[unitKey];
        if (!cur || cur.pickedEic !== eic) return prev;
        if (res.ok) {
          return {
            ...prev,
            [unitKey]: { ...cur, hourly: res.hourly, seriesLoading: false, seriesErr: null },
          };
        }
        return {
          ...prev,
          [unitKey]: { ...cur, hourly: [], seriesLoading: false, seriesErr: res.error },
        };
      });
    });
  }, []);

  // Map style (Standard: Dunkel bei `prefers-color-scheme: dark`, sonst Normal/Voyager; Auswahl in localStorage)
  const [mapStyleId, setMapStyleId] = useState<MapStyleId>(
    () => preview?.mapStyleId ?? initialPgmWebMapStyleId(),
  );
  const mapStyleIdRef = useRef(mapStyleId);
  mapStyleIdRef.current = mapStyleId;
  const previewRef = useRef(preview);
  previewRef.current = preview;

  useEffect(() => {
    if (preview) setMapStyleId(preview.mapStyleId);
  }, [preview?.mapStyleId]);

  useEffect(() => {
    // The photo index is only used in legacy generator details, not the map itself.
    if (isPreview || osmWikidataCache || !selected || gridCanonicalId(selected.properties) || !isGeneratorLayerId(selected.layerId)) return;
    let cancelled = false;
    void loadOsmPlantWikidataCache().then((entries) => {
      if (!cancelled) setOsmWikidataCache(entries);
    });
    return () => {
      cancelled = true;
    };
  }, [isPreview, selected, osmWikidataCache]);

  useEffect(() => {
    setLivePhotoPatch(null);
    if (!selected || gridCanonicalId(selected.properties) || !isGeneratorLayerId(selected.layerId)) return;
    const merged = mergeOsmPlantWikidataCache(selected.properties, osmWikidataCache);
    const qid = wikidataQidFromProperties(merged);
    if (typeof merged.image_url === "string" && merged.image_url.trim()) return;
    if (!qid) return;
    let cancelled = false;
    void fetchWikidataPhotoLive(qid).then((entry) => {
      if (!cancelled && entry?.image_url) setLivePhotoPatch(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [selected, osmWikidataCache]);

  const [activeEnergyTypes, setActiveEnergyTypes] = useState(() => readEnergyTypeActiveKeys());
  const activeEnergyTypesRef = useRef(activeEnergyTypes);
  activeEnergyTypesRef.current = activeEnergyTypes;

  const resolveEnergyTypeFilterKeys = useCallback((): Set<string> => {
    return previewRef.current?.energyTypeKeys ?? activeEnergyTypesRef.current;
  }, []);

  const resolveLayerVisibility = useCallback((): Record<string, boolean> => {
    return previewRef.current?.layerVisibility ?? readLayerVis();
  }, []);

  const applyEffectiveEnergyTypeFilters = useCallback(
    (map: maplibregl.Map) => {
      applyEnergyTypeFilters(map, resolveEnergyTypeFilterKeys(), resolveLayerVisibility());
    },
    [resolveEnergyTypeFilterKeys, resolveLayerVisibility],
  );

  const [genRadiusScaleMode, setGenRadiusScaleMode] = useState<GenRadiusScaleMode>(() =>
    readGenRadiusScaleMode(),
  );
  const genRadiusScaleModeRef = useRef(genRadiusScaleMode);
  genRadiusScaleModeRef.current = genRadiusScaleMode;

  const tyndpGeojsonRef = useRef<FeatureCollection | null>(null);
  const tyndpHoverCleanupRef = useRef<(() => void) | null>(null);
  const tyndpOverlayDesiredRef = useRef(false);

  const netzausbauGeojsonRef = useRef<FeatureCollection | null>(null);
  const netzausbauHoverCleanupRef = useRef<(() => void) | null>(null);
  const netzausbauOverlayDesiredRef = useRef(false);

  const [tyndpOverlayOn, setTyndpOverlayOn] = useState(() => preview?.tyndpOn ?? readTyndpOverlayPref());
  const [tyndpLoading, setTyndpLoading] = useState(false);
  const [tyndpErr, setTyndpErr] = useState<string | null>(null);

  const [netzausbauOverlayOn, setNetzausbauOverlayOn] = useState(() => preview?.netzausbauOn ?? readNetzausbauOverlayPref());
  const [netzausbauLoading, setNetzausbauLoading] = useState(false);
  const [netzausbauErr, setNetzausbauErr] = useState<string | null>(null);

  useEffect(() => {
    tyndpOverlayDesiredRef.current = tyndpOverlayOn;
  }, [tyndpOverlayOn]);

  useEffect(() => {
    netzausbauOverlayDesiredRef.current = netzausbauOverlayOn;
  }, [netzausbauOverlayOn]);

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [plantSearchResults, setPlantSearchResults] = useState<MastrPlantSearchHit[]>([]);
  const [gridSearchResults, setGridSearchResults] = useState<GridSearchHit[]>([]);
  const visibleGridSearchResults = useMemo(() => gridSearchResults.filter((hit) =>
    gridSourceMatches(hit.source_ids, selectedGridSources) && (!onlyGridSupplements || isGridSupplement(hit.properties.admission_status))),
  [gridSearchResults, selectedGridSources, onlyGridSupplements]);
  const [operatorSearchResults, setOperatorSearchResults] = useState<OperatorGroup[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [plantSearchLoading, setPlantSearchLoading] = useState(false);
  const [operatorSearchLoading, setOperatorSearchLoading] = useState(false);

  // Betreiber-Overlay
  const [activeOperator, setActiveOperator] = useState<OperatorSearchHit | null>(null);
  const [operatorPlantsLoading, setOperatorPlantsLoading] = useState(false);
  const [operatorPlantsCapped, setOperatorPlantsCapped] = useState(false);
  const operatorDeepLinkHandledRef = useRef<string | null>(null);

  const [legendVisualStyles, setLegendVisualStyles] = useState<ResolvedVisualStyles>(() =>
    preview?.visualStyles ?? readResolvedVisualStyles(),
  );

  const legendId = useId();
  const pmtilesUrl = gridRelease?.tile_url ?? getPowerPmtilesUrl();
  const urlMissing = !pmtilesUrl;

  const hasFirebaseConfig = useMemo(
    () =>
      Boolean(
        typeof process !== "undefined" &&
          process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      ),
    [],
  );

  useEffect(() => {
    const syncFromStorage = () => {
      if (previewRef.current) return;
      setGenRadiusScaleMode(readGenRadiusScaleMode());
      setActiveEnergyTypes(readEnergyTypeActiveKeys());
      setTyndpOverlayOn(readTyndpOverlayPref());
      setNetzausbauOverlayOn(readNetzausbauOverlayPref());
      setLegendVisualStyles(readResolvedVisualStyles());
      const fromStorage = readPgmWebMapStyleFromStorage();
      if (fromStorage !== null) setMapStyleId(fromStorage);
      const map = mapRef.current;
      if (map) {
        const styleId = readPgmWebMapStyleFromStorage() ?? initialPgmWebMapStyleId();
        applyBasemapLocale(map, styleId);
        if (map.getSource("power")) {
          applyLayerVis(map, readLayerVis());
          applyVisualCustomization(map);
          applyEnergyTypeFilters(map, readEnergyTypeActiveKeys(), readLayerVis());
        }
      }
    };
    window.addEventListener(PGM_SETTINGS_CHANGED_EVENT, syncFromStorage);
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || (e.key !== "" && PGM_SYNC_STORAGE_KEYS.includes(e.key))) syncFromStorage();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PGM_SETTINGS_CHANGED_EVENT, syncFromStorage);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // ── Erzeugertyp-Filter (MapLibre setFilter auf alle gen_*-Layer) ───────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!map.getSource("power")) return;
    applyEffectiveEnergyTypeFilters(map);
  }, [ready, activeEnergyTypes, preview, applyEffectiveEnergyTypeFilters]);

  useEffect(() => {
    const map = mapRef.current;
    if (UNIFIED_GRID && map && ready && map.getSource("power")) {
      GRID_SOURCE_SELECTION.set(map, selectedGridSources);
      applyGridSupplementFilters(map, onlyGridSupplements);
    }
  }, [ready, onlyGridSupplements, selectedGridSources]);

  useEffect(() => {
    setSelected(null);
    setSearchOpen(false);
    plantSearchMarkerRef.current?.remove();
    plantSearchMarkerRef.current = null;
  }, [selectedGridSources, setSelected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!map.getSource("power")) return;
    const visual = previewRef.current?.visualStyles ?? readResolvedVisualStyles();
    applyGenRadiusPaint(map, genRadiusScaleMode);
    applyGeoJsonGenLayerPaint(map, OPERATOR_LAYER_POINT_ID, genRadiusScaleMode, visual);
  }, [ready, genRadiusScaleMode, preview?.visualStyles]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applyBasemapLocale(map, mapStyleId, previewRef.current?.basemapPresentation, locale);
  }, [locale, ready, mapStyleId]);

  const prevLivePreviewRef = useRef(preview);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const hadLivePreview = prevLivePreviewRef.current != null;
    prevLivePreviewRef.current = preview;

    if (preview) {
      setTyndpOverlayOn(preview.tyndpOn ?? readTyndpOverlayPref());
      setNetzausbauOverlayOn(preview.netzausbauOn ?? readNetzausbauOverlayPref());
      applyBasemapLocale(map, preview.mapStyleId, preview.basemapPresentation);
      if (map.getSource("power")) {
        applyVisualCustomization(map, preview.visualStyles);
        if (preview.layerVisibility) applyLayerVis(map, preview.layerVisibility);
        applyEnergyTypeFilters(
          map,
          preview.energyTypeKeys ?? activeEnergyTypesRef.current,
          preview.layerVisibility ?? readLayerVis(),
        );
        if (preview.genRadiusScale) {
          applyGenRadiusPaint(map, preview.genRadiusScale);
          applyGeoJsonGenLayerPaint(
            map,
            OPERATOR_LAYER_POINT_ID,
            preview.genRadiusScale,
            preview.visualStyles,
          );
          setGenRadiusScaleMode(preview.genRadiusScale);
        }
      }
      setLegendVisualStyles(preview.visualStyles);
      setMapStyleId(preview.mapStyleId);
      return;
    }

    if (isPreview || !hadLivePreview) return;

    const fromStorage = readPgmWebMapStyleFromStorage() ?? initialPgmWebMapStyleId();
    const basemap = readResolvedBasemapPresentation();
    const visual = readResolvedVisualStyles();
    const storedEnergy = readEnergyTypeActiveKeys();
    const storedRadius = readGenRadiusScaleMode();
    setMapStyleId(fromStorage);
    setActiveEnergyTypes(storedEnergy);
    setGenRadiusScaleMode(storedRadius);
    setTyndpOverlayOn(readTyndpOverlayPref());
    setNetzausbauOverlayOn(readNetzausbauOverlayPref());
    applyBasemapLocale(map, fromStorage, basemap);
    if (map.getSource("power")) {
      applyVisualCustomization(map, visual);
      applyLayerVis(map, readLayerVis());
      applyEnergyTypeFilters(map, storedEnergy, readLayerVis());
      applyGenRadiusPaint(map, storedRadius);
      applyGeoJsonGenLayerPaint(map, OPERATOR_LAYER_POINT_ID, storedRadius, visual);
    }
    setLegendVisualStyles(visual);
  }, [ready, preview, isPreview]);

  // TYNDP 2024: lazy GeoJSON erst bei aktivierter Ebene (opt-in); Daten bleiben im Ref für Stilwechsel.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    if (!tyndpOverlayOn) {
      setTyndpLoading(false);
      setTyndpErr(null);
      setTyndpLayersVisibility(map, false);
      return;
    }

    const cached = tyndpGeojsonRef.current;
    if (cached) {
      setTyndpLoading(false);
      if (map.getStyle()) installTyndpOverlay(map, cached, true, tyndpHoverCleanupRef);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    setTyndpLoading(true);
    setTyndpErr(null);

    void fetch("/api/tyndp/maps-all", { signal: controller.signal })
      .then(async (res) => {
        const text = await res.text();
        if (!res.ok) {
          throw new Error(text.slice(0, 260) || `HTTP ${res.status}`);
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(text) as unknown;
        } catch {
          throw new Error(translate("map.invalidJsonResponse", localeRef.current));
        }
        if (!isFeatureCollectionJSON(parsed)) {
          throw new Error(translate("map.invalidGeoJsonResponse", localeRef.current));
        }
        return parsed;
      })
      .then((fc) => {
        if (cancelled || !mapRef.current) return;
        tyndpGeojsonRef.current = fc;
        const currentMap = mapRef.current;
        if (currentMap.getStyle()) installTyndpOverlay(currentMap, fc, true, tyndpHoverCleanupRef);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : String(e);
          setTyndpErr(dataLoadFailedMessage(msg));
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelled) setTyndpLoading(false);
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [ready, tyndpOverlayOn]);

  // Netzausbau.de (BBPlG / EnLAG / Offshore / NVP): GeoJSON aus ArcGIS FeatureServer (opt-in).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    if (!netzausbauOverlayOn) {
      setNetzausbauLoading(false);
      setNetzausbauErr(null);
      setNetzausbauLayersVisibility(map, false);
      return;
    }

    const cached = netzausbauGeojsonRef.current;
    if (cached) {
      setNetzausbauLoading(false);
      if (map.getStyle()) installNetzausbauOverlay(map, cached, true, netzausbauHoverCleanupRef);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    setNetzausbauLoading(true);
    setNetzausbauErr(null);

    void fetch("/api/netzausbau/geojson", { signal: controller.signal })
      .then(async (res) => {
        const text = await res.text();
        if (!res.ok) {
          throw new Error(text.slice(0, 260) || `HTTP ${res.status}`);
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(text) as unknown;
        } catch {
          throw new Error(translate("map.invalidJsonResponse", localeRef.current));
        }
        if (!isFeatureCollectionJSON(parsed)) {
          throw new Error(translate("map.invalidGeoJsonResponse", localeRef.current));
        }
        return parsed;
      })
      .then((fc) => {
        if (cancelled || !mapRef.current) return;
        netzausbauGeojsonRef.current = fc;
        const currentMap = mapRef.current;
        if (currentMap.getStyle()) installNetzausbauOverlay(currentMap, fc, true, netzausbauHoverCleanupRef);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : String(e);
          setNetzausbauErr(dataLoadFailedMessage(msg));
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelled) setNetzausbauLoading(false);
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [ready, netzausbauOverlayOn]);

  // ── Search debounce: MaStR-Anlagen (Firestore) + Nominatim (Orte) + Betreiber ───────────
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const controller = new AbortController();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchLoading(false);
      setPlantSearchLoading(false);
      setOperatorSearchLoading(false);
      setSearchResults([]);
      setPlantSearchResults([]);
      setGridSearchResults([]);
      setOperatorSearchResults([]);
      setSearchOpen(false);
      geocodeSearchMarkerRef.current?.remove();
      geocodeSearchMarkerRef.current = null;
      plantSearchMarkerRef.current?.remove();
      plantSearchMarkerRef.current = null;
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      setSearchLoading(true);
      setPlantSearchLoading(true);
      setOperatorSearchLoading(true);
      try {
        const lang = toBcp47(getClientLocale()).split("-")[0];
        const geoPromise = fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=0&accept-language=${lang}`,
          { headers: { "Accept-Language": lang }, signal: controller.signal },
        ).then(async (res) => ((await res.json()) as NominatimResult[]) ?? []).catch(() => [] as NominatimResult[]);

        const firebaseReady = !UNIFIED_GRID && hasFirebaseConfig && getFirebaseApp();
        const plantsPromise = firebaseReady
          ? searchMastrPlants(q).catch(() => [] as MastrPlantSearchHit[])
          : Promise.resolve([] as MastrPlantSearchHit[]);

        const operatorsPromise = firebaseReady
          ? searchOperatorGroups(q).catch(() => [] as OperatorGroup[])
          : Promise.resolve([] as OperatorGroup[]);

        const gridPromise = UNIFIED_GRID && gridRelease ? searchGridEntities(q, controller.signal, gridRelease.release_id, selectedGridSources).catch(() => [] as GridSearchHit[]) : Promise.resolve([] as GridSearchHit[]);
        const [data, plants, operators, grid] = await Promise.all([geoPromise, plantsPromise, operatorsPromise, gridPromise]);
        if (controller.signal.aborted) return;
        setSearchResults(data);
        setPlantSearchResults(plants);
        const shownGrid = onlyGridSupplements ? grid.filter((hit) => isGridSupplement(hit.properties.admission_status)) : grid;
        setGridSearchResults(shownGrid);
        setOperatorSearchResults(operators);
        setSearchOpen(data.length > 0 || plants.length > 0 || operators.length > 0 || shownGrid.length > 0);
      } catch {
        if (controller.signal.aborted) return;
        setSearchResults([]);
        setPlantSearchResults([]);
        setGridSearchResults([]);
        setOperatorSearchResults([]);
        setSearchOpen(false);
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
          setPlantSearchLoading(false);
          setOperatorSearchLoading(false);
        }
      }
    }, 400);
    return () => {
      controller.abort();
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [searchQuery, hasFirebaseConfig, gridRelease, onlyGridSupplements, selectedGridSources]);

  // Deep link: /map?lat=&lon=&zoom=&q= (z. B. aus ⌘K-Anlagensuche)
  useEffect(() => {
    const fly = parseMapFlyToFromSearchParams(searchParams);
    if (!fly || !ready || isPreview) return;

    const key = `${fly.lat},${fly.lon},${fly.zoom},${fly.q ?? ""}`;
    if (flyToParamKeyRef.current === key) return;
    flyToParamKeyRef.current = key;

    const map = mapRef.current;
    if (!map) return;

    suppressViewPersistRef.current = true;
    jumpMapToFlyTarget(map, fly);
    writeMapViewToStorage(flyTargetToPersistedView(fly));

    plantSearchMarkerRef.current?.remove();
    plantSearchMarkerRef.current = new maplibregl.Marker({ color: "#059669" })
      .setLngLat([fly.lon, fly.lat])
      .addTo(map);
    geocodeSearchMarkerRef.current?.remove();
    geocodeSearchMarkerRef.current = null;
    if (fly.q) setSearchQuery(fly.q);

    window.setTimeout(() => {
      suppressViewPersistRef.current = false;
    }, 400);
  }, [searchParams, ready, isPreview, setSelected]);

  // Deep link: ?pick=1 zusammen mit lat/lon — Kraftwerk an Position automatisch auswählen
  useEffect(() => {
    const pick = searchParams.get("pick");
    const fly = parseMapFlyToFromSearchParams(searchParams);
    if (pick !== "1" || !fly || !ready || isPreview) return;
    const key = `${fly.lat},${fly.lon},${fly.zoom}`;
    if (pickParamKeyRef.current === key) return;
    pickParamKeyRef.current = key;

    const map = mapRef.current;
    if (!map) return;

    const tryPick = () => {
      const center = map.project([fly.lon, fly.lat]);
      let genFeat: maplibregl.MapGeoJSONFeature | undefined;
      for (const dx of [-30, -15, 0, 15, 30]) {
        for (const dy of [-30, -15, 0, 15, 30]) {
          const feats = queryInteractiveFeaturesAt(
            map,
            [center.x + dx, center.y + dy],
            18,
          );
          genFeat = feats.find((candidate) => {
            const rawLid = typeof candidate.layer?.id === "string" ? candidate.layer.id : "";
            return isGeneratorLayerId(normalizeMapLayerId(rawLid));
          });
          if (genFeat) break;
        }
        if (genFeat) break;
      }
      if (!genFeat) return;
      const rawLid = typeof genFeat.layer?.id === "string" ? genFeat.layer.id : "";
      const lid = normalizeMapLayerId(rawLid);
      const props = { ...(genFeat.properties as Record<string, unknown>) };
      setSelected({
        layerId: lid,
        properties: props,
        lngLat: selectionLngLatForFeature(lid, genFeat, [fly.lon, fly.lat]),
      });
    };

    const onIdle = () => {
      tryPick();
    };
    map.once("idle", onIdle);
    const timer = window.setTimeout(tryPick, 2500);
    return () => {
      map.off("idle", onIdle);
      window.clearTimeout(timer);
    };
  }, [searchParams, ready, isPreview, setSelected]);

  // ── Deep link: /map?operator=<MaStR-Nr> ─────────────────────────────────────
  useEffect(() => {
    const operatorNr = searchParams.get("operator");
    if (!operatorNr || !ready || isPreview) return;
    if (operatorDeepLinkHandledRef.current === operatorNr) return;
    operatorDeepLinkHandledRef.current = operatorNr;
    if (!hasFirebaseConfig || !getFirebaseApp()) return;

    setOperatorPlantsLoading(true);
    loadOperatorPlants(operatorNr)
      .then(({ points, capped }) => {
        setOperatorPlantsCapped(capped);
        if (!points.length) return;
        const map = mapRef.current;
        if (!map) return;
        const geojson = operatorPlantsToGeoJSON(points);
        installOperatorOverlay(map, geojson, genRadiusScaleModeRef.current);
        applyEffectiveEnergyTypeFilters(map);
        const bbox = operatorPlantsBbox(points);
        if (bbox) {
          map.fitBounds(bbox as [number, number, number, number], {
            padding: 60,
            maxZoom: 11,
            duration: 900,
          });
        }
      })
      .catch(() => {})
      .finally(() => setOperatorPlantsLoading(false));
  }, [searchParams, ready, isPreview, hasFirebaseConfig]);

  // ── Betreiber-Overlay installieren/entfernen wenn activeOperator wechselt ───
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!activeOperator) {
      if (map.getSource(OPERATOR_SOURCE_ID)) removeOperatorOverlay(map);
      return;
    }
    setOperatorPlantsLoading(true);
    loadOperatorPlants(activeOperator.mastrNummer)
      .then(({ points, capped }) => {
        setOperatorPlantsCapped(capped);
        if (!points.length) return;
        const m = mapRef.current;
        if (!m) return;
        const geojson = operatorPlantsToGeoJSON(points);
        installOperatorOverlay(m, geojson, genRadiusScaleModeRef.current);
        applyEffectiveEnergyTypeFilters(m);
        const bbox = operatorPlantsBbox(points);
        if (bbox) {
          m.fitBounds(bbox as [number, number, number, number], {
            padding: 60,
            maxZoom: 11,
            duration: 900,
          });
        }
      })
      .catch(() => {})
      .finally(() => setOperatorPlantsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOperator?.mastrNummer]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapInitializedRef.current || appliedMapStyleRef.current === mapStyleId) return;

    const restoreLayers = () => {
      resetBasemapPaintSnapshot(map);
      applyBasemapLocale(map, mapStyleId, previewRef.current?.basemapPresentation);
      addPowerRef.current?.();
    };
    setMapLoadIssue(false);
    setMapLoadSlow(false);
    map.once("style.load", restoreLayers);
    appliedMapStyleRef.current = mapStyleId;
    map.setStyle(MAP_STYLES[mapStyleId], { diff: false });

    return () => {
      map.off("style.load", restoreLayers);
    };
  }, [mapStyleId, ready]);

  // ── Firestore detail ───────────────────────────────────────────────────────
  useEffect(() => {
    const requestSeq = ++firestoreRequestSeqRef.current;
    const isCurrent = () => requestSeq === firestoreRequestSeqRef.current;

    if (!selected || gridCanonicalId(selected.properties) || !GEN_LAYER_IDS.has(selected.layerId)) {
      startTransition(() => {
        setFirestoreDetail(null);
        setLinkedPypsaDetail(null);
        setLinkedPypsaLoading(false);
        setFirestoreClusterRows(null);
        setFirestoreClusterTruncated(false);
        setFirestoreLoading(false);
        setFirestoreErr(null);
      });
      return;
    }
    const rawId = selected.properties.id;
    const unitId = rawId !== undefined && rawId !== null ? String(rawId) : "";
    const energyType =
      selected.properties.energy_type !== undefined && selected.properties.energy_type !== null
        ? String(selected.properties.energy_type)
        : "";

    if (!hasFirebaseConfig || !getFirebaseApp()) {
      startTransition(() => {
        setFirestoreDetail(null);
        setLinkedPypsaDetail(null);
        setLinkedPypsaLoading(false);
        setFirestoreClusterRows(null);
        setFirestoreClusterTruncated(false);
        setFirestoreLoading(false);
        setFirestoreErr(null);
      });
      return;
    }

    if (!energyType.trim() || !unitId) {
      startTransition(() => {
        setFirestoreDetail(null);
        setLinkedPypsaDetail(null);
        setLinkedPypsaLoading(false);
        setFirestoreClusterRows(null);
        setFirestoreClusterTruncated(false);
        setFirestoreLoading(false);
        setFirestoreErr(null);
      });
      return;
    }

    startTransition(() => {
      setFirestoreLoading(true);
      setFirestoreErr(null);
      setFirestoreDetail(null);
      setFirestoreClusterRows(null);
      setFirestoreClusterTruncated(false);
    });

    if (isClusterId(unitId)) {
      const ids = parseClusterUnitIds(unitId);
      if (ids.length === 0) {
        startTransition(() => {
          setFirestoreClusterRows([]);
          setFirestoreLoading(false);
        });
        return;
      }

      void fetchMastrFirestoreDetailBatch(energyType, ids, {
        isCancelled: () => !isCurrent(),
      })
        .then(({ rows, truncated }) => {
          if (!isCurrent()) return;
          setFirestoreClusterRows(
            rows.map((row) => ({
              unitId: row.unitId,
              data: row.data,
              loadErr: row.loadErr ? dataLoadFailedMessage(row.loadErr) : undefined,
            })),
          );
          setFirestoreClusterTruncated(truncated);
        })
        .catch((e: unknown) => {
          if (!isCurrent()) return;
          setFirestoreClusterRows([]);
          setFirestoreErr(dataLoadFailedMessage(e instanceof Error ? e.message : null));
        })
        .finally(() => {
          if (isCurrent()) setFirestoreLoading(false);
        });
      return;
    }

    void fetchMastrFirestoreDetail(energyType, unitId)
      .then(async (doc) => {
        if (!isCurrent()) return;
        setFirestoreDetail(doc);
        if (
          doc &&
          !isPypsaFirestoreDoc(doc) &&
          !isPypsaPlantId(unitId) &&
          !hasMastrRegisterFields(doc)
        ) {
          setLinkedPypsaLoading(true);
          try {
            const linked = await fetchLinkedPypsaDetail(doc, energyType);
            if (isCurrent()) setLinkedPypsaDetail(linked);
          } catch {
            if (isCurrent()) setLinkedPypsaDetail(null);
          } finally {
            if (isCurrent()) setLinkedPypsaLoading(false);
          }
        } else {
          setLinkedPypsaDetail(null);
          setLinkedPypsaLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setFirestoreErr(dataLoadFailedMessage(e instanceof Error ? e.message : null));
      })
      .finally(() => {
        if (isCurrent()) setFirestoreLoading(false);
      });
  }, [selected, hasFirebaseConfig]);

  // ── Auswahl: Pin auf dem gewählten Objekt / Leitungsabschnitt ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clear = () => {
      plantSelectionMarkerRef.current?.remove();
      plantSelectionMarkerRef.current = null;
    };

    const install = () => {
      const sel = selectedRef.current;
      clear();
      const m = mapRef.current;
      if (!m || !sel || !INTERACTIVE_LAYER_ID_SET.has(sel.layerId)) return;
      try {
        const marker = new maplibregl.Marker({ color: "#0ea5e9" })
          .setLngLat(sel.lngLat)
          .addTo(m);
        plantSelectionMarkerRef.current = marker;
      } catch {
        /* Karte kann beim Style-Wechsel kurz in einem Zwischenzustand sein */
      }
    };

    map.on("style.load", install);
    // DOM markers are independent of pending vector tiles / style readiness.
    install();

    return () => {
      map.off("style.load", install);
      clear();
    };
  }, [selected, mapStyleId, ready]);

  // Selection must not disable map navigation. Detail panels contain their own scrolling.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || isPreview || !ready) return;
    const selections = readHighlightSelections();
    return installSelectedLineHighlight(map, selections, gridRelease?.release_id,
      { geometryLookupLimit: selections.length, onGeometryResolved: refineGridSelectionPosition });
  }, [selectionGeneration, highlightedIds, gridRelease?.release_id, ready, isPreview, refineGridSelectionPosition]);

  // ── ENTSO-E: Index + Matching + Zeitreihen je Einheit ───────────────────────
  useEffect(() => {
    let cancelled = false;
    if (!selected || gridCanonicalId(selected.properties) || !ENTSOE_PLANT_LAYERS.has(selected.layerId)) {
      startTransition(() => {
        setEntsoeIndexLoading(false);
        setEntsoeIndexErr(null);
        setEntsoeUnits({});
      });
      return;
    }

    const isCluster = isClusterId(String(selected.properties.id ?? ""));
    if (isCluster && firestoreLoading) {
      startTransition(() => {
        setEntsoeUnits({});
        setEntsoeIndexLoading(false);
        setEntsoeIndexErr(null);
      });
      return;
    }
    if (isCluster && firestoreClusterRows === null) {
      startTransition(() => setEntsoeUnits({}));
      return;
    }

    const targets = buildEntsoeTargets(selected, firestoreDetail, firestoreClusterRows);
    if (targets.length === 0) {
      startTransition(() => {
        setEntsoeIndexLoading(false);
        setEntsoeIndexErr(null);
        setEntsoeUnits({});
      });
      return;
    }

    startTransition(() => {
      setEntsoeIndexLoading(true);
      setEntsoeIndexErr(null);
      setEntsoeUnits({});
    });

    void (async () => {
      try {
        const idx = await fetchPlantIndex();
        if (cancelled) return;
        if (!idx.ok) {
          setEntsoeIndexLoading(false);
          setEntsoeIndexErr(
            dataLoadFailedMessage([idx.error, idx.hint].filter(Boolean).join(" ")),
          );
          setEntsoeUnits({});
          return;
        }
        setEntsoeIndexErr(null);
        setEntsoeIndexLoading(false);

        const end = new Date();
        const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);

        const unitMap: Record<string, EntsoeUnitState> = {};
        for (const t of targets) {
          const { matches } = matchPlantForTile(
            t.plantName,
            idx.doc,
            selected?.properties,
          );
          const picked = matches.length === 1 ? matches[0].eic : null;
          unitMap[t.key] = {
            matches,
            pickedEic: picked,
            hourly: [],
            seriesLoading: Boolean(picked),
            seriesErr: null,
          };
        }

        if (cancelled) return;
        setEntsoeUnits(unitMap);

        const fetchJobs = targets
          .filter((t) => unitMap[t.key].pickedEic)
          .map(async (t) => {
            const eic = unitMap[t.key].pickedEic!;
            const res = await fetchPlantTimeSeries(eic, start.toISOString(), end.toISOString());
            return { key: t.key, res };
          });

        const results = await Promise.all(fetchJobs);
        if (cancelled) return;
        setEntsoeUnits((prev) => {
          const next = { ...prev };
          for (const { key, res } of results) {
            const cur = next[key];
            if (!cur) continue;
            if (res.ok) {
              next[key] = { ...cur, hourly: res.hourly, seriesLoading: false, seriesErr: null };
            } else {
              next[key] = { ...cur, hourly: [], seriesLoading: false, seriesErr: res.error };
            }
          }
          return next;
        });
      } catch (e: unknown) {
        if (cancelled) return;
        setEntsoeIndexLoading(false);
        setEntsoeIndexErr(dataLoadFailedMessage(e instanceof Error ? e.message : null));
        setEntsoeUnits({});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selected, firestoreDetail, firestoreClusterRows, firestoreLoading]);

  // ── ENTSO-E A80: Ausfall-Meldungen zur Kartenauswahl ───────────────────────
  useEffect(() => {
    let cancelled = false;
    if (!selected || gridCanonicalId(selected.properties) || !ENTSOE_PLANT_LAYERS.has(selected.layerId)) {
      startTransition(() => {
        setGenerationOutageEvents([]);
        setGenerationOutagesLoading(false);
        setGenerationOutagesErr(null);
      });
      return;
    }

    const isClusterSelection = isClusterId(String(selected.properties.id ?? ""));
    if (isClusterSelection && firestoreLoading) {
      startTransition(() => {
        setGenerationOutageEvents([]);
        setGenerationOutagesLoading(false);
        setGenerationOutagesErr(null);
      });
      return;
    }
    if (isClusterSelection && firestoreClusterRows === null) {
      startTransition(() => setGenerationOutageEvents([]));
      return;
    }

    const targets = buildEntsoeTargets(selected, firestoreDetail, firestoreClusterRows);
    if (targets.length === 0) {
      startTransition(() => {
        setGenerationOutageEvents([]);
        setGenerationOutagesLoading(false);
        setGenerationOutagesErr(null);
      });
      return;
    }

    startTransition(() => {
      setGenerationOutagesLoading(true);
      setGenerationOutagesErr(null);
    });

    const controller = new AbortController();
    void fetchEntsoeBlobs([OUTAGE_GENERATION_BLOB_PATH], { fullDocument: true, documentSignal: controller.signal }).then((entries) => {
      if (cancelled) return;
      const entry = entries[0];
      if (!entry?.ok) {
        setGenerationOutagesErr(
          dataLoadFailedMessage(
            typeof entry?.json?.error === "string" ? entry.json.error : null,
          ),
        );
        setGenerationOutageEvents([]);
        setGenerationOutagesLoading(false);
        return;
      }
      const doc = entry.json as EntsoeOutageDoc;
      setGenerationOutageEvents(parseOutageEventsFromDoc(doc));
      setGenerationOutagesErr(null);
      setGenerationOutagesLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selected, firestoreDetail, firestoreClusterRows, firestoreLoading]);

  useEffect(() => {
    if (!ready && !err && !loadLabel) {
      setLoadLabel(t("map.loadingBasemap"));
    }
  }, [t, ready, err, loadLabel]);

  // ── Main map initialization ────────────────────────────────────────────────
  useEffect(() => {
    if (!container.current || urlMissing || gridReleasePending) return;

    setMapFatal(null);
    setMapLoadIssue(false);
    setMapLoadSlow(false);
    ensurePmtilesProtocol(gridRelease ?? undefined);

    const touchLikePointer = prefersTouchLikePointer();
    /** Größere Slop-Box bei Touch / iOS-täuschend-feinem Zeiger (s. `prefersTouchLikePointer`). */
    const mapHitSlopPx = touchLikePointer ? 22 : 2;

    const initialMapView = resolveInitialMapView(flyToFromUrlRef.current, {
      persist: !isPreview,
    });
    const flyAtMount = flyToFromUrlRef.current;

    // Map-Konstruktion kann synchron werfen (z. B. kein WebGL-Kontext) —
    // ohne Guard reißt der Fehler die gesamte Seite in die Error-Boundary.
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLES[mapStyleId],
        center: [initialMapView.lng, initialMapView.lat],
        zoom: initialMapView.zoom,
        bearing: initialMapView.bearing ?? 0,
        pitch: initialMapView.pitch ?? 0,
        minZoom: 3.5,
        maxZoom: 20,
        clickTolerance: touchLikePointer ? 26 : 3,
      });
    } catch (e) {
      console.error("[PowerGridMap] Karte konnte nicht initialisiert werden:", e);
      setMapFatal(e instanceof Error ? e.message : String(e));
      setLoadLabel("");
      return;
    }

    if (flyAtMount && !isPreview) {
      suppressViewPersistRef.current = true;
      jumpMapToFlyTarget(map, flyAtMount);
      writeMapViewToStorage(flyTargetToPersistedView(flyAtMount));
    }

    mapRef.current = map;
    if (process.env.NODE_ENV === "development") (window as unknown as { __pgmMap?: maplibregl.Map }).__pgmMap = map;
    mapInitializedRef.current = false;
    appliedMapStyleRef.current = mapStyleId;


    const geolocate = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
      fitBoundsOptions: { maxZoom: 15, duration: 600 },
      trackUserLocation: true,
      showUserLocation: true,
      showAccuracyCircle: true,
    });
    geolocate.on("trackuserlocationstart", () => setGeolocateTracking(true));
    geolocate.on("trackuserlocationend", () => setGeolocateTracking(false));
    geolocateControlRef.current = geolocate;
    map.addControl(geolocate, "top-right");

    const onResize = () => {
      try { map.resize(); } catch { /* ignore */ }
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container.current);
    onResize();

    let cancelPowerReadiness: (() => void) | null = null;
    const powerInstallGate = createPowerMapInstallGate();
    let ambiguousErrDelayId: ReturnType<typeof setTimeout> | null = null;
    let effectCancelled = false;
    let powerInteractionsAttached = false;
    let loadingWatchdogId: ReturnType<typeof setTimeout> | null = null;
    const pendingSources = new Set<string>();
    const failedSources = new Set<string>();
    const failedTiles = new Map<string, Set<string>>();
    let powerDataErrorVisible = false;

    const stopLoadingWatchdog = () => {
      if (loadingWatchdogId !== null) clearTimeout(loadingWatchdogId);
      loadingWatchdogId = null;
    };
    const startLoadingWatchdog = () => {
      if (loadingWatchdogId !== null) return;
      loadingWatchdogId = setTimeout(() => {
        loadingWatchdogId = null;
        // A large tile can still be downloading/decoding without an error.
        setMapLoadSlow(true);
      }, 30_000);
    };
    const clearRecoveredLoadIssue = () => {
      if (failedSources.size > 0 || failedTiles.size > 0 || pendingSources.size > 0 || !map.getStyle() || !map.areTilesLoaded()) return;
      setMapLoadIssue(false);
      setMapLoadSlow(false);
      if (powerDataErrorVisible) {
        powerDataErrorVisible = false;
        setErr(null);
      }
    };
    const onSourceLoading = (event: maplibregl.MapSourceDataEvent) => {
      if (!event.sourceId || event.sourceId === NETWORK_OVERVIEW_SOURCE) return;
      pendingSources.add(event.sourceId);
      startLoadingWatchdog();
    };
    const onSourceData = (event: maplibregl.MapSourceDataEvent) => {
      // Retiring an offscreen tile removes its own obsolete warning; it does
      // not count as a successful request or recover any other tile/source.
      if (retireAbortedTileFailure(failedTiles, event)) clearRecoveredLoadIssue();
      // Native vector tile success has a tile but can omit sourceDataType.
      // An abort event must not count as successful progress or error recovery.
      if (event.type === "sourcedata" && event.tile?.state === "loaded") {
        if (event.sourceId === "power") {
          setMapLoadSlow(false);
          stopLoadingWatchdog();
          if (pendingSources.size > 0) startLoadingWatchdog();
        }
        const tileKey = event.tile.tileID?.key;
        const sourceFailures = failedTiles.get(event.sourceId);
        if (tileKey !== undefined) sourceFailures?.delete(String(tileKey));
        if (sourceFailures?.size === 0) failedTiles.delete(event.sourceId);
        if (event.isSourceLoaded) failedSources.delete(event.sourceId);
        clearRecoveredLoadIssue();
      } else if (event.sourceDataType === "metadata" && event.isSourceLoaded) {
        failedSources.delete(event.sourceId);
        clearRecoveredLoadIssue();
      }
      if (event.isSourceLoaded && pendingSources.delete(event.sourceId)) {
        if (pendingSources.size === 0 && (mapInitializedRef.current || map.isStyleLoaded())) stopLoadingWatchdog();
        clearRecoveredLoadIssue();
      }
    };
    const onStyleLoading = () => {
      powerInstallGate.invalidate();
      cancelPowerReadiness?.();
      cancelPowerReadiness = null;
      if (ambiguousErrDelayId !== null) clearTimeout(ambiguousErrDelayId);
      ambiguousErrDelayId = null;
      pendingSources.clear();
      failedSources.clear();
      failedTiles.clear();
      powerDataErrorVisible = false;
      setMapLoadIssue(false);
      setMapLoadSlow(false);
      setErr(null);
      stopLoadingWatchdog();
      startLoadingWatchdog();
    };
    const onStyleLoaded = () => {
      if (pendingSources.size === 0 && mapInitializedRef.current) {
        stopLoadingWatchdog();
        setMapLoadSlow(false);
      }
      if (!mapInitializedRef.current) {
        resetBasemapPaintSnapshot(map);
        applyBasemapLocale(map, mapStyleIdRef.current, previewRef.current?.basemapPresentation);
        tryAddPower();
      }
    };
    const onMapIdle = () => {
      pendingSources.clear();
      stopLoadingWatchdog();
      setMapLoadSlow(false);
      clearRecoveredLoadIssue();
    };

    const powerHover = createPowerMapHover({
      isMoving: () => map.isMoving(),
      hasFeature: point => {
        const features = queryInteractiveFeaturesAt(map, point as maplibregl.Point, mapHitSlopPx);
        const hit = selectNearestMapFeatures(features, point, {
          project: coordinate => map.project(coordinate),
          unproject: position => map.unproject([position.x, position.y]).toArray(),
          referenceLongitude: map.getCenter().lng,
          anchor: feature => feature.geometry.type === "Point" ? genFeatureLngLat(feature) : null,
        });
        const feature = hit?.features[0];
        const layerId = normalizeMapLayerId(feature?.layer?.id ?? "");
        if (!selectedRef.current && feature && hit && GEN_LAYER_IDS.has(layerId) && !gridCanonicalId(feature.properties)
          && String(feature.properties?.source ?? "").toLowerCase() !== "pypsa"
          && !isPypsaPlantId(String(feature.properties?.id ?? ""))) {
          const properties = feature.properties as Record<string, unknown>;
          setHoveredPlant(current => current?.layerId === layerId && current.properties.id === properties.id
            ? current : { layerId, properties, lngLat: hit.coordinate });
        } else {
          setHoveredPlant(null);
        }
        return features.length > 0;
      },
      setCursor: cursor => { map.getCanvas().style.cursor = cursor; },
    });
    const onPowerHover = (event: maplibregl.MapMouseEvent) => powerHover.move(event.point);
    const clearPowerHover = () => {
      powerHover.clear();
      setHoveredPlant(null);
    };

    const bindPowerInteractions = () => {
      if (!powerInteractionsAttached) {
        powerInteractionsAttached = true;

        const onMapClick = (e: maplibregl.MapLayerMouseEvent) => {
          clearPowerHover();
          geocodeSearchMarkerRef.current?.remove();
          geocodeSearchMarkerRef.current = null;
          plantSearchMarkerRef.current?.remove();
          plantSearchMarkerRef.current = null;
          const hit = selectNearestMapFeatures(queryInteractiveFeaturesAt(map, e.point, mapHitSlopPx), e.point, {
            project: (coordinate) => map.project(coordinate),
            unproject: (point) => map.unproject([point.x, point.y]).toArray(),
            referenceLongitude: e.lngLat.lng,
            // Point anchors belong to every asset type, not only generators.
            // MultiPoint and routes must choose the nearest part of their geometry.
            anchor: (feature) => feature.geometry.type === "Point" ? genFeatureLngLat(feature) : null,
          });
          if (!hit) {
            setSelected(null);
            return;
          }
          const f = hit.features[0];
          const rawLid = typeof f.layer?.id === "string" ? f.layer.id : "";
          if (rawLid === NETWORK_OVERVIEW_LAYER && f.properties?.network_overview === true) {
            setSelected(null);
            map.flyTo({ center: hit.coordinate, zoom: 10.5 });
            return;
          }
          const overlapping = uniqueCanonicalSelections(hit.features.map((feature) => {
            const rawLayer = typeof feature.layer?.id === "string" ? feature.layer.id : "";
            const layerId = rawLayer === "lines_hvdc" || rawLayer.endsWith("-hvdc")
              ? "lines_hvdc" : normalizeMapLayerId(rawLayer);
            return { layerId, properties: { ...(feature.properties as Record<string, unknown>) }, geometry: feature.geometry,
              lngLat: hit.coordinate, coordinateExact: feature.geometry.type === "Point" && !!recordedFeatureLngLat(feature) };
          }), (selection) => gridCanonicalId(selection.properties));
          if (gridCanonicalId(f.properties) && overlapping.length > 0) {
            setSelectionStack(overlapping);
            return;
          }
          const lid = rawLid === "lines_hvdc" || rawLid.endsWith("-hvdc")
            ? "lines_hvdc" : normalizeMapLayerId(rawLid);
          const props = { ...(f.properties as Record<string, unknown>) };
          setSelected({
            layerId: lid,
            properties: props,
            geometry: f.geometry,
            lngLat: hit.coordinate,
            coordinateExact: f.geometry.type === "Point" && !!recordedFeatureLngLat(f),
          });
        };

        map.on("click", onMapClick);
        map.on("mousemove", onPowerHover);
        map.on("mouseout", clearPowerHover);
        map.on("movestart", clearPowerHover);
      }
    };

    const applyPowerPresentation = () => {
      applyLayerVis(map, resolveLayerVisibility());
      applyBasemapLocale(map, mapStyleIdRef.current, previewRef.current?.basemapPresentation);
      applyVisualCustomization(map, previewRef.current?.visualStyles);
      applyGenRadiusPaint(map, genRadiusScaleModeRef.current);
      applyEffectiveEnergyTypeFilters(map);
      bindPowerInteractions();
    };

    const tryAddPower = () => {
      if (effectCancelled) return;
      if (map.getSource("power")) {
        bindPowerInteractions();
        return;
      }
      const installation = powerInstallGate.begin();
      if (!installation) return;
      const { isCurrent } = installation;
      const needsInitialReadiness = !mapInitializedRef.current;
      if (needsInitialReadiness) setLoadLabel(translate("map.loadingPmtiles", localeRef.current));
      clearTyndpHoverHandlers(tyndpHoverCleanupRef);
      clearNetzausbauHoverHandlers(netzausbauHoverCleanupRef);
      void (async () => {
        const errMsg = await probeAndAddPowerLayers(
          map,
          pmtilesUrl,
          genRadiusScaleModeRef.current,
          () => previewRef.current?.visualStyles,
          isPreview ? null : flyToFromUrlRef.current,
          localeRef.current,
          isCurrent,
          applyPowerPresentation,
        );
        if (!isCurrent()) return;
        if (errMsg) {
          setErr(errMsg);
          return;
        }
        applyPowerPresentation();

        const tyndpFc = tyndpGeojsonRef.current;
        if (tyndpFc) {
          installTyndpOverlay(
            map,
            tyndpFc,
            tyndpOverlayDesiredRef.current,
            tyndpHoverCleanupRef,
          );
        }
        const nzFc = netzausbauGeojsonRef.current;
        if (nzFc) {
          installNetzausbauOverlay(
            map,
            nzFc,
            netzausbauOverlayDesiredRef.current,
            netzausbauHoverCleanupRef,
          );
        }

        if (needsInitialReadiness) {
          setLoadLabel(translate("map.loadingVectorTiles", localeRef.current));
          cancelPowerReadiness?.();
          cancelPowerReadiness = waitForPowerSourceRender(map, {
            isCurrent,
            hasPowerError: () => failedSources.has("power") || failedTiles.has("power"),
            onReady: () => {
              mapInitializedRef.current = true;
              if (pendingSources.size === 0) stopLoadingWatchdog();
              // The timeout may reveal the map while a genuine tile error is still displayed.
              if (!powerDataErrorVisible && failedSources.size === 0 && failedTiles.size === 0) setErr(null);
              setReady(true);
              setLoadLabel("");
            },
          });
        }
      })().catch((error: unknown) => {
        if (!isCurrent()) return;
        setErr(formatPowerLayerAddFailure(error instanceof Error ? error.message : String(error), localeRef.current));
      }).finally(installation.finish);
    };
    // Initial style.load and later style restoration share one generation-guarded installer.
    addPowerRef.current = tryAddPower;

    const onError = (e: { error?: { message?: string; name?: string }; sourceId?: string; tile?: { tileID?: { key?: string | number } } }) => {
      const m = e.error?.message ?? "";
      if (!m || e.error?.name === "AbortError" || /\babort(?:ed|error)?\b|\bcancel(?:led|ed)\b/i.test(m) || shouldIgnoreBasemapTileError(m)) return;

      const powerSourceError = e.sourceId === "power" || e.sourceId === "power-world" || e.sourceId === NETWORK_OVERVIEW_SOURCE;
      if (isGenericAmbiguousMapError(m) && !powerSourceError) {
        if (ambiguousErrDelayId !== null) {
          clearTimeout(ambiguousErrDelayId);
          ambiguousErrDelayId = null;
        }
        ambiguousErrDelayId = setTimeout(() => {
          ambiguousErrDelayId = null;
          try {
            if (map.getSource("power") && map.areTilesLoaded()) clearRecoveredLoadIssue();
          } catch {
            /* ignore */
          }
        }, 1_000);
        return;
      }

      if (!powerSourceError && !isLikelyPowerOrPmtilesError(m, pmtilesUrl)) return;
      const sourceId = e.sourceId ?? "power";
      const tileKey = e.tile?.tileID?.key;
      if (tileKey !== undefined) {
        const sourceFailures = failedTiles.get(sourceId) ?? new Set<string>();
        sourceFailures.add(String(tileKey));
        failedTiles.set(sourceId, sourceFailures);
      } else {
        failedSources.add(sourceId);
      }
      if (e.sourceId && map.getSource(e.sourceId) && map.isSourceLoaded(e.sourceId)) {
        pendingSources.delete(e.sourceId);
      }
      if (pendingSources.size === 0 && mapInitializedRef.current) stopLoadingWatchdog();
      setMapLoadIssue(true);
      powerDataErrorVisible = true;
      setErr(formatPowerTileOrSourceError(m, localeRef.current));
    };

    let persistViewTimer: ReturnType<typeof setTimeout> | null = null;
    const persistMapView = () => {
      if (isPreview || suppressViewPersistRef.current) return;
      const c = map.getCenter();
      writeMapViewToStorage({
        lng: c.lng,
        lat: c.lat,
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      });
    };
    const onMoveEnd = () => {
      if (persistViewTimer !== null) clearTimeout(persistViewTimer);
      persistViewTimer = setTimeout(() => {
        persistViewTimer = null;
        persistMapView();
      }, 250);
    };

    map.on("error", onError);
    map.on("sourcedataloading", onSourceLoading);
    map.on("sourcedata", onSourceData);
    map.on("sourcedataabort", onSourceData);
    map.on("styledataloading", onStyleLoading);
    map.on("style.load", onStyleLoaded);
    map.on("idle", onMapIdle);
    startLoadingWatchdog();
    // Header/root reads overlap the basemap style request; addSource consumes this exact cache.
    void probePmtilesUrl(pmtilesUrl);
    const worldUrl = getPowerWorldPmtilesUrl();
    if (worldUrl) void probePmtilesUrl(worldUrl);
    if (!isPreview) map.on("moveend", onMoveEnd);
    if (map.isStyleLoaded() && !map.getSource("power")) tryAddPower();
    if (flyAtMount && !isPreview) {
      window.setTimeout(() => {
        suppressViewPersistRef.current = false;
      }, 400);
    }

    return () => {
      if (persistViewTimer !== null) clearTimeout(persistViewTimer);
      if (!isPreview) {
        map.off("moveend", onMoveEnd);
        if (!suppressViewPersistRef.current) persistMapView();
      }
      effectCancelled = true;
      powerHover.clear();
      map.off("mousemove", onPowerHover);
      map.off("mouseout", clearPowerHover);
      map.off("movestart", clearPowerHover);
      powerInstallGate.dispose();
      cancelPowerReadiness?.();
      cancelPowerReadiness = null;
      if (ambiguousErrDelayId !== null) clearTimeout(ambiguousErrDelayId);
      stopLoadingWatchdog();
      ro.disconnect();
      map.off("error", onError);
      map.off("sourcedataloading", onSourceLoading);
      map.off("sourcedata", onSourceData);
      map.off("sourcedataabort", onSourceData);
      map.off("styledataloading", onStyleLoading);
      map.off("style.load", onStyleLoaded);
      map.off("idle", onMapIdle);
      geocodeSearchMarkerRef.current?.remove();
      geocodeSearchMarkerRef.current = null;
      plantSearchMarkerRef.current?.remove();
      plantSearchMarkerRef.current = null;
      plantSelectionMarkerRef.current?.remove();
      plantSelectionMarkerRef.current = null;
      clearTyndpHoverHandlers(tyndpHoverCleanupRef);
      clearNetzausbauHoverHandlers(netzausbauHoverCleanupRef);
      geolocateControlRef.current = null;
      setGeolocateTracking(false);
      mapRef.current = null;
      mapInitializedRef.current = false;
      appliedMapStyleRef.current = null;
      addPowerRef.current = null;
      try { map.remove(); } catch { /* already removed */ }
    };
  }, [pmtilesUrl, urlMissing, isPreview, gridReleasePending, setSelected]);

  // ── Early return for missing PMTiles URL ───────────────────────────────────
  if (urlMissing) {
    return (
      <div className={className}>
        <p className="text-sm text-neutral-700 dark:text-neutral-300 p-4 border border-neutral-200 rounded-md">
          {t("map.mapUnavailable")}
        </p>
      </div>
    );
  }

  const full = variant === "fullscreen";
  const layerTitle = selected
    ? selected.layerId === "lines_hvdc"
      ? getLayerLabel("lines_hvdc", locale)
      : selectedGridId
      ? gridEntityLabel(String(selected.properties.entity_type ?? ""), locale)
      : getLayerLabel(selected.layerId, getClientLocale())
    : "";

  const panelHeading = useMemo(() => {
    if (!selected) return "";
    const props = selected.properties;
    const nameTile = typeof props.name === "string" ? props.name.trim() : "";
    if (nameTile) return nameTile;
    const fsNameRaw = firestoreDetail?.nameStromerzeugungseinheit;
    const nameFs = typeof fsNameRaw === "string" ? fsNameRaw.trim() : "";
    if (nameFs) return nameFs;
    return layerTitle;
  }, [selected, firestoreDetail, layerTitle]);

  const isPypsaSelection = useMemo(() => {
    if (!selected) return false;
    const src = String(selected.properties.source ?? "").trim().toLowerCase();
    if (src === "pypsa") return true;
    return isPypsaPlantId(String(selected.properties.id ?? ""));
  }, [selected]);

  const displayProperties = useMemo(() => {
    if (!selected) return null;
    if (gridCanonicalId(selected.properties)) return selected.properties;
    if (!isGeneratorLayerId(selected.layerId)) return selected.properties;
    const merged = mergeOsmPlantWikidataCache(selected.properties, osmWikidataCache);
    if (!livePhotoPatch) return merged;
    return {
      ...merged,
      ...Object.fromEntries(
        Object.entries(livePhotoPatch).filter(([, v]) => v !== undefined && v !== ""),
      ),
    };
  }, [selected, osmWikidataCache, livePhotoPatch]);

  const isClusterSelection = useMemo(
    () => !!(selected && isClusterId(String(selected.properties.id ?? ""))),
    [selected],
  );

  const hasMastrData = useMemo(() => {
    if (!selected || !GEN_LAYER_IDS.has(selected.layerId)) return false;
    if (isClusterSelection) {
      return (firestoreClusterRows ?? []).some((r) => hasMastrRegisterFields(r.data));
    }
    return hasMastrRegisterFields(firestoreDetail);
  }, [selected, isClusterSelection, firestoreDetail, firestoreClusterRows]);

  const showMastrRegisterSection =
    selected && !selectedGridId && GEN_LAYER_IDS.has(selected.layerId) && !isPypsaSelection;
  const showPypsaPrimarySection =
    selected &&
    !selectedGridId &&
    GEN_LAYER_IDS.has(selected.layerId) &&
    (isPypsaSelection || isPypsaFirestoreDoc(firestoreDetail));
  const showPypsaLinkedSection =
    selected &&
    !selectedGridId &&
    GEN_LAYER_IDS.has(selected.layerId) &&
    !showPypsaPrimarySection &&
    !isClusterSelection &&
    !hasMastrData &&
    (linkedPypsaLoading || !!linkedPypsaDetail);
  const showEntsoeSection =
    selected &&
    !selectedGridId &&
    ENTSOE_PLANT_LAYERS.has(selected.layerId) &&
    !isPypsaSelection;

  const mapUiTheme = pgmMapUiTheme(mapStyleId);
  const mapUi = PGM_MAP_UI[mapUiTheme];
  const pgmMapShellBase = `pgm-map pgm-map-ui-${mapUiTheme} ${mapUi.scheme}`;
  // Ordinary viewport loads stay silent; sustained loading gets a neutral notice.
  const loadingParts = [
    mapLoadSlow && !mapLoadIssue && t("map.loadingVectorTiles"),
    tyndpOverlayOn && tyndpLoading && t("map.tyndpProjects"),
    netzausbauOverlayOn && netzausbauLoading && t("map.netzausbauDe"),
    operatorPlantsLoading && operationText("copy_5d38f3527dc5", undefined, locale),
    selected && (firestoreLoading || linkedPypsaLoading || entsoeIndexLoading || generationOutagesLoading || Object.values(entsoeUnits).some((unit) => unit.seriesLoading)) && (t("map.mapDetails")),
  ].filter((part): part is string => Boolean(part));
  const loadingIssues = [
    mapLoadIssue && (t("map.tileLoadFailed")),
    tyndpOverlayOn && tyndpErr && (`${t("map.tyndpProjects")}: ${t("map.tileLoadFailed")}`),
    netzausbauOverlayOn && netzausbauErr && (`${t("map.netzausbauDe")}: ${t("map.tileLoadFailed")}`),
  ].filter((issue): issue is string => Boolean(issue));

  return (
    <div
      className={[className, full ? "flex h-full min-h-0 flex-col" : undefined].filter(Boolean).join(" ")}
      data-map-ready={ready}
      data-map-err={err ?? ""}
      data-grid-release={gridRelease?.release_id ?? ""}
    >
      <div
        className={
          full
            ? `${pgmMapShellBase} relative min-h-0 flex-1 w-full overflow-visible border-0 shadow-none`
            : isPreview
              ? `${pgmMapShellBase} relative h-full w-full overflow-hidden border-0 shadow-none`
              : `${pgmMapShellBase} relative h-[min(80vh,720px)] w-full overflow-visible rounded-md border border-neutral-200/80 shadow-sm pgm-dark:border-[var(--border-default)]`
        }
        style={full || isPreview ? undefined : { minHeight: 400 }}
      >
        <div ref={container} className="w-full h-full" />

        {gridReleasePending && <div className="absolute inset-0 z-30 flex items-center justify-center gap-3 bg-white p-4 text-center text-sm text-neutral-700 pgm-dark:bg-neutral-900 pgm-dark:text-neutral-200" role={gridReleaseError ? "alert" : "status"}>
          {!gridReleaseError && <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-current/20 border-t-current motion-reduce:animate-none" />}
          {gridReleaseError
            ? operationText("copy_7e49ebb8c1e4", undefined, locale)
            : operationText("copy_12c6725e250c", undefined, locale)}
        </div>}
        {mapFatal && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-white p-4 text-center text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
            {t("map.mapUnavailable")}
          </div>
        )}

        {/* ── Search bar (top-left): Farbschema folgt Basiskarte ── */}
        {!isPreview && (
        <div
          className={`absolute top-2 z-20 w-[min(calc(100%-var(--pm-sidebar-toggle-inset,0px)-5.5rem),22rem)] left-[calc(var(--pm-sidebar-toggle-inset,0px)+0.5rem)] ${mapUi.searchWrap}`}
        >
          <div className="relative">
            <span className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 ${mapUi.detailMuted}`}>
              <Icon name="mapSearch" size={14} />
            </span>
            {(searchLoading || plantSearchLoading || operatorSearchLoading || operatorPlantsLoading) && (
              <span role="status" className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 ${mapUi.detailMuted}`}>
                <span aria-hidden="true" className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/20 border-t-current motion-reduce:animate-none" />
                <span className="sr-only">{t("common.loading")}</span>
              </span>
            )}
            <input
              type="text"
              placeholder={t("map.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() =>
                (searchResults.length > 0 || plantSearchResults.length > 0 || operatorSearchResults.length > 0 || visibleGridSearchResults.length > 0) && setSearchOpen(true)
              }
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
              className={mapUi.searchInput}
            />
            {searchOpen && (searchResults.length > 0 || plantSearchResults.length > 0 || operatorSearchResults.length > 0 || visibleGridSearchResults.length > 0) && (
              <div className={`absolute left-0 right-0 top-full z-10 mt-1 max-h-[min(24rem,70vh)] overflow-y-auto text-left ${mapUi.searchDropdown}`}>
                {visibleGridSearchResults.length > 0 && <div>
                  <p className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${mapUi.detailMuted}`}>{operationText("copy_5d38f3527dc5", undefined, locale)}</p>
                  <ul>{visibleGridSearchResults.map((hit) => <li key={hit.canonical_id}>
                    <button type="button" className={`w-full border-t px-3 py-2 text-left text-sm ${mapUi.searchOsmItem}`} onClick={() => {
                      mapRef.current?.flyTo({ center: [hit.lon, hit.lat], zoom: 12, duration: 900 });
                      setSelected({ layerId: gridEntitySelectionLayer(hit.entity_type), properties: { ...hit.properties, id: `grid:${hit.canonical_id}`, canonical_id: hit.canonical_id, entity_type: hit.entity_type, name: hit.name, source_ids: JSON.stringify(hit.source_ids) }, lngLat: [hit.lon, hit.lat] });
                      setSearchQuery(hit.name);
                      setSearchOpen(false);
                    }}>
                      <span className="block truncate font-medium">{hit.name}</span>
                      <span className={`block truncate text-[11px] ${mapUi.detailMuted}`}>{String(hit.properties.source_label ?? gridEntityLabel(hit.entity_type, locale))}</span>
                    </button>
                  </li>)}</ul>
                </div>}
                {searchResults.length > 0 && (
                  <div className={mapUi.searchOsmHeader}>
                    <p className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${mapUi.detailMuted}`}>
                      {t("map.searchPlacesOsm")}
                    </p>
                    <ul>
                      {searchResults.map((r) => (
                        <li key={r.place_id}>
                          <button
                            type="button"
                            className={`w-full truncate px-3 py-2 text-left text-sm border-t first:border-t-0 ${mapUi.searchOsmItem}`}
                            onMouseDown={() => {
                              const map = mapRef.current;
                              if (map) {
                                const [minLat, maxLat, minLon, maxLon] = r.boundingbox.map(parseFloat);
                                map.fitBounds(
                                  [[minLon, minLat], [maxLon, maxLat]],
                                  { padding: 50, maxZoom: 14, duration: 800 },
                                );
                                const lat = parseFloat(r.lat);
                                const lon = parseFloat(r.lon);
                                if (Number.isFinite(lat) && Number.isFinite(lon)) {
                                  geocodeSearchMarkerRef.current?.remove();
                                  geocodeSearchMarkerRef.current = new maplibregl.Marker({
                                    color: "#171717",
                                  })
                                    .setLngLat([lon, lat])
                                    .addTo(map);
                                  plantSearchMarkerRef.current?.remove();
                                  plantSearchMarkerRef.current = null;
                                }
                              }
                              setSearchQuery(r.display_name.split(",")[0].trim());
                              setSearchOpen(false);
                            }}
                          >
                            <span className="font-medium">{r.display_name.split(",")[0]}</span>
                            {r.display_name.includes(",") && (
                              <span className="ml-1 text-neutral-400 text-xs">
                                {r.display_name.split(",").slice(1).join(",").trim()}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {plantSearchResults.length > 0 && (
                  <div className="border-t border-neutral-200 bg-neutral-50/90 dark:border-neutral-700 dark:bg-neutral-900/90">
                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-800 dark:text-neutral-200">
                      {t("map.searchPlantsMastr")}
                    </p>
                    <ul>
                      {plantSearchResults.map((hit) => (
                        <li key={`${hit.collectionId}:${hit.id}`}>
                          <button
                            type="button"
                            className="w-full px-3 py-2 text-left text-sm text-neutral-900 hover:bg-neutral-100/80 border-t border-neutral-100/80 first:border-t-0 dark:text-neutral-100 dark:hover:bg-neutral-800/80 dark:border-neutral-800/80"
                            onMouseDown={() => {
                              const map = mapRef.current;
                              if (map) {
                                plantSearchMarkerRef.current?.remove();
                                plantSearchMarkerRef.current = new maplibregl.Marker({
                                  color: "#059669",
                                })
                                  .setLngLat([hit.lon, hit.lat])
                                  .addTo(map);
                                geocodeSearchMarkerRef.current?.remove();
                                geocodeSearchMarkerRef.current = null;
                                map.flyTo({
                                  center: [hit.lon, hit.lat],
                                  zoom: 11,
                                  duration: 900,
                                });
                              }
                              setSearchQuery(hit.name);
                              setSearchOpen(false);
                            }}
                          >
                            <span className="font-medium block truncate">{hit.name}</span>
                            <span className="text-[11px] text-neutral-500 mt-0.5 block">
                              {hit.bruttoKw != null ? formatMw(hit.bruttoKw / 1000) : ""}
                              {hit.bruttoKw != null ? " · " : ""}
                              {hit.energyType}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {operatorSearchResults.length > 0 && (
                  <div className="border-t border-neutral-200 bg-neutral-50/90 dark:border-neutral-700 dark:bg-neutral-900/90">
                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-800 dark:text-neutral-200">
                      {t("map.searchOperatorsMastr")}
                    </p>
                    <ul>
                      {operatorSearchResults.map((group) => (
                        <li key={group.id}>
                          <Link
                            href={`/maps/operator?${new URLSearchParams({
                              q: group.query,
                              ...(group.anzahl > 0 ? { anzahl: String(group.anzahl) } : {}),
                              ...(group.summeKw > 0 ? { kw: String(group.summeKw) } : {}),
                            }).toString()}`}
                            className="block w-full border-t border-neutral-100/80 px-3 py-2 text-left text-sm text-neutral-900 first:border-t-0 hover:bg-neutral-100/80 dark:border-neutral-800/80 dark:text-neutral-100 dark:hover:bg-neutral-800/80"
                            onMouseDown={() => setSearchOpen(false)}
                          >
                            <span className="block truncate font-medium">{group.label}</span>
                            <span className="mt-0.5 block text-[11px] text-neutral-500">
                              {group.firmenCount > 1
                                ? t("map.searchCompaniesCount", { count: formatInt(group.firmenCount) })
                                : ""}
                              {group.anzahl > 0 ? t("map.searchPlantsCount", { count: formatInt(group.anzahl) }) : ""}
                              {group.anzahl > 0 && group.summeKw > 0 ? " · " : ""}
                              {group.summeKw > 0
                                ? `${formatDecimal(group.summeKw / 1000, 0)} MW`
                                : ""}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* ── Karten-Controls (oben rechts) ── */}
        {!isPreview && (
          <div className={`pointer-events-auto absolute top-2.5 right-2.5 z-20 flex flex-col gap-1.5 ${mapUi.scheme}`}>
            {onOpenSettings ? (
              <button
                type="button"
                title={t("map.settings")}
                aria-label={t("map.settings")}
                onClick={onOpenSettings}
                className={mapUi.mapControlBtn}
              >
                <Icon name="mapSettings" size={18} strokeWidth={1.75} />
              </button>
            ) : null}
            <button
              type="button"
              title={t("map.myLocation")}
              aria-label={t("map.myLocation")}
              aria-pressed={geolocateTracking}
              onClick={() => geolocateControlRef.current?.trigger()}
              className={`${mapUi.mapControlBtn}${geolocateTracking ? " ring-2 ring-blue-500 ring-offset-1" : ""}`}
            >
              <Icon name="myLocation" size={18} />
            </button>
          </div>
        )}

        {/* ── Betreiber-Overlay-Banner ────────────────────────────────── */}
        {!isPreview && activeOperator && (
          <div className="absolute top-[3.25rem] z-20 left-[calc(var(--pm-sidebar-toggle-inset,0px)+0.5rem)] flex items-center gap-2 rounded-lg border border-neutral-200 bg-white/95 px-3 py-2 text-sm text-neutral-800 shadow-md dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-200 max-w-[min(calc(100%-var(--pm-sidebar-toggle-inset,0px)-5.5rem),22rem)]">
            <span className="shrink-0 text-neutral-500 dark:text-neutral-400">
              <Icon name="user" size={14} />
            </span>
            <span className="flex-1 truncate font-medium">{activeOperator.firmenname}</span>
            {operatorPlantsLoading && (
              <span className="shrink-0 animate-spin text-[10px]">○</span>
            )}
            {operatorPlantsCapped && !operatorPlantsLoading && (
              <span className="shrink-0 text-[10px] opacity-70" title={t("map.operatorOverlayMaxHint")}>{t("map.operatorOverlayCapped")}</span>
            )}
            <button
              type="button"
              aria-label={t("map.operatorOverlayRemove")}
              className="shrink-0 rounded p-0.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              onClick={() => {
                setActiveOperator(null);
                const map = mapRef.current;
                if (map && map.getSource(OPERATOR_SOURCE_ID)) removeOperatorOverlay(map);
              }}
            >
              <Icon name="close" size={12} />
            </button>
          </div>
        )}

        {/* ── Selected feature detail panel ─────────────────────────────── */}
        {!isPreview && selected && selectedGridId ? (
          <div data-pgm-detail-panel className="absolute right-2 z-30 flex w-[min(100%-1rem,26rem)] flex-col gap-3 overflow-y-auto overscroll-contain top-[calc(0.5rem+var(--pm-map-search-height,2.375rem)+0.375rem)] max-h-[min(45vh,28rem)] sm:top-2 sm:max-h-[calc(100%-1rem)]"
            role="dialog" aria-label={t("map.mapDetails")}>
            {visibleSelectionStack.map((selection) => <GridSelectionDetailCard
              key={`${gridRelease?.release_id ?? ""}:${gridCanonicalId(selection.properties)}`}
              selection={selection} release={gridRelease} mapUi={mapUi} onClose={closeGridSelection}
              hidden={selection !== selected && !selection.locationConfirmed} onGeometryResolved={refineGridSelectionPosition} />)}
            {visibleSelectionCount < selectionStack.length && <button type="button"
              data-testid="map-grid-detail-show-more"
              className={`shrink-0 rounded-md px-3 py-2 text-xs font-medium ${mapUi.detailPanel} ${mapUi.detailClose}`}
              onClick={showMoreGridSelections}>
              {t("map.showMore", { count: Math.min(SELECTION_DETAIL_PAGE_SIZE, selectionStack.length - visibleSelectionCount) })}
            </button>}
          </div>
        ) : !isPreview && !selected && hoveredPlant ? (
          <MapClusterPopup
            compact
            properties={hoveredPlant.properties}
            lngLat={hoveredPlant.lngLat}
            isCluster={isClusterId(String(hoveredPlant.properties.id ?? ""))}
            firestoreDetail={null}
            firestoreClusterRows={null}
            firestoreLoading={false}
            firestoreErr={null}
            firestoreClusterTruncated={false}
            hasFirebaseConfig={hasFirebaseConfig}
            onClose={() => setHoveredPlant(null)}
          />
        ) : !isPreview && selected && showMastrRegisterSection ? (
          <MapClusterPopup
            properties={displayProperties ?? selected.properties}
            lngLat={selected.lngLat}
            isCluster={isClusterId(String(selected.properties.id ?? ""))}
            firestoreDetail={firestoreDetail}
            firestoreClusterRows={firestoreClusterRows}
            firestoreLoading={firestoreLoading}
            firestoreErr={firestoreErr}
            firestoreClusterTruncated={firestoreClusterTruncated}
            hasFirebaseConfig={hasFirebaseConfig}
            onClose={() => setSelected(null)}
            renderUnitDetail={
              showEntsoeSection
                ? (unit) => {
                    const clusterMode = isClusterId(String(selected.properties.id ?? ""));
                    const unitKey = clusterMode ? unit.unitId : ENTSOE_SINGLE_KEY;
                    const plantLabel =
                      entsoeOutageTargets.find((t) => t.key === unitKey)?.plantName?.trim() ||
                      unit.name ||
                      unit.unitId;
                    return (
                      <div className={`px-3.5 pb-2 ${mapUi.detailBorder}`}>
                        <UnitGenerationOutagesBlock
                          plantLabel={plantLabel}
                          entsoeState={entsoeUnits[unitKey]}
                          outageEvents={generationOutageEvents}
                          outageLoading={generationOutagesLoading}
                          outageErr={generationOutagesErr}
                          t={t}
                        />
                        <UnitEntsoeBlock
                          unitKey={unitKey}
                          state={entsoeUnits[unitKey]}
                          indexLoading={entsoeIndexLoading}
                          indexErr={entsoeIndexErr}
                          onPickEic={pickEntsoeEic}
                          t={t}
                        />
                      </div>
                    );
                  }
                : undefined
            }
            extraSections={
              <>
                <PlantPageLinks
                  lngLat={selected.lngLat}
                  name={String((displayProperties ?? selected.properties).name ?? "")}
                  className="mx-3.5"
                />
                <div className="px-3.5 pt-2">
                  <OsmPlantPhotoBlock
                    properties={displayProperties ?? selected.properties}
                    mapUi={mapUi}
                  />
                </div>
                {showPypsaLinkedSection ? (
                <div className={`border-t px-3.5 py-2.5 ${mapUi.detailBorder}`}>
                  <p className={`text-[10px] font-medium uppercase tracking-wide ${mapUi.detailMuted}`}>
                    {t("map.pypsaTitle")}
                  </p>
                  {linkedPypsaLoading ? (
                    <p className={`mt-1 animate-pulse text-[11px] ${mapUi.detailMuted}`}>{t("map.pypsaLoadingLinked")}</p>
                  ) : null}
                  {!linkedPypsaLoading && linkedPypsaDetail ? (
                    <div className="mt-2 rounded-md border border-neutral-200/90 bg-neutral-50/80 p-2 pgm-dark:border-[var(--border-default)] pgm-dark:bg-[var(--bg-surface-muted)]">
                      <PypsaDetailPropertyDl
                        data={linkedPypsaDetail}
                        previewKeys={PYPSA_DETAIL_PREVIEW_KEYS}
                        t={t}
                      />
                      <p className={`mt-2 text-[10px] ${mapUi.detailMuted}`}>
                        {t("map.pypsaSource")}{" "}
                        <a
                          href="https://github.com/PyPSA/powerplantmatching"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-neutral-700 pgm-dark:hover:text-[var(--fg-muted)]"
                        >
                          powerplantmatching
                        </a>{" "}
                        (CC BY 4.0)
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
              </>
            }
          />
        ) : !isPreview && selected ? (
          <div
            className={[
              `absolute right-2 z-30 w-[min(100%-1rem,26rem)] overflow-y-auto p-3 text-xs top-[calc(0.5rem+var(--pm-map-search-height,2.375rem)+0.375rem)] max-h-[min(45vh,28rem)] sm:top-2 sm:max-h-[min(calc(100%-1rem),36rem)] ${mapUi.detailPanel}`,
              GEN_LAYER_IDS.has(selected.layerId) ||
              WORLD_GEN_LAYER_IDS.has(normalizeMapLayerId(selected.layerId))
                ? "border-l-[5px] border-l-neutral-800 pgm-dark:border-l-[var(--fg-muted)]"
                : "",
            ].join(" ")}
            role="dialog"
            data-pgm-detail-panel
            aria-label={t("map.mapDetails")}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-200 pb-2 pgm-dark:border-[var(--border-default)]">
              <div>
                <p className="font-semibold text-sm text-neutral-800 pgm-dark:text-[var(--fg-strong)] leading-snug">{panelHeading}</p>
                {panelHeading !== layerTitle ? (
                  <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5">{layerTitle}</p>
                ) : null}
                <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-0.5 font-mono break-all">
                  {selected.lngLat[1].toFixed(5)}, {selected.lngLat[0].toFixed(5)}
                </p>
              </div>
              <button
                type="button"
                className={`shrink-0 rounded px-2 py-0.5 ${mapUi.detailClose}`}
                onClick={() => setSelected(null)}
                aria-label={t("common.close")}
              >
                <Icon name="close" size={14} />
              </button>
            </div>

            {!selectedGridId && <OsmPlantPhotoBlock properties={displayProperties ?? selected.properties} mapUi={mapUi} />}

            {!selectedGridId && <div className="mt-2 space-y-1">
              <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
                {t("map.mapProperties")}
              </p>
              <DetailPropertyDl
                data={displayProperties ?? selected.properties}
                source="tile"
                t={t}
                previewKeys={
                  isGeneratorLayerId(selected.layerId)
                    ? TILE_DETAIL_PREVIEW_KEYS
                    : LINE_LAYER_META.some((l) => l.id === selected.layerId) ||
                        WORLD_LINE_LAYER_META.some((l) => l.id === selected.layerId)
                      ? OSM_LINE_TILE_PREVIEW_KEYS
                      : PT_LAYER_IDS.includes(selected.layerId)
                        ? OSM_INFRA_TILE_PREVIEW_KEYS
                        : undefined
                }
              />
            </div>}

            {GEN_LAYER_IDS.has(selected.layerId) && showPypsaPrimarySection ? (
              <div className="mt-3 border-t border-neutral-200 pt-2 pgm-dark:border-[var(--border-default)]">
                <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
                  {t("map.pypsaTitle")}
                </p>
                {!hasFirebaseConfig && (
                  <p className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] mt-1">
                    {t("map.pypsaNotConfigured")}
                  </p>
                )}
                {hasFirebaseConfig && firestoreLoading && (
                  <p className="text-neutral-600 pgm-dark:text-[var(--fg-muted)] mt-1 animate-pulse">{t("map.pypsaLoading")}</p>
                )}
                {firestoreErr && (
                  <p className="text-red-600 pgm-dark:text-red-400 mt-1">{firestoreErr}</p>
                )}
                {!firestoreLoading && !firestoreErr && firestoreDetail && (
                  <div className="mt-2 rounded-md border border-neutral-200/90 bg-neutral-50/80 p-2 pgm-dark:border-[var(--border-default)] pgm-dark:bg-[var(--bg-surface-muted)]">
                    <PypsaDetailPropertyDl
                      data={firestoreDetail}
                      previewKeys={PYPSA_DETAIL_PREVIEW_KEYS}
                      t={t}
                    />
                    <p className="text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)] mt-2">
                      {t("map.pypsaSource")}{" "}
                      <a
                        href="https://github.com/PyPSA/powerplantmatching"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-neutral-700 pgm-dark:hover:text-[var(--fg-muted)]"
                      >
                        powerplantmatching
                      </a>{" "}
                      (CC BY 4.0)
                    </p>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ── Error overlay ─────────────────────────────────────────────── */}
        {err && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-neutral-50/95 pgm-dark:bg-[color-mix(in_srgb,var(--bg-surface)_90%,transparent)] text-sm text-neutral-700 pgm-dark:text-[var(--fg-default)] text-center max-w-prose">
            {err}
          </div>
        )}

        {/* ── Loading status ────────────────────────────────────────────── */}
        {ready && !err && !mapFatal && (loadingParts.length > 0 || loadingIssues.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={`pointer-events-none absolute top-14 z-20 flex max-w-[min(calc(100%-var(--pm-sidebar-toggle-inset,0px)-5.5rem),22rem)] items-start gap-2 rounded-md border px-3 py-2 text-xs shadow-sm left-[calc(var(--pm-sidebar-toggle-inset,0px)+0.5rem)] ${mapUi.detailPanel}`}
          >
            {loadingParts.length > 0
              ? <span aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current/20 border-t-current motion-reduce:animate-none" />
              : <Icon name="warning" size={15} className="mt-0.5 shrink-0 text-amber-600 pgm-dark:text-amber-400" />}
            <div className="min-w-0">
              {loadingParts.length > 0 && <>
                <p className="font-semibold">{t("common.loading")}</p>
                <p className={`mt-0.5 break-words ${mapUi.detailMuted}`}>{loadingParts.join(" · ")}</p>
              </>}
              {loadingIssues.map((issue) => <p key={issue} className={`${loadingParts.length > 0 ? "mt-1 " : ""}break-words text-amber-700 pgm-dark:text-amber-400`}>{issue}</p>)}
            </div>
          </div>
        )}
        {!err && !ready && !mapFatal && !gridReleasePending && (
          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-neutral-50/88 pgm-dark:bg-[color-mix(in_srgb,var(--bg-surface)_88%,transparent)] px-6 backdrop-blur-[2px]">
            <div className="w-full max-w-xs space-y-3">
              <span aria-hidden="true" className="mx-auto block h-7 w-7 animate-spin rounded-full border-[3px] border-neutral-300 border-t-neutral-800 pgm-dark:border-neutral-600 pgm-dark:border-t-neutral-100 motion-reduce:animate-none" />
              <p className="text-center text-sm font-medium text-neutral-700 pgm-dark:text-[var(--fg-default)]">{loadLabel || t("map.loadingBasemap")}</p>
              <p className="text-center text-[11px] text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">
                {t("map.loadingFirstVisitHint")}
              </p>
            </div>
          </div>
        )}

        {/* ── Legende ───────────────────────────────────────────────────── */}
        {/* Hidden while a detail panel is open: both sit on the right edge and would overlap. */}
        {ready && !err && !selected && <MapLegend visualStyles={legendVisualStyles} theme={mapUiTheme} />}

        {/* ── Attribution ───────────────────────────────────────────────── */}
        <p className={`absolute bottom-2 left-2 z-20 text-[10px] max-w-[90%] pointer-events-none ${mapUi.attribution}`}>
          <span id={legendId} className="sr-only">{t("map.attributionSrOnly")}</span>{" "}
          {t("map.attributionBasemap")}{" "}
          {mapStyleId === "positron" || mapStyleId === "dark" || mapStyleId === "voyager"
            ? t("map.attributionCartoOsm")
            : mapStyleId === "hybrid"
              ? t("map.attributionHybrid")
              : t("map.attributionSatellite")}
          {" · "}
          {UNIFIED_GRID ? <a href={`${getGridDataBaseUrl()}/sources.json${gridRelease ? `?release=${encodeURIComponent(gridRelease.release_id)}` : ""}`} target="_blank" rel="noopener noreferrer" className={`underline pointer-events-auto ${mapUi.attributionLink}`}>
            {operationText("copy_346f21569060", undefined, locale)}
          </a> : t("map.attributionPower")}
          {tyndpOverlayOn ? (
            <>
              {" · "}{t("map.attributionTyndp")}{" "}
              <a
                href="https://tyndp2024.entsoe.eu/projects-map"
                target="_blank"
                rel="noopener noreferrer"
                className={`underline pointer-events-auto ${mapUi.attributionLink}`}
              >
                {t("map.attributionTyndpLink")}
              </a>
            </>
          ) : null}
          {netzausbauOverlayOn ? (
            <>
              {" · "}{t("map.attributionNetzausbau")}{" "}
              <a
                href="https://www.netzausbau.de/Vorhaben/uebersicht/karte/karte.html"
                target="_blank"
                rel="noopener noreferrer"
                className={`underline pointer-events-auto ${mapUi.attributionLink}`}
              >
                {t("map.attributionNetzausbauLink")}
              </a>
            </>
          ) : null}
        </p>
      </div>

      {!full && (
        <div className="mt-3 space-y-1 text-xs text-neutral-500 dark:text-neutral-500">
          <p>{t("map.helpZoom")}</p>
          <p>
            <strong className="font-medium text-neutral-600 dark:text-neutral-400">{t("map.helpClick")}</strong>{" "}
            {t("map.helpClickDetail")}
          </p>
        </div>
      )}
    </div>
  );
}
