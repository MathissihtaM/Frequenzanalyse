"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { canUsePvOverview, loadPvOverview, PV_DETAIL_ZOOM } from "@/lib/thematic-maps/pv-overview";
import { PvDetailArchive } from "@/lib/thematic-maps/pv-detail-archive";
import { PMTiles } from "pmtiles";
import { basePmtilesProtocol } from "@/lib/base-pmtiles-protocol";
import { PublicPmtilesRangeSource } from "@/lib/public-pmtiles-range-source";

import { fetchMastrFirestoreDetail } from "@/lib/mastr-detail";
import { MapClusterPopup } from "@/figures/MapClusterPopup";
import { applyLocalizedBasemapLabels } from "@/lib/basemap-german-labels";
import { initialPgmWebMapStyleId, type PgmWebMapStyleId } from "@/figures/power-grid-config";
import { featureMetricValue, normalizeDisplayMode } from "@/lib/thematic-maps/feature-metric";
import {
  buildHexbinGeoJSON,
  dedupeSourceFeatures,
  filterHexFeaturesInGermanyBuffer,
  resolveHexRadiusPx,
  type HexPoint,
} from "@/lib/thematic-maps/hexbin-geojson";
import {
  isInsideThematicArea,
  passesWindLocationScope,
  withThematicSpatialFilter,
} from "@/lib/thematic-maps/germany-spatial-filter";
import {
  buildCircleColor,
  buildCircleRadius,
  buildCombinedFilter,
  buildHexFillColor,
} from "@/lib/thematic-maps/maplibre-expressions";
import type { ThematicMapConfig } from "@/lib/thematic-maps/types";
import { MASTR_ENERGY_TYPES } from "@/lib/thematic-maps/types";
import {
  getThematicAllPmtilesUrl,
  getThematicPmtilesUrl,
  thematicHexLayerId,
  thematicHexSourceId,
  thematicLayerId,
  thematicSourceId,
  thematicSourceLayerForEnergyType,
} from "@/lib/thematic-pmtiles-url";
import { ThematicLegend } from "@/components/thematic-maps/ThematicLegend";
import { ThematicMapLoadingOverlay } from "@/components/thematic-maps/ThematicMapLoadingOverlay";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { translate } from "@/lib/i18n/translate";
import { formatPowerDensityKwKm2 } from "@/lib/thematic-maps/legend-utils";
import { operatorPlantsToGeoJSON, operatorPlantsBbox, loadOperatorPlantsForQuery } from "@/lib/mastr-operator-plants";
import { gridPlantsToGeoJSON, gridPlantsBbox } from "@/lib/mastr-grid-plant-from-doc";
import { loadGridOperatorPlants } from "@/lib/mastr-grid-operator-plants";
import { normalizeHexbinDensityConfig } from "@/lib/thematic-maps/hexbin-density";
import { thematicPopupMetrics } from "@/lib/thematic-maps/popup-metrics";
import {
  deriveOperatorFilter,
  isAllEnergyType,
  normalizeThematicMapConfig,
} from "@/lib/thematic-maps/thematic-config-utils";

import "maplibre-gl/dist/maplibre-gl.css";

const MAP_STYLES: Record<PgmWebMapStyleId, string> = {
  positron: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  voyager: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  satellite: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  hybrid: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};

const EMPTY_HEX: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

let mastrAllAvailablePromise: Promise<boolean> | null = null;

function checkMastrAllPmtilesAvailable(): Promise<boolean> {
  if (mastrAllAvailablePromise) return mastrAllAvailablePromise;
  if (typeof window === "undefined") return Promise.resolve(false);
  const url = getThematicAllPmtilesUrl();
  mastrAllAvailablePromise = fetch(url, {
    method: "GET",
    headers: { Range: "bytes=0-0" },
  })
    .then((r) => r.ok || r.status === 206)
    .catch(() => false);
  return mastrAllAvailablePromise;
}

function resolveOperatorFilter(cfg: ThematicMapConfig) {
  return deriveOperatorFilter(cfg);
}

