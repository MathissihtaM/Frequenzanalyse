"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { FLOW_BAR_ZONE_CODES } from "@/lib/border-flow-zone-policy";
import CountrySelector from "@/components/CountrySelector";
import { BorderFlowsChoroplethLegend } from "./BorderFlowsChoroplethLegend";
import controlsStyles from "./BorderFlowsControls.module.css";
import InfoTooltip from "@/components/InfoTooltip";
import { TimeRangeCustomDateInputs } from "@/components/charts/TimeRangeToolbar";
import ModeTabs from "@/components/ui/ModeTabs";
import MapModeSwitch from "@/components/map/MapModeSwitch";
import BorderFlowsSettingsPanel from "@/components/europe-flows/BorderFlowsSettingsPanel";
import BorderFlowsMetricSelect from "@/components/europe-flows/BorderFlowsMetricSelect";
import {
  BFM_SETTINGS_CHANGED_EVENT,
  readBorderFlowsSettings,
  writeBorderFlowsSettings,
  type BorderFlowsSettings,
} from "@/figures/border-flows-config";
import { useBorderFlowsSettingsDraft } from "@/figures/useBorderFlowsSettingsDraft";
import {
  borderFlowsMetricById,
  deriveFlowMetricValues,
} from "@/lib/border-flows-map-metrics";
import { fetchEuropeZoneMetric, getCachedEuropeZoneMetric, type FetchEuropeZoneMetricOptions, type EuropeZoneMetricResult } from "@/lib/fetch-europe-zone-metric";
import {
  fetchBorderPhysicalFlows,
  type MapStatMode,
  type MapTimeMode,
} from "@/lib/de-physical-flows";
import type {
  BorderFlow,
  EuropeBorderPair,
  EuropePhysicalFlowsResult,
  EuropeZoneTotals,
} from "@/lib/physical-flows-aggregate";
import {
  physicalFlowBlobPathsForZone,
  allEuropePhysicalFlowBlobPaths,
  neighborsForZone,
  zonePhysicalFlowsFromEurope,
  borderFlowDetailHref,
  zoneTotalsFromDisplayedEuropeBorders,
} from "@/lib/physical-flows-aggregate";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { isoRangeForEntsoeBlob, useTimeRangeFilter, type RangePresetId } from "@/lib/time-range-filter";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { getStatPageInfo } from "@/lib/data-source-info";
import {
  EUROPE_FLOWS_HREF,
  europeFlowsHref,
  europeFlowsZoneHref,
} from "@/lib/europe-flows-routes";
import { useFormatLocale, useTranslations } from "@/lib/i18n/locale-context";
import { DEFAULT_ZONE, type SyncZoneCode } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

import { BorderFlowsMap, type BorderFlowsMetricConfig } from "./BorderFlowsMap";
import { PGM_MAP_UI } from "./map-ui-theme";

const BORDER_FLOWS_MAP_UI = PGM_MAP_UI.light;

function settingsRequested(value: string | null): boolean {
  return value === "appearance" || value === "display" || value === "metric";
}

function zoneTotalsFromZoneFlows(
  focusZone: SyncZoneCode,
  exportFlows: BorderFlow[],
  importFlows: BorderFlow[],
): Partial<Record<SyncZoneCode, EuropeZoneTotals>> {
  const totals: Partial<Record<SyncZoneCode, EuropeZoneTotals>> = {};
  const ensure = (zone: SyncZoneCode) => totals[zone] ?? { exportTotal: 0, importTotal: 0 };

  let focusExport = 0;
  let focusImport = 0;
  for (const f of exportFlows) {
    focusExport += f.value;
    const nb = ensure(f.counterpart);
    nb.importTotal += f.value;
    totals[f.counterpart] = nb;
  }
  for (const f of importFlows) {
    focusImport += f.value;
    const nb = ensure(f.counterpart);
    nb.exportTotal += f.value;
    totals[f.counterpart] = nb;
  }
  totals[focusZone] = { exportTotal: focusExport, importTotal: focusImport };
  return totals;
}

