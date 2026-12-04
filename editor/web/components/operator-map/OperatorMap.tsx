"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import maplibregl from "maplibre-gl";

import { formatInt, formatPowerKw } from "@/lib/i18n/format";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { MapClusterPopup } from "@/figures/MapClusterPopup";
import { ThematicMapLoadingOverlay } from "@/components/thematic-maps/ThematicMapLoadingOverlay";
import { pgmMapUiTheme, PGM_MAP_UI } from "@/figures/map-ui-theme";
import { applyLocalizedBasemapLabels, isVectorCartoBasemapStyle } from "@/lib/basemap-german-labels";
import {
  initialPgmWebMapStyleId,
  PGM_SETTINGS_CHANGED_EVENT,
  readGenRadiusScaleMode,
  readResolvedVisualStyles,
  type GenRadiusScaleMode,
  type PgmWebMapStyleId,
} from "@/figures/power-grid-config";
import {
  applyGeoJsonGenLayerPaint,
  installGeoJsonGenLayer,
  isMapStyleReady,
} from "@/lib/gen-circle-paint";
import { getFirebaseApp } from "@/lib/firebase";
import { fetchMastrFirestoreDetail } from "@/lib/mastr-detail";
import {
  loadOperatorPlantsForQuery,
  operatorPlantsBbox,
  operatorPlantsToGeoJSON,
  type OperatorPlantPoint,
} from "@/lib/mastr-operator-plants";

import "maplibre-gl/dist/maplibre-gl.css";
import "@/styles/map-popup.css";

const MAP_STYLES: Record<PgmWebMapStyleId, string> = {
  positron: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  voyager: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  satellite: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  hybrid: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};

const OPERATOR_MAP_SOURCE_ID = "operator-map-plants";
const OPERATOR_MAP_LAYER_ID = "operator-map-plants";

type MapSelection = {
  properties: Record<string, unknown>;
  lngLat: [number, number];
};

function fmtMw(kw: number): string {
  return formatPowerKw(kw);
}

type Props = {
  query: string;
  anlagenCount?: number;
  summeKw?: number;
};