type Props = {
  config: ThematicMapConfig;
  className?: string;
  title?: string;
  customizeHref?: string;
  /** Overlay bis Basemap + PMTiles-Daten bereit sind (nur initialer Ladevorgang). */
  showLoadingOverlay?: boolean;
};

function waitForThematicDataReady(
  map: maplibregl.Map,
  cfg: ThematicMapConfig,
  token: number,
  isCurrent: (activeToken: number) => boolean,
  onReady: () => void,
): () => void {
  const sid = thematicSourceId(cfg.energyType);
  // MapLibre reaches idle once visible source tiles and pending layer updates settle.
  // An empty filter result is ready too.
  const onIdle = () => {
    const sourceId = map.getSource(sid) ? sid : thematicHexSourceId(cfg.energyType);
    if (!isCurrent(token) || !map.getSource(sourceId) || !map.isSourceLoaded(sourceId) || !map.loaded()) return;
    map.off("idle", onIdle);
    onReady();
  };
  map.on("idle", onIdle);
  return () => { map.off("idle", onIdle); };
}

function removeThematicLayers(map: maplibregl.Map, energyType: ThematicMapConfig["energyType"], keepSource?: string) {
  const pointId = thematicLayerId(energyType);
  const hexId = thematicHexLayerId(energyType);
  const hexOutlineId = `${hexId}-outline`;
  if (map.getLayer(hexOutlineId)) map.removeLayer(hexOutlineId);
  if (map.getLayer(hexId)) map.removeLayer(hexId);
  if (map.getLayer(pointId)) map.removeLayer(pointId);
  const hexSid = thematicHexSourceId(energyType);
  if (map.getSource(hexSid)) map.removeSource(hexSid);
  const sid = thematicSourceId(energyType);
  if (sid !== keepSource && map.getSource(sid)) map.removeSource(sid);
}

/** Alle Erzeugungsarten entfernen — nötig beim Wechsel wind → pv etc. */
function removeAllThematicLayers(map: maplibregl.Map, keepSource?: string) {
  for (const energyType of [...MASTR_ENERGY_TYPES, "all" as const]) {
    removeThematicLayers(map, energyType, keepSource);
  }
}

function addHexLayers(map: maplibregl.Map, cfg: ThematicMapConfig, data: GeoJSON.FeatureCollection) {
  const hexSid = thematicHexSourceId(cfg.energyType);
  const hexLid = thematicHexLayerId(cfg.energyType);
  map.addSource(hexSid, { type: "geojson", data });
  map.addLayer({
    id: hexLid,
    type: "fill",
    minzoom: 4,
    source: hexSid,
    paint: {
      "fill-color": buildHexFillColor(cfg),
      "fill-opacity": 0.82,
    },
  });
  map.addLayer({
    id: `${hexLid}-outline`,
    type: "line",
    minzoom: 4,
    source: hexSid,
    paint: {
      "line-color": "rgba(255,255,255,0.35)",
      "line-width": 0.6,
    },
  });
}

function updateHexbinGeoJSON(map: maplibregl.Map, cfg: ThematicMapConfig): number {
  const vectorSid = thematicSourceId(cfg.energyType);
  const hexSid = thematicHexSourceId(cfg.energyType);
  const hexSource = map.getSource(hexSid) as maplibregl.GeoJSONSource | undefined;
  if (!hexSource || !map.getSource(vectorSid)) return 0;

  // PV hexagons apply the indexed geographic mask below. Running MapLibre's
  // polygon expression for every point as well makes zoom updates block the UI.
  const filter = canUsePvOverview(cfg) ? buildCombinedFilter(cfg) : withThematicSpatialFilter(buildCombinedFilter(cfg), cfg);
  const sourceLayer = thematicSourceLayerForEnergyType(cfg.energyType);
  // Alle Punkte aus geladenen Vektorkacheln — nicht nur „gerenderte“ (opacity 0).
  const raw = map.querySourceFeatures(vectorSid, {
    sourceLayer,
    ...(filter ? { filter } : {}),
  });
  const features = dedupeSourceFeatures(raw);
  const channel = cfg.color;
  const bounds = map.getBounds();

  const points: HexPoint[] = [];
  for (const f of features) {
    if (f.geometry.type !== "Point") continue;
    const [lng, lat] = f.geometry.coordinates as [number, number];
    if (!bounds.contains([lng, lat])) continue;
    const props = (f.properties ?? {}) as Record<string, unknown>;
    if (!isInsideThematicArea(lng, lat, cfg, props)) continue;
    if (!passesWindLocationScope(props, cfg.windLocationScope ?? "both", cfg.energyType)) continue;
    const value = channel ? featureMetricValue(props, channel) : 1;
    if (value == null) continue;
    const p = map.project([lng, lat]);
    points.push({ x: p.x, y: p.y, value });
  }

  const radius = resolveHexRadiusPx(cfg.hexRadiusPx, map.getZoom());
  const geo = buildHexbinGeoJSON(map, points, radius);
  const filtered = filterHexFeaturesInGermanyBuffer(geo, cfg);
  hexSource.setData(filtered);
  return filtered.features.length;
}