function useStatOptions() {
  const t = useTranslations();
  return useMemo(
    (): { id: MapStatMode; label: string; hint: string }[] => [
      { id: "mean", label: t("map.flowsStatMean"), hint: t("map.flowsStatMeanHint") },
      { id: "median", label: t("map.flowsStatMedian"), hint: t("map.flowsStatMedianHint") },
      {
        id: "max_export",
        label: t("map.flowsStatMaxExport"),
        hint: t("map.flowsStatMaxExportHint"),
      },
      {
        id: "max_import",
        label: t("map.flowsStatMaxImport"),
        hint: t("map.flowsStatMaxImportHint"),
      },
      {
        id: "max_export_gesamt",
        label: t("map.flowsStatMaxExportTotal"),
        hint: t("map.flowsStatMaxExportTotalHint"),
      },
      {
        id: "max_import_gesamt",
        label: t("map.flowsStatMaxImportTotal"),
        hint: t("map.flowsStatMaxImportTotalHint"),
      },
    ],
    [t],
  );
}

type BorderFlowsRangeControlsProps = {
  presetId: RangePresetId;
  applyPreset: (id: RangePresetId) => void;
  customStartStr: string;
  setCustomStartStr: (v: string) => void;
  customEndStr: string;
  setCustomEndStr: (v: string) => void;
  stat: MapStatMode;
  setStat: (id: MapStatMode) => void;
  statOptions: { id: MapStatMode; label: string; hint: string }[];
};

function BorderFlowsRangeControls({
  presetId,
  applyPreset,
  customStartStr,
  setCustomStartStr,
  customEndStr,
  setCustomEndStr,
  stat,
  setStat,
  statOptions,
}: BorderFlowsRangeControlsProps) {
  const t = useTranslations();

  return (
    <div className={controlsStyles.rangeControls}>
      <label className={controlsStyles.statField}>
        <span>{t("map.flowsRange")}</span>
        <select value={presetId} onChange={event => applyPreset(event.target.value as RangePresetId)}
          aria-label={t("map.flowsRange")}>
          <option value="24h">{t("timeRange.last24h")}</option>
          <option value="7d">{t("timeRange.last7d")}</option>
          <option value="30d">{t("timeRange.last30d")}</option>
          <option value="90d">{t("timeRange.last90d")}</option>
          <option value="all">{t("timeRange.allData")}</option>
          <option value="custom">{t("timeRange.custom")}</option>
        </select>
      </label>
      <label className={controlsStyles.statField}>
        <span>{t("map.flowsMetric")}</span>
        <select value={stat} onChange={event => setStat(event.target.value as MapStatMode)}
          aria-label={t("map.flowsMetric")} title={statOptions.find(option => option.id === stat)?.hint}>
          {statOptions.map(option => <option key={option.id} value={option.id} title={option.hint}>{option.label}</option>)}
        </select>
      </label>
      {presetId === "custom" ? (
        <TimeRangeCustomDateInputs
          compact
          customStartStr={customStartStr}
          setCustomStartStr={setCustomStartStr}
          customEndStr={customEndStr}
          setCustomEndStr={setCustomEndStr}
        />
      ) : null}
    </div>
  );
}

type BorderFlowsDisplayedPeriodProps = {
  displayedPeriod?: string;
  dataSourceInfo: ReturnType<typeof getStatPageInfo>;
  updatedAtFmt?: string;
  className?: string;
};

function BorderFlowsDisplayedPeriod({
  displayedPeriod,
  dataSourceInfo,
  updatedAtFmt,
  className = "flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-300",
}: BorderFlowsDisplayedPeriodProps) {
  const t = useTranslations();
  if (!displayedPeriod) return null;
  return (
    <p className={className}>
      <span>{displayedPeriod}</span>
      {dataSourceInfo ? (
        <InfoTooltip
          info={dataSourceInfo}
          note={updatedAtFmt ? t("map.flowsDataUpdatedNote", { time: updatedAtFmt }) : undefined}
          size="compact"
          placement="above-end"
        />
      ) : null}
    </p>
  );
}

type BorderFlowsMapErrorProps = {
  error: string | null;
  showMapErrorInPlace: boolean;
  className?: string;
};