export function OperatorMap({ query, anlagenCount, summeKw }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const localeRef = useRef(locale);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const plantsRef = useRef<OperatorPlantPoint[]>([]);
  const fitDoneRef = useRef(false);
  const genRadiusScaleModeRef = useRef<GenRadiusScaleMode>(readGenRadiusScaleMode());
  const visualStylesRef = useRef(readResolvedVisualStyles());

  const [mapStyleId] = useState<PgmWebMapStyleId>(() => initialPgmWebMapStyleId());
  const [genRadiusScaleMode, setGenRadiusScaleMode] = useState<GenRadiusScaleMode>(() => readGenRadiusScaleMode());
  const [visualStyles, setVisualStyles] = useState(() => readResolvedVisualStyles());
  genRadiusScaleModeRef.current = genRadiusScaleMode;
  visualStylesRef.current = visualStyles;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const [plantCount, setPlantCount] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [plantsLayerReady, setPlantsLayerReady] = useState(false);
  const [plantGeojson, setPlantGeojson] = useState<GeoJSON.FeatureCollection | null>(null);

  const [selected, setSelected] = useState<MapSelection | null>(null);
  const [firestoreDetail, setFirestoreDetail] = useState<Record<string, unknown> | null>(null);
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [firestoreErr, setFirestoreErr] = useState<string | null>(null);

  const hasFirebaseConfig = useMemo(
    () =>
      Boolean(
        typeof process !== "undefined" &&
          process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      ),
    [],
  );

  const mapUiTheme = pgmMapUiTheme(mapStyleId);
  const mapUi = PGM_MAP_UI[mapUiTheme];

  const syncPlantsLayer = (map: maplibregl.Map, geojson: GeoJSON.FeatureCollection) => {
    if (!isMapStyleReady(map)) return false;
    return installGeoJsonGenLayer(
      map,
      OPERATOR_MAP_SOURCE_ID,
      OPERATOR_MAP_LAYER_ID,
      geojson,
      genRadiusScaleModeRef.current,
      visualStylesRef.current,
    );
  };

  useEffect(() => {
    localeRef.current = locale;
    const map = mapRef.current;
    if (mapReady && map && isMapStyleReady(map)) applyLocalizedBasemapLabels(map, locale);
  }, [locale, mapReady]);

  useEffect(() => {
    const sync = () => {
      setGenRadiusScaleMode(readGenRadiusScaleMode());
      setVisualStyles(readResolvedVisualStyles());
    };
    window.addEventListener(PGM_SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(PGM_SETTINGS_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    applyGeoJsonGenLayerPaint(map, OPERATOR_MAP_LAYER_ID, genRadiusScaleMode, visualStyles);
  }, [genRadiusScaleMode, visualStyles, mapReady]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = new maplibregl.Map({
      container: el,
      style: MAP_STYLES[mapStyleId],
      center: [10.45, 51.16],
      zoom: 5.5,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    const resizeMap = () => {
      if (!mapRef.current) return;
      try {
        mapRef.current.resize();
      } catch {
        /* Map bereits entfernt */
      }
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resizeMap) : null;
    ro?.observe(el);

    const onMapClick = (e: maplibregl.MapMouseEvent) => {
      if (!isMapStyleReady(map) || !map.getLayer(OPERATOR_MAP_LAYER_ID)) return;
      const features = map.queryRenderedFeatures(e.point, { layers: [OPERATOR_MAP_LAYER_ID] });
      const f = features[0];
      if (!f || f.geometry.type !== "Point") return;
      setSelected({
        properties: { ...(f.properties as Record<string, unknown>) },
        lngLat: [e.lngLat.lng, e.lngLat.lat],
      });
    };

    const onMouseMove = (e: maplibregl.MapMouseEvent) => {
      if (!isMapStyleReady(map) || !map.getLayer(OPERATOR_MAP_LAYER_ID)) {
        map.getCanvas().style.cursor = "";
        return;
      }
      const features = map.queryRenderedFeatures(e.point, { layers: [OPERATOR_MAP_LAYER_ID] });
      map.getCanvas().style.cursor = features.length ? "pointer" : "";
    };

    map.on("click", onMapClick);
    map.on("mousemove", onMouseMove);

    const onStyleReady = () => {
      resizeMap();
      const geojson = plantGeojson;
      if (geojson) syncPlantsLayer(map, geojson);
    };

    map.on("style.load", () => {
      applyLocalizedBasemapLabels(map, localeRef.current);
    });

    map.on("load", () => {
      if (isVectorCartoBasemapStyle(mapStyleId)) {
        try {
          applyLocalizedBasemapLabels(map, localeRef.current);
        } catch {
          /* Basemap-Labels optional */
        }
      }
      onStyleReady();
      setMapReady(true);
    });

    return () => {
      setMapReady(false);
      ro?.disconnect();
      map.off("click", onMapClick);
      map.off("mousemove", onMouseMove);
      map.remove();
      mapRef.current = null;
    };
    // plantGeojson absichtlich nicht in deps — wird in separatem Effect nachgezogen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapStyleId]);

  useEffect(() => {
    if (!query.trim()) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelected(null);
    setPlantGeojson(null);
    setPlantCount(0);
    setPlantsLayerReady(false);
    plantsRef.current = [];
    fitDoneRef.current = false;

    loadOperatorPlantsForQuery(query)
      .then(({ points, capped: isCapped }) => {
        if (cancelled) return;
        setCapped(isCapped);
        setPlantCount(points.length);
        plantsRef.current = points;
        setPlantGeojson(operatorPlantsToGeoJSON(points));
        setLoading(false);
        if (points.length === 0) {
          setError(t("maps.operatorNoPlants", { query }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (process.env.NODE_ENV !== "production") {
            console.warn("[OperatorMap] load failed", err);
          }
          setError(t("maps.operatorLoadFailed"));
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [query, t]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !plantGeojson) return;

    const apply = () => {
      if (!mapRef.current || !plantGeojson) return;
      syncPlantsLayer(mapRef.current, plantGeojson);
      try {
        mapRef.current.resize();
      } catch {
        /* ignore */
      }
      if (!fitDoneRef.current && plantsRef.current.length > 0) {
        const bbox = operatorPlantsBbox(plantsRef.current);
        if (bbox) {
          fitDoneRef.current = true;
          mapRef.current.fitBounds(
            [[bbox[0], bbox[1]], [bbox[2], bbox[3]]],
            { padding: 60, maxZoom: 12, duration: 500 },
          );
        }
      }
      setPlantsLayerReady(true);
    };

    if (isMapStyleReady(map)) apply();
    else map.once("load", apply);
  }, [mapReady, plantGeojson]);

  useEffect(() => {
    if (!loading && plantCount === 0 && mapReady) {
      setPlantsLayerReady(true);
    }
  }, [loading, plantCount, mapReady]);

  const loadingLabel = loading
    ? t("maps.operatorLoadingPlants", { query })
    : !mapReady
      ? t("maps.operatorPreparingMap")
      : plantCount > 0 && !plantsLayerReady
        ? t("maps.operatorDrawingPlants")
        : t("common.mapLoading");

  const showLoadingOverlay =
    loading || !mapReady || (plantCount > 0 && !plantsLayerReady);

  useEffect(() => {
    if (!selected) {
      setFirestoreDetail(null);
      setFirestoreLoading(false);
      setFirestoreErr(null);
      return;
    }
    if (!hasFirebaseConfig || !getFirebaseApp()) return;

    const energyType = String(selected.properties.energy_type ?? "");
    const unitId = String(selected.properties.id ?? "");
    let cancelled = false;

    setFirestoreLoading(true);
    setFirestoreErr(null);
    fetchMastrFirestoreDetail(energyType, unitId)
      .then((data) => {
        if (!cancelled) setFirestoreDetail(data);
      })
      .catch((e) => {
        if (!cancelled) {
          setFirestoreErr(e instanceof Error ? e.message : t("thematicMaps.loadFailed"));
          setFirestoreDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setFirestoreLoading(false);
      });

    return () => { cancelled = true; };
  }, [selected, hasFirebaseConfig]);

  const statsLine = [
    plantCount > 0 ? t("maps.operatorPlantsOnMap", { count: formatInt(plantCount) }) : null,
    anlagenCount != null && anlagenCount > 0 && anlagenCount !== plantCount
      ? t("maps.operatorPerRegister", { count: formatInt(anlagenCount) })
      : null,
    summeKw != null && summeKw > 0 ? fmtMw(summeKw) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={`flex min-h-0 flex-1 flex-col overflow-hidden pgm-map pgm-map-ui-${mapUiTheme} ${mapUi.scheme}`}>
      <div className="flex shrink-0 items-center gap-3 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <Link
          href="/maps/create"
          className="shrink-0 text-sm text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
        >
          {t("maps.operatorBack")}
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {t("maps.operatorPlantsOf", { query })}
          </h1>
          {statsLine ? (
            <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">{statsLine}</p>
          ) : null}
        </div>
        {loading ? (
          <span className="sr-only">{t("maps.operatorLoadingSr")}</span>
        ) : null}
      </div>

      {error ? (
        <p className="shrink-0 px-4 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : null}
      {capped ? (
        <p className="shrink-0 px-4 py-1 text-xs text-neutral-500 dark:text-neutral-400">
          {t("maps.operatorCapped")}
        </p>
      ) : null}

      <div className="relative min-h-[320px] flex-1">
        <div ref={containerRef} className="absolute inset-0 h-full w-full" />

        {showLoadingOverlay ? (
          <ThematicMapLoadingOverlay
            className="absolute inset-0 z-20"
            label={loadingLabel}
          />
        ) : null}

        {selected ? (
          <MapClusterPopup
            properties={selected.properties}
            lngLat={selected.lngLat}
            isCluster={false}
            firestoreDetail={firestoreDetail}
            firestoreClusterRows={null}
            firestoreLoading={firestoreLoading}
            firestoreErr={firestoreErr}
            firestoreClusterTruncated={false}
            hasFirebaseConfig={hasFirebaseConfig}
            onClose={() => setSelected(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