const OPERATOR_GEOJSON_SOURCE = "thematic-operator-geojson";
const OPERATOR_GEOJSON_LAYER = "thematic-operator-points";

export function ThematicMap({
  config,
  className,
  title,
  customizeHref,
  showLoadingOverlay = true,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const localeRef = useRef(locale);
  const normalizedConfig = useMemo(
    () => normalizeHexbinDensityConfig(normalizeThematicMapConfig(config)),
    [config],
  );
  const runtimeConfig = normalizedConfig;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const appliedConfigRef = useRef<{ map: maplibregl.Map; config: ThematicMapConfig } | null>(null);
  const configRef = useRef(runtimeConfig);
  useEffect(() => { configRef.current = runtimeConfig; }, [runtimeConfig]);
  const dataReadyTokenRef = useRef(0);
  const initialLoadDoneRef = useRef(false);
  const waitCleanupRef = useRef<(() => void) | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState<Record<string, unknown> | null>(null);
  const [selectedProps, setSelectedProps] = useState<Record<string, unknown> | null>(null);
  const [selectedLngLat, setSelectedLngLat] = useState<[number, number] | null>(null);
  const [hexSelection, setHexSelection] = useState<{ value: number; count: number } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [compact, setCompact] = useState(true);
  const pinnedRef = useRef(false);
  const interactionKeyRef = useRef<string | null>(null);
  const detailRequestRef = useRef(0);
  const clearSelection = useCallback(() => {
    pinnedRef.current = false;
    interactionKeyRef.current = null;
    detailRequestRef.current += 1;
    setSelectedDetail(null);
    setSelectedProps(null);
    setSelectedLngLat(null);
    setHexSelection(null);
    setDetailLoading(false);
  }, []);
  const [mapReady, setMapReady] = useState(false);
  const [dataReady, setDataReady] = useState(!showLoadingOverlay);
  const [operatorLoading, setOperatorLoading] = useState(false);
  const legendId = useId();

  useEffect(() => {
    localeRef.current = locale;
    const map = mapRef.current;
    if (mapReady && map && map.isStyleLoaded()) applyLocalizedBasemapLabels(map, locale);
  }, [locale, mapReady]);

  const pvOverview = useRef<GeoJSON.FeatureCollection | null>(null);
  const warmController = useRef<AbortController | null>(null);

  const markDataReady = useCallback(() => {
    initialLoadDoneRef.current = true;
    setDataReady(true);
  }, []);

  const waitForInitialData = useCallback(
    (map: maplibregl.Map, cfg: ThematicMapConfig) => {
      if (!showLoadingOverlay || initialLoadDoneRef.current) return;
      waitCleanupRef.current?.();
      const token = ++dataReadyTokenRef.current;
      waitCleanupRef.current = waitForThematicDataReady(
        map,
        cfg,
        token,
        (active) => active === token,
        () => {
          if (dataReadyTokenRef.current === token && mapRef.current === map) markDataReady();
        },
      );
    },
    [markDataReady, showLoadingOverlay],
  );

  const operatorLoadTokenRef = useRef(0);

  const removeOperatorLayer = useCallback((map: maplibregl.Map) => {
    // Reihenfolge: Layer vor Source entfernen
    if (map.getLayer(OPERATOR_GEOJSON_LAYER)) map.removeLayer(OPERATOR_GEOJSON_LAYER);
    if (map.getSource(OPERATOR_GEOJSON_SOURCE)) map.removeSource(OPERATOR_GEOJSON_SOURCE);
  }, []);

  const applyOperatorLayer = useCallback(
    (map: maplibregl.Map, cfg: ThematicMapConfig) => {
      removeAllThematicLayers(map);
      removeOperatorLayer(map);

      map.addSource(OPERATOR_GEOJSON_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: OPERATOR_GEOJSON_LAYER,
        type: "circle",
        source: OPERATOR_GEOJSON_SOURCE,
        paint: {
          "circle-color": buildCircleColor(cfg),
          "circle-radius": buildCircleRadius(cfg),
          "circle-opacity": 0.85,
          "circle-stroke-width": 0.5,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-opacity": 0.4,
        },
      });

      const opFilter = resolveOperatorFilter(cfg);
      if (!opFilter) {
        markDataReady();
        return;
      }
      const token = ++operatorLoadTokenRef.current;
      setOperatorLoading(true);
      const loader: Promise<{
        geojson: GeoJSON.FeatureCollection;
        bbox: [number, number, number, number] | null;
        capped: boolean;
      }> =
        opFilter.kind === "netzbetreiber"
          ? loadGridOperatorPlants(opFilter.query).then(({ points, capped }) => ({
              geojson: gridPlantsToGeoJSON(points),
              bbox: gridPlantsBbox(points),
              capped,
            }))
          : loadOperatorPlantsForQuery(opFilter.query).then(({ points, capped }) => ({
              geojson: operatorPlantsToGeoJSON(points),
              bbox: operatorPlantsBbox(points),
              capped,
            }));

      loader
        .then(({ geojson, bbox }) => {
          if (token !== operatorLoadTokenRef.current) return;
          const src = map.getSource(OPERATOR_GEOJSON_SOURCE) as maplibregl.GeoJSONSource | undefined;
          if (!src) return;
          src.setData(geojson);
          if (bbox) {
            map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], {
              padding: 60,
              maxZoom: 12,
              duration: 600,
            });
          }
          markDataReady();
        })
        .catch(() => {
          if (token === operatorLoadTokenRef.current) markDataReady();
        })
        .finally(() => {
          if (token === operatorLoadTokenRef.current) setOperatorLoading(false);
        });
    },
    [markDataReady, removeOperatorLayer],
  );

  const applyVectorLayer = useCallback((map: maplibregl.Map, cfg: ThematicMapConfig, overview?: GeoJSON.FeatureCollection) => {
    const sid = thematicSourceId(cfg.energyType);
    const url = getThematicPmtilesUrl(cfg.energyType);
    const sourceLayer = thematicSourceLayerForEnergyType(cfg.energyType);
    const filter = canUsePvOverview(cfg) ? buildCombinedFilter(cfg) : withThematicSpatialFilter(buildCombinedFilter(cfg), cfg);
    const mode = normalizeDisplayMode(cfg.displayMode);

    removeAllThematicLayers(map, sid);
    removeOperatorLayer(map);

    if (!map.getSource(sid)) {
      const protocol = basePmtilesProtocol();
      if (!protocol.get(url)) {
        const source = new PublicPmtilesRangeSource(url);
        protocol.add(cfg.energyType === "pv" ? new PvDetailArchive(source) : new PMTiles(source));
      }
      map.addSource(sid, { type: "vector", url: `pmtiles://${url}` });
    }

    if (mode === "hexbin") {
      const pointLid = thematicLayerId(cfg.energyType);
      // Unsichtbare Punkte — Filter + queryRenderedFeatures für Hex-Aggregation
      map.addLayer({
        id: pointLid,
        type: "circle",
        source: sid,
        "source-layer": sourceLayer,
        minzoom: overview ? PV_DETAIL_ZOOM : 4,
        ...(filter ? { filter } : {}),
        paint: {
          "circle-radius": 1,
          "circle-opacity": 0,
        },
      });
      addHexLayers(map, cfg, overview ?? EMPTY_HEX);
      if (!overview) updateHexbinGeoJSON(map, cfg);
    } else {
      map.addLayer({
        id: thematicLayerId(cfg.energyType),
        type: "circle",
        source: sid,
        "source-layer": sourceLayer,
        minzoom: 4,
        ...(filter ? { filter } : {}),
        paint: {
          "circle-color": buildCircleColor(cfg),
          "circle-radius": buildCircleRadius(cfg),
          "circle-opacity": 0.85,
          "circle-stroke-width": 0.5,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-opacity": 0.4,
        },
      });
    }
  }, [removeOperatorLayer]);

  const overviewRequest = useRef<ReturnType<typeof loadPvOverview> | null>(null);
  const applyThematicLayer = useCallback((map: maplibregl.Map, cfg: ThematicMapConfig) => {
    const token = ++operatorLoadTokenRef.current;
    warmController.current?.abort();
    warmController.current = null;
    pvOverview.current = null;
    setOperatorLoading(false);
    if (map.getZoom() < PV_DETAIL_ZOOM && canUsePvOverview(cfg)) {
      overviewRequest.current ??= loadPvOverview();
      void overviewRequest.current.then(data => {
        if (token !== operatorLoadTokenRef.current || mapRef.current !== map) return;
        pvOverview.current = data;
        applyVectorLayer(map, cfg, data ?? undefined);
      });
      return;
    }
    if (!isAllEnergyType(cfg.energyType) || !deriveOperatorFilter(cfg)) {
      applyVectorLayer(map, cfg);
      return;
    }
    // Only operator maps need a fallback. Resolve availability before starting
    // the Firestore query, and discard the result if the editor moved on.
    void checkMastrAllPmtilesAvailable().then(available => {
      if (token !== operatorLoadTokenRef.current || map !== mapRef.current) return;
      if (available) applyVectorLayer(map, cfg);
      else applyOperatorLayer(map, cfg);
    }).catch(error => {
      if (token !== operatorLoadTokenRef.current || map !== mapRef.current) return;
      setLoadError(error instanceof Error ? error.message : String(error));
      markDataReady();
    });
  }, [applyOperatorLayer, applyVectorLayer, markDataReady, removeOperatorLayer]);

  useEffect(() => {
    if (!containerRef.current) return;

    const styleId = initialPgmWebMapStyleId();
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES[styleId] || MAP_STYLES.positron,
      center: [10.45, 51.16],
      zoom: 5.5,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    mapRef.current = map;

    let hexFrame: number | undefined;
    const refreshHex = () => {
      const cfg = configRef.current;
      if (normalizeDisplayMode(cfg.displayMode) !== "hexbin") return;
      const hexSid = thematicHexSourceId(cfg.energyType);
      if (!map.getSource(hexSid)) return;
      if (hexFrame !== undefined) return;
      hexFrame = requestAnimationFrame(() => {
        hexFrame = undefined;
        const current = configRef.current;
        if (normalizeDisplayMode(current.displayMode) !== "hexbin") return;
        // Keep the last complete hexagons on screen throughout the gesture and tile load.
        if (pvOverview.current && (map.getZoom() < PV_DETAIL_ZOOM || map.isMoving() ||
            !map.getSource(thematicSourceId(current.energyType)) || !map.isSourceLoaded(thematicSourceId(current.energyType)))) return;
        updateHexbinGeoJSON(map, current);
      });
    };

    map.on("style.load", () => {
      try {
        // Start the archive while the basemap downloads its first visible tiles.
        applyLocalizedBasemapLabels(map, localeRef.current);
        const cfg = configRef.current;
        applyThematicLayer(map, cfg);
        appliedConfigRef.current = { map, config: cfg };
        setMapReady(true);
        setLoadError(null);
        waitForInitialData(map, configRef.current);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : String(e));
        markDataReady();
      }
    });

    map.on("error", (e) => {
      setLoadError(e.error?.message ?? translate("thematicMaps.loadFailed", localeRef.current));
      markDataReady();
    });

    // Start the first detail viewport as a zoom gesture approaches the detail threshold.
    let previousZoom = map.getZoom();
    map.on("zoom", () => {
      const zoom = map.getZoom();
      const zoomingIn = zoom > previousZoom;
      previousZoom = zoom;
      if (!zoomingIn || !pvOverview.current || warmController.current || zoom < PV_DETAIL_ZOOM - 0.25 || zoom >= PV_DETAIL_ZOOM) return;
      const archive = basePmtilesProtocol().get(getThematicPmtilesUrl(configRef.current.energyType));
      if (archive instanceof PvDetailArchive) {
        const controller = new AbortController();
        warmController.current = controller;
        void archive.warm(map.getBounds(), controller.signal).catch(() => {});
      }
    });
    let overviewZoom = map.getZoom() < PV_DETAIL_ZOOM;
    map.on("zoomend", () => {
      const next = map.getZoom() < PV_DETAIL_ZOOM;
      if (next === overviewZoom) return;
      overviewZoom = next;
      const cfg = configRef.current;
      if (!pvOverview.current) return;
      clearSelection();
      if (next) {
        const source = map.getSource(thematicHexSourceId(cfg.energyType)) as maplibregl.GeoJSONSource | undefined;
        source?.setData(pvOverview.current);
      }
    });
    map.on("moveend", refreshHex);

    map.on("sourcedata", (e) => {
      if (e.sourceId === thematicSourceId(configRef.current.energyType) && e.isSourceLoaded) {
        refreshHex();
      }
    });

    const inspectFeature = (e: maplibregl.MapMouseEvent, clicked: boolean) => {
      if (!clicked && (pinnedRef.current || map.isMoving())) return;
      const cfg = configRef.current;
      const operatorLayer = map.getLayer(OPERATOR_GEOJSON_LAYER);
      const hexMode = !operatorLayer && normalizeDisplayMode(cfg.displayMode) === "hexbin";
      const layerId = operatorLayer ? OPERATOR_GEOJSON_LAYER
        : hexMode ? thematicHexLayerId(cfg.energyType) : thematicLayerId(cfg.energyType);
      const hit = map.getLayer(layerId)
        ? map.queryRenderedFeatures(e.point, { layers: [layerId] })[0] : undefined;
      map.getCanvas().style.cursor = hit ? "pointer" : "";
      if (!hit?.properties) {
        if (clicked || !pinnedRef.current) clearSelection();
        return;
      }
      const props = hit.properties as Record<string, unknown>;
      const key = `${layerId}:${hit.id ?? props.id ?? JSON.stringify(hit.geometry)}`;
      if (!clicked && interactionKeyRef.current === key) return;
      pinnedRef.current = clicked;
      interactionKeyRef.current = key;
      const request = ++detailRequestRef.current;
      setCompact(!clicked);
      setSelectedDetail(null);
      setDetailLoading(false);
      if (hexMode) {
        setSelectedProps(null);
        setSelectedLngLat(null);
        setHexSelection({ value: Number(props.value), count: Number(props.count) });
        return;
      }
      setHexSelection(null);
      setSelectedProps(props);
      const coordinates = hit.geometry.type === "Point" ? hit.geometry.coordinates : null;
      setSelectedLngLat(coordinates ? [coordinates[0], coordinates[1]] : [e.lngLat.lng, e.lngLat.lat]);
      if (!clicked) return;
      const unitId = String(props.id ?? "");
      const energyType = String(props.energy_type ?? cfg.energyType);
      setDetailLoading(true);
      fetchMastrFirestoreDetail(energyType, unitId)
        .then((detail) => {
          if (request === detailRequestRef.current) setSelectedDetail(detail ?? props);
        })
        .catch(() => {
          if (request === detailRequestRef.current) setSelectedDetail(props);
        })
        .finally(() => {
          if (request === detailRequestRef.current) setDetailLoading(false);
        });
    };
    const clearHover = () => {
      map.getCanvas().style.cursor = "";
      if (!pinnedRef.current) clearSelection();
    };
    map.on("click", (e) => inspectFeature(e, true));
    map.on("mousemove", (e) => inspectFeature(e, false));
    map.on("mouseout", clearHover);
    map.on("movestart", clearHover);

    return () => {
      if (hexFrame !== undefined) cancelAnimationFrame(hexFrame);
      clearSelection();
      operatorLoadTokenRef.current += 1;
      waitCleanupRef.current?.();
      waitCleanupRef.current = null;
      warmController.current?.abort();
      pvOverview.current = null;
      map.remove();
      mapRef.current = null;
      appliedConfigRef.current = null;
      setMapReady(false);
      setOperatorLoading(false);
      initialLoadDoneRef.current = false;
      dataReadyTokenRef.current += 1;
      setDataReady(!showLoadingOverlay);
    };
  }, [applyThematicLayer, clearSelection, markDataReady, showLoadingOverlay, waitForInitialData]);

  useEffect(() => {
    const map = mapRef.current;
    const applied = appliedConfigRef.current;
    // The load handler applies the first configuration. Internal UI updates
    // must not replace its data sources or restart operator requests.
    if (!map || !mapReady || applied?.map !== map || applied.config === runtimeConfig) return;
    try {
      applyThematicLayer(map, runtimeConfig);
      appliedConfigRef.current = { map, config: runtimeConfig };
      waitForInitialData(map, runtimeConfig);
      clearSelection();
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [applyThematicLayer, clearSelection, mapReady, runtimeConfig, waitForInitialData]);

  const hasFirebaseConfig = Boolean(
    typeof process !== "undefined" &&
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  );

  const showOverlay = showLoadingOverlay && (!dataReady || operatorLoading) && !loadError;

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${className ?? ""}`}>
      {showOverlay ? (
        <ThematicMapLoadingOverlay className="absolute inset-0 z-50" />
      ) : null}

      {title ? (
        <div className={`absolute left-3 top-3 rounded-md bg-white/90 px-3 py-1.5 text-sm font-medium shadow dark:bg-neutral-900/90 ${showOverlay ? "z-0 opacity-0" : "z-10"}`}>
          {title}
        </div>
      ) : null}

      <div ref={containerRef} className="min-h-[400px] flex-1" />

      {!showOverlay ? (
        <ThematicLegend
          id={legendId}
          config={runtimeConfig}
          open={legendOpen}
          onToggle={() => setLegendOpen((v) => !v)}
          customizeHref={customizeHref}
        />
      ) : null}

      {loadError ? (
        <div className="absolute inset-x-4 bottom-4 z-20 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {loadError}
        </div>
      ) : null}

      {hexSelection ? (
        <div className="absolute bottom-4 left-4 z-20 w-72 rounded-lg border border-neutral-200 bg-white/95 p-3 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-900/95">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-medium">{t("thematicMaps.hexCell")}</span>
            <button
              type="button"
              className="text-neutral-500 hover:text-neutral-800"
              onClick={clearSelection}
              aria-label={t("common.close")}
            >
              ×
            </button>
          </div>
          <dl className="space-y-1">
            <div className="flex justify-between gap-2">
              <dt className="text-neutral-500">{t("thematicMaps.plants")}</dt>
              <dd className="tabular-nums">{hexSelection.count}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-neutral-500">{t("thematicMaps.powerPerArea")}</dt>
              <dd className="tabular-nums">
                {formatPowerDensityKwKm2(hexSelection.value)}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      {selectedProps && selectedLngLat ? (
        <MapClusterPopup
          compact={compact}
          summaryMetrics={thematicPopupMetrics(runtimeConfig, selectedProps, selectedDetail, locale)}
          properties={selectedProps}
          lngLat={selectedLngLat}
          isCluster={false}
          firestoreDetail={selectedDetail}
          firestoreClusterRows={null}
          firestoreLoading={detailLoading}
          firestoreErr={null}
          firestoreClusterTruncated={false}
          hasFirebaseConfig={hasFirebaseConfig}
          onClose={clearSelection}
        />
      ) : null}
    </div>
  );
}