function BorderFlowsMapError({
  error,
  showMapErrorInPlace,
  className = "text-xs text-red-700 dark:text-red-300",
}: BorderFlowsMapErrorProps) {
  if (!error || showMapErrorInPlace) return null;
  return <p className={className}>{dataLoadFailedMessage(error)}</p>;
}

/** What the map currently shows, for summaries next to it. */
export type BorderFlowsSnapshot = {
  mode: "europe" | "zone";
  focusZone: SyncZoneCode;
  europeBorders: EuropeBorderPair[];
  exportFlows: BorderFlow[];
  importFlows: BorderFlow[];
  zoneTotals: Partial<Record<SyncZoneCode, EuropeZoneTotals>>;
  metric: { label: string; unit: string; values: Partial<Record<SyncZoneCode, number>>; valueAt?: string } | null;
  flowsAt?: string;
  timeMode: MapTimeMode;
};

export function BorderFlowsPanel({
  layout = "default",
  onSnapshot,
}: {
  layout?: "default" | "fullscreen" | "embedded";
  onSnapshot?: (snapshot: BorderFlowsSnapshot) => void;
}) {
  const full = layout !== "default";
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapControlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = mapViewportRef.current;
    const controls = mapControlsRef.current;
    if (!full || !viewport || !controls) return;

    // Range controls, translated labels and narrow viewports change this height.
    const updateControlsInset = () => {
      viewport.style.setProperty(
        "--border-flows-controls-bottom",
        `${controls.offsetTop + controls.offsetHeight}px`,
      );
    };
    updateControlsInset();
    const observer = new ResizeObserver(updateControlsInset);
    observer.observe(controls);
    return () => {
      observer.disconnect();
      viewport.style.removeProperty("--border-flows-controls-bottom");
    };
  }, [full]);

  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations();
  const locale = useFormatLocale();
  const statOptions = useStatOptions();
  const { zone: contextZone } = useZone();

  const zoneParam = searchParams.get("zone")?.trim();
  const requestedZone = (zoneParam || contextZone || DEFAULT_ZONE) as SyncZoneCode;
  const focusZone = requestedZone === "LU" ? "DE_LU" : requestedZone;
  const mode = zoneParam ? "zone" : "europe";

  const [timeMode, setTimeMode] = useState<MapTimeMode>("current");
  const [stat, setStat] = useState<MapStatMode>("mean");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [valueAt, setValueAt] = useState<string | undefined>();
  const [valueAtEnd, setValueAtEnd] = useState<string | undefined>();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [staleBorders, setStaleBorders] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (timeMode !== "current") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setRefreshTick((tick) => tick + 1);
    }, 60_000);
    return () => clearInterval(timer);
  }, [timeMode]);

  const [exportFlows, setExportFlows] = useState<BorderFlow[]>([]);
  const [importFlows, setImportFlows] = useState<BorderFlow[]>([]);
  const [europeBorders, setEuropeBorders] = useState<EuropeBorderPair[]>([]);
  const [zoneTotals, setZoneTotals] = useState<Partial<Record<SyncZoneCode, EuropeZoneTotals>>>(
    {},
  );

  const settingsParam = searchParams.get("settings");
  const [panelOpen, setPanelOpen] = useState(() => settingsRequested(settingsParam));
  const [persistedSettings, setPersistedSettings] = useState<BorderFlowsSettings>(() =>
    readBorderFlowsSettings(),
  );
  const settingsDraft = useBorderFlowsSettingsDraft(panelOpen);
  const europeFlowsCacheRef = useRef<EuropePhysicalFlowsResult | null>(null);
  const [metricResponse, setMetricResponse] = useState<{
    options: FetchEuropeZoneMetricOptions;
    result?: EuropeZoneMetricResult;
  } | null>(null);

  const effectiveSettings = panelOpen ? settingsDraft.settingsPreview : persistedSettings;
  const selectMetric = useCallback((metricId: string) => {
    writeBorderFlowsSettings({ ...readBorderFlowsSettings(), metricId });
    window.dispatchEvent(new CustomEvent(BFM_SETTINGS_CHANGED_EVENT));
  }, []);

  const flowBlobPaths = useMemo(
    () =>
      mode === "europe"
        ? allEuropePhysicalFlowBlobPaths()
        : physicalFlowBlobPathsForZone(focusZone),
    [mode, focusZone],
  );
  const lookaheadMs = useMaxLookaheadMs(flowBlobPaths);
  const {
    presetId,
    applyPreset,
    customStartStr,
    setCustomStartStr,
    customEndStr,
    setCustomEndStr,
    rangeLabel,
  } = useTimeRangeFilter([], "24h", lookaheadMs);

  useEffect(() => {
    if (settingsRequested(settingsParam)) {
      setPanelOpen(true);
    }
  }, [settingsParam]);

  useEffect(() => {
    const onChanged = () => setPersistedSettings(readBorderFlowsSettings());
    window.addEventListener(BFM_SETTINGS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(BFM_SETTINGS_CHANGED_EVENT, onChanged);
  }, []);

  const closeSettingsPanel = useCallback(() => {
    setPanelOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    if (params.has("settings")) {
      params.delete("settings");
      const qs = params.toString();
      router.replace(qs ? europeFlowsHref(qs) : EUROPE_FLOWS_HREF);
    }
  }, [router, searchParams]);

  const openSettingsPanel = useCallback(
    () => {
      setPanelOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.set("settings", "appearance");
      router.replace(europeFlowsHref(params.toString()));
    },
    [router, searchParams],
  );

  const handleSettingsSave = useCallback(() => {
    setPersistedSettings(readBorderFlowsSettings());
    closeSettingsPanel();
  }, [closeSettingsPanel]);

  const effectiveZoneTotals = useMemo(() => {
    if (mode === "europe") return zoneTotalsFromDisplayedEuropeBorders(europeBorders);
    return zoneTotalsFromZoneFlows(focusZone, exportFlows, importFlows);
  }, [mode, europeBorders, focusZone, exportFlows, importFlows]);

  const metricZones = useMemo((): SyncZoneCode[] | undefined => {
    if (mode === "europe") return undefined;
    return [focusZone, ...neighborsForZone(focusZone)];
  }, [mode, focusZone]);

  const selectedMetric = useMemo(
    () => borderFlowsMetricById(effectiveSettings.metricId),
    [effectiveSettings.metricId],
  );

  const metricConfig = useMemo((): BorderFlowsMetricConfig | null => {
    if (selectedMetric.kind === "none") return null;
    return {
      id: selectedMetric.id,
      label: t(selectedMetric.labelKey as Parameters<typeof t>[0]),
      unit: selectedMetric.unit,
      palette: effectiveSettings.palette,
    };
  }, [selectedMetric, effectiveSettings.palette, t]);

  // Prices and physical measurements have different publication times.
  const currentTRefIso = timeMode === "current" ? valueAt : undefined;
  const showFlowsOnMap = effectiveSettings.showFlows;

  // Only range controls affect a metric request. Flow arrivals, map palette and
  // current-mode lookahead metadata must not cancel or duplicate that request.
  const metricRange = useMemo(() => timeMode === "range"
    ? isoRangeForEntsoeBlob({ presetId, customStartStr, customEndStr, lookaheadMs })
    : undefined,
  [timeMode, presetId, customStartStr, customEndStr, lookaheadMs]);
  const metricFrom = metricRange?.from;
  const metricTo = metricRange?.to;
  const metricStat = timeMode === "range" ? stat : "latest";
  const metricOptions = useMemo((): FetchEuropeZoneMetricOptions | null =>
    selectedMetric.kind === "blob" ? {
      blobPath: selectedMetric.blobPath,
      unit: selectedMetric.unit,
      zones: metricZones,
      from: metricFrom,
      to: metricTo,
      stat: metricStat,
    } : null,
  [selectedMetric, metricZones, metricFrom, metricTo, metricStat]);

  const cachedMetric = metricOptions ? getCachedEuropeZoneMetric(metricOptions) : undefined;
  const activeMetricResult = metricResponse?.options === metricOptions
    ? metricResponse?.result
    : cachedMetric;
  const metricValueAt = metricStat === "latest" ? activeMetricResult?.valueAt : undefined;
  const metricLoading = Boolean(metricOptions && !activeMetricResult && metricResponse?.options !== metricOptions);
  const displayedMetricValues = useMemo(() => selectedMetric.kind === "flows"
    ? deriveFlowMetricValues(effectiveZoneTotals, selectedMetric.id)
    : activeMetricResult?.values ?? {},
  [selectedMetric, effectiveZoneTotals, activeMetricResult]);

  useEffect(() => {
    onSnapshot?.({
      mode,
      focusZone,
      europeBorders,
      exportFlows,
      importFlows,
      zoneTotals: effectiveZoneTotals,
      metric: metricConfig ? { label: metricConfig.label, unit: metricConfig.unit, values: displayedMetricValues, valueAt: metricValueAt } : null,
      flowsAt: valueAt,
      timeMode,
    });
  }, [onSnapshot, mode, focusZone, europeBorders, exportFlows, importFlows, effectiveZoneTotals, metricConfig, displayedMetricValues, metricValueAt, valueAt, timeMode]);

  useEffect(() => {
    if (!metricOptions) return;
    let cancelled = false;
    void fetchEuropeZoneMetric(metricOptions).then((result) => {
      if (!cancelled) setMetricResponse({ options: metricOptions, result });
    }).catch(() => {
      // Keep the last observation and its time during a failed background
      // refresh, but never show another metric's values under the new legend.
      if (!cancelled) setMetricResponse((previous) => previous?.options === metricOptions
        ? previous : { options: metricOptions });
    });
    return () => { cancelled = true; };
  }, [metricOptions, refreshTick]);

  useEffect(() => {
    let cancelled = false;

    function applyEuropeResult(result: EuropePhysicalFlowsResult) {
      if (timeMode === "current") {
        europeFlowsCacheRef.current = result;
      }
      setEuropeBorders(result.borders);
      setZoneTotals(result.zoneTotals);
      setExportFlows([]);
      setImportFlows([]);
      setUpdatedAt(result.updatedAt);
      setValueAt(result.valueAt);
      setValueAtEnd(result.valueAtEnd);
      setWarnings(result.warnings);
      setStaleBorders(result.staleBorders ?? 0);
      setError(null);
    }

    function applyZoneResult(res: {
      exportFlows: BorderFlow[];
      importFlows: BorderFlow[];
      updatedAt?: string;
      valueAt?: string;
      valueAtEnd?: string;
      warnings: string[];
      staleBorders?: number;
    }) {
      setExportFlows(res.exportFlows);
      setImportFlows(res.importFlows);
      setUpdatedAt(res.updatedAt);
      setValueAt(res.valueAt);
      setValueAtEnd(res.valueAtEnd);
      setWarnings(res.warnings);
      setStaleBorders(res.staleBorders ?? 0);
      setEuropeBorders([]);
      setZoneTotals({});
      setError(null);
    }

    async function load() {
      if (timeMode === "current") {
        const cached = europeFlowsCacheRef.current;
        if (cached) {
          if (mode === "europe") applyEuropeResult(cached);
          else applyZoneResult(zonePhysicalFlowsFromEurope(cached, focusZone));
          setLoading(false);
        } else setLoading(true);
        try {
          const result = await fetchBorderPhysicalFlows({scope: "europe", timeMode: "current"}) as EuropePhysicalFlowsResult;
          if (cancelled) return;
          europeFlowsCacheRef.current = result;
          if (mode === "europe") applyEuropeResult(result);
          else applyZoneResult(zonePhysicalFlowsFromEurope(result, focusZone));
        } catch (e) {
          if (!cancelled) setError(dataLoadFailedMessage(e instanceof Error ? e.message : String(e)));
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (mode === "europe") {
        setLoading(true);
        setError(null);
        try {
          const { from, to } = isoRangeForEntsoeBlob({presetId, customStartStr, customEndStr, lookaheadMs});
          const result = await fetchBorderPhysicalFlows({scope: "europe", timeMode: "range", from, to, stat}) as EuropePhysicalFlowsResult;
          if (!cancelled) applyEuropeResult(result);
        } catch (e) {
          if (!cancelled) setError(dataLoadFailedMessage(e instanceof Error ? e.message : String(e)));
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const { from, to } = isoRangeForEntsoeBlob({presetId, customStartStr, customEndStr, lookaheadMs});
        const res = await fetchBorderPhysicalFlows({zone: focusZone, timeMode: "range", from, to, stat});
        if (cancelled) return;
        if ("focusZone" in res) {
          applyZoneResult(res);
        }
      } catch (e) {
        if (!cancelled) {
          setError(dataLoadFailedMessage(e instanceof Error ? e.message : String(e)));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    const run = () => {
      void load();
    };

    if (timeMode === "range" && presetId === "custom") {
      const timer = setTimeout(run, 450);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [
    mode,
    focusZone,
    timeMode,
    stat,
    presetId,
    customStartStr,
    customEndStr,
    lookaheadMs,
    refreshTick,
  ]);

  const goToZone = useCallback(
    (zone: SyncZoneCode) => {
      router.push(europeFlowsZoneHref(zone === "LU" ? "DE_LU" : zone));
    },
    [router],
  );

  const onCenterSumClick = useCallback(() => {
    if (mode === "zone") {
      router.push(
        `/statistics/international/flows/total?zone=${encodeURIComponent(focusZone)}`,
      );
    }
  }, [mode, focusZone, router]);

  const onFlowClick = useCallback(
    (from: SyncZoneCode, to: SyncZoneCode) => {
      router.push(borderFlowDetailHref(from, to));
    },
    [router],
  );

  const hasFlowData =
    mode === "europe"
      ? europeBorders.length > 0 || Object.keys(zoneTotals).length > 0
      : exportFlows.length > 0 || importFlows.length > 0;

  const showMapErrorInPlace = Boolean(error) && !loading && !hasFlowData;

  const fmt = updatedAt ? formatDeLocalDateTimeShort(updatedAt) : undefined;

  const dataSourceInfo = useMemo(
    () => getStatPageInfo(EUROPE_FLOWS_HREF, locale),
    [locale],
  );

  const displayedPeriod = useMemo(() => {
    if (timeMode === "range") return rangeLabel;
    if (currentTRefIso) return t("map.flowsMeasurements", { time: formatDeLocalDateTimeShort(currentTRefIso) });
    return undefined;
  }, [timeMode, rangeLabel, currentTRefIso, t]);

  const mapUi = BORDER_FLOWS_MAP_UI;
  const mapOverlayInset = "left-[calc(var(--pm-sidebar-toggle-inset,0px)+0.5rem)]";

  const backToEuropeButton = mode === "zone" ? (
    <a href={EUROPE_FLOWS_HREF} data-flow-back-to-europe=""
      className="inline-flex max-w-full items-center justify-center gap-2 rounded-full border border-neutral-300/80 bg-white/95 px-3 py-2 text-xs font-semibold text-neutral-800 shadow-md backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-neutral-600 dark:bg-neutral-900/95 dark:text-neutral-100 dark:hover:bg-neutral-800">
      <span>{t("map.backToEuropeMap")}</span>
    </a>
  ) : null;

  const mapBlock = (
    <div
      className={
        full
          ? `absolute inset-0 z-0 overflow-hidden ${layout === "embedded" ? "pm-flows-map-canvas" : ""}`
          : "relative flex h-[clamp(360px,72vh,860px)] w-full flex-col overflow-hidden rounded-md border border-neutral-200/80 bg-neutral-100/30 dark:border-neutral-800/80 dark:bg-neutral-950/30"
      }
      aria-busy={loading}
      aria-label={t("map.flowsMapAria")}
    >
      {showMapErrorInPlace ? (
        <div
          className={`flex flex-col justify-center p-6 text-sm text-red-800 dark:text-red-200 ${
            full ? "absolute inset-0" : "min-h-[min(240px,50vw)]"
          }`}
        >
          <p className="font-medium">{dataLoadFailedMessage(error)}</p>
        </div>
      ) : (
        <>
          <BorderFlowsMap
            mode={mode}
            focusZone={focusZone}
            exportFlows={exportFlows}
            importFlows={importFlows}
            europeBorders={europeBorders}
            zoneTotals={effectiveZoneTotals}
            showFlows={showFlowsOnMap}
            showCenterBars={effectiveSettings.showCenterBars}
            zoneMetricValues={displayedMetricValues}
            metricConfig={metricConfig}
            legendPlacement={full ? "external" : "overlay"}
            layout="fill"
            hoverLabelTopInset={
              full ? "calc(var(--border-flows-controls-bottom, 8rem) + 0.5rem)" : undefined
            }
            className="relative z-0 flex h-full min-h-0 flex-1 flex-col border-0 bg-transparent dark:bg-transparent"
            onZoneClick={goToZone}
            onFlowClick={onFlowClick}
            onCenterSumClick={mode === "zone" ? onCenterSumClick : undefined}
            onOpenSettings={() => openSettingsPanel()}
          />
          {loading || metricLoading ? (
            <div
              className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-neutral-200/80 bg-white/90 px-3 py-1.5 text-xs font-medium text-neutral-700 shadow-sm backdrop-blur-sm dark:border-neutral-700/80 dark:bg-neutral-950/90 dark:text-neutral-200"
              role="status"
              aria-live="polite"
            >
              <span
                className="size-4 shrink-0 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800 dark:border-neutral-600 dark:border-t-neutral-100"
                aria-hidden
              />
              <p className="max-w-[min(20rem,85vw)] text-center">
                {loading ? t("map.flowsLoading") : t("map.bfmMetricLoading")}
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );

  if (full) {
    return (
      <div
        className={`pgm-map pgm-map-ui-light ${mapUi.scheme} flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden`}
      >
        <div ref={mapViewportRef} className={`relative min-h-0 w-full min-w-0 flex-1 overflow-hidden ${layout === "embedded" ? "pm-flows-map-viewport" : ""}`}>
          {mapBlock}
          {backToEuropeButton ? <div className="absolute left-1/2 top-2 z-30 max-w-[calc(100%-6rem)] -translate-x-1/2">{backToEuropeButton}</div> : null}
          {mode === "zone" || mode === "europe" ? (
            <div
              ref={mapControlsRef}
              style={mode === "zone" && layout === "embedded" ? { marginTop: 56 } : undefined}
              className={`pointer-events-none absolute ${mode === "zone" ? "top-14" : "top-2"} z-20 flex max-w-[min(calc(100%-var(--pm-sidebar-toggle-inset,0px)-1rem),48rem)] flex-col gap-1 ${mapOverlayInset} ${layout === "embedded" ? "pm-flows-map-controls" : ""}`}
            >
              {layout === "fullscreen" ? <MapModeSwitch active="flows" className="pointer-events-auto w-[22rem] max-w-full" /> : null}
              <div className={`pointer-events-auto ${mapUi.legendPanel} ${controlsStyles.card}`} data-flow-controls-card="">
                <BorderFlowsMetricSelect value={effectiveSettings.metricId} onChange={selectMetric} />
                {mode === "zone" ? (
                  <CountrySelector compact className={controlsStyles.zoneField} value={focusZone} onChange={goToZone} allowedZones={FLOW_BAR_ZONE_CODES} />
                ) : null}
                <div className={controlsStyles.modeGroup}>
                  <ModeTabs
                    ariaLabel={t("map.flowsCurrentOrRange")}
                    value={timeMode} onChange={setTimeMode} size="md"
                    className={controlsStyles.timeTabs}
                    options={[
                      { id: "current", label: t("map.flowsCurrent") },
                      { id: "range", label: t("map.flowsRange") },
                    ]}
                  />
                  <div className={controlsStyles.modeBody} role="tabpanel"
                    aria-label={t(timeMode === "current" ? "map.flowsCurrent" : "map.flowsRange")}
                    data-flow-time-panel={timeMode}>
                    {timeMode === "range" ? <>
                      <BorderFlowsRangeControls
                        presetId={presetId} applyPreset={applyPreset}
                        customStartStr={customStartStr} setCustomStartStr={setCustomStartStr}
                        customEndStr={customEndStr} setCustomEndStr={setCustomEndStr}
                        stat={stat} setStat={setStat} statOptions={statOptions}
                      />
                      <p className={controlsStyles.period}>{rangeLabel}</p>
                    </> : <>
                      <dl className={controlsStyles.timestamps}>
                        {currentTRefIso ? <div>
                          <dt>{t("map.flowsMeasurements", { time: "" }).replace(/\s*[:：]\s*$/u, "").trim()}</dt>
                          <dd><time dateTime={currentTRefIso}>{formatDeLocalDateTimeShort(currentTRefIso)}</time></dd>
                        </div> : null}
                        {metricValueAt ? <div>
                          <dt>{t("map.flowsMetricTime", { time: "" }).replace(/\s*[:：]\s*$/u, "").trim()}</dt>
                          <dd><time dateTime={metricValueAt}>{formatDeLocalDateTimeShort(metricValueAt)}</time></dd>
                        </div> : null}
                      </dl>
                      {staleBorders > 0 ? <p className={`${controlsStyles.notice} text-amber-700 dark:text-amber-300`}>{t("map.flowsDelayedBorders", { count: staleBorders })}</p> : null}
                    </>}
                  </div>
                </div>
                <BorderFlowsMapError error={error} showMapErrorInPlace={showMapErrorInPlace} />
                {metricConfig ? <div className={controlsStyles.scale}>
                  <BorderFlowsChoroplethLegend label={metricConfig.label} unit={metricConfig.unit}
                    values={displayedMetricValues} palette={metricConfig.palette} variant="integrated" />
                </div> : null}
              </div>
            </div>
          ) : null}
        </div>
        <BorderFlowsSettingsPanel
          open={panelOpen}
          onClose={closeSettingsPanel}
          onSave={handleSettingsSave}
          draft={settingsDraft}
        />
      </div>
    );
  }

  return (
    <div
      className={[
        "flex flex-col gap-2",
        full ? "h-full min-h-0 p-3 md:p-4" : "p-4",
      ].join(" ")}
    >
      {backToEuropeButton ? <div className="flex justify-center">{backToEuropeButton}</div> : null}
      <BorderFlowsMetricSelect value={effectiveSettings.metricId} onChange={selectMetric} />
      <div className="flex flex-wrap items-end gap-2">
        {mode === "zone" ? (
          <>
            <CountrySelector compact className="min-w-[7.5rem]" value={focusZone} onChange={goToZone} allowedZones={FLOW_BAR_ZONE_CODES} />
          </>
        ) : null}
        <ModeTabs
          ariaLabel={t("map.flowsCurrentOrRange")}
          value={timeMode}
          onChange={setTimeMode}
          size="md"
          options={[
            { id: "current", label: t("map.flowsCurrent") },
            { id: "range", label: t("map.flowsRange") },
          ]}
        />
      </div>

      <BorderFlowsDisplayedPeriod
        displayedPeriod={displayedPeriod}
        dataSourceInfo={dataSourceInfo}
        updatedAtFmt={fmt}
        className="flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400"
      />
      {timeMode === "current" && staleBorders > 0 ? <p className="text-xs text-amber-700 dark:text-amber-300">{t("map.flowsDelayedBorders", { count: staleBorders })}</p> : null}
      {timeMode === "current" && metricValueAt ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{t("map.flowsMetricTime", { time: formatDeLocalDateTimeShort(metricValueAt) })}</p> : null}
      <BorderFlowsMapError
        error={error}
        showMapErrorInPlace={showMapErrorInPlace}
        className="text-sm text-red-700 dark:text-red-300"
      />

      {timeMode === "range" ? (
        <BorderFlowsRangeControls
          presetId={presetId}
          applyPreset={applyPreset}
          customStartStr={customStartStr}
          setCustomStartStr={setCustomStartStr}
          customEndStr={customEndStr}
          setCustomEndStr={setCustomEndStr}
          stat={stat}
          setStat={setStat}
          statOptions={statOptions}
        />
      ) : null}

      {mapBlock}
      <BorderFlowsSettingsPanel
        open={panelOpen}
        onClose={closeSettingsPanel}
        onSave={handleSettingsSave}
        draft={settingsDraft}
      />
    </div>
  );
}
