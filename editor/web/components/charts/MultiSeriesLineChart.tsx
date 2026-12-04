"use client";
import "@/lib/i18n/ns/explorer";

import { operationText } from "@/lib/i18n/operations";

import { useEffect, useMemo, useRef, useState } from "react";
import AdaptiveTimeSeriesChart from "@/components/charts/AdaptiveTimeSeriesChart";

import ClickableSeriesLegend from "@/components/charts/ClickableSeriesLegend";
import {
  CHART_CARD_CLASS,
  CHART_CARD_EMBEDDED_CLASS,
  CHART_ERROR_BANNER_CLASS,
} from "@/components/charts/ChartTooltip";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchEntsoeBlobs, type EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import { useZone } from "@/lib/zone/zone-context";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import {
  entsoeBlobTitle,
  entsoeLocalizedDisplayTitle,
  type EntsoeScalarSeriesDoc,
} from "@/lib/entsoe-series";
import {
  computeTimeRangeView,
  isoRangeForEntsoeBlob,
  useTimeRangeFilter,
  type RangePresetId,
} from "@/lib/time-range-filter";
import { formatLocalDateTimeShort, formatNumber } from "@/lib/i18n/format";
import { useLocale, useTranslations, useFormatLocale } from "@/lib/i18n/locale-context";
import {
  averageByHour,
  mergeHourlyMapsToRows,
  quarterHourSeries,
  scalarPointsFromDoc,
} from "@/lib/hourly-merge";
import { chartPowerUnitScale } from "@/lib/chart-power-units";
import { withCanonicalGenerationColors } from "@/lib/generation-source-colors";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import {
  statChartExportFilename,
  type StatChartExportHandle,
} from "@/lib/stat-chart-export";
import { chartExportBackground, downloadCsv, collectChartPlotSvgs, exportSvgsAsPng } from "@/lib/svg-export";
import { useStatPageFilterSlot } from "@/lib/stat-page-filter-slot";
import { exportChartAsSvg } from "@/lib/chart-vector-export";
import { chartExportLabels } from "@/lib/chart-export-labels";

export type MultiSeriesConfig = {
  path: string;
  dataKey: string;
  label: string;
  color: string;
  yAxisId?: "left" | "right";
};

type Row = { t: number } & Record<string, number | undefined>;

export type MultiSeriesSyncTimeRange = {
  presetId: RangePresetId;
  customStartStr: string;
  customEndStr: string;
};

type Props = {
  /** Derived charts may fetch several inputs while displaying calculated series. */
  sourceData?: { paths: string[]; buildRows: (entries: EntsoeBlobFetchEntry[]) => Row[] };
  title?: string;
  subtitle?: string;
  series: MultiSeriesConfig[];
  leftAxisLabel?: string;
  rightAxisLabel?: string;
  heightPx?: number;
  defaultPresetId?: RangePresetId;
  /** Gemeinsamer Zeitraum (z. B. Dashboard); unterdrückt das eigene Zeitraum-Toolbar. */
  syncTimeRange?: MultiSeriesSyncTimeRange;
  /** Nur bei `series.length === 1`: nach erfolgreichem Laden Blob-`title` oder `null` (kein JSON-Titel). */
  onResolvedPrimaryTitle?: (t: string | null) => void;
  /** Basisname für CSV/PNG-Dateien (ohne Datum). */
  exportFilenameBase?: string;
  /** Meldet Export-Handler an den Seitenkopf. */
  onExportHandleChange?: (handle: StatChartExportHandle | null) => void;
  /** Kein eigener Kartenrahmen — in `stats-stat-page-shell` mit Kopfzeile. */
  embedded?: boolean;
  /** Keep intentional labels such as country names instead of generic blob titles. */
  preferConfigLabels?: boolean;
  /**
   * "auto" (default): retain 15-minute observations at every zoom level.
   * Day-ahead and most ENTSO-E series are published per quarter hour.
   */
  timeResolution?: "auto" | "hour" | "quarter-hour";
  /** Called with the rows currently in view (after the time-range filter). */
  onVisibleRows?: (rows: ({ t: number } & Record<string, number | undefined>)[], startMs: number, endMs: number) => void;
};

export default function MultiSeriesLineChart({
  sourceData,
  title,
  subtitle,
  series: seriesProp,
  leftAxisLabel = "MW",
  rightAxisLabel = "€/MWh",
  heightPx = 360,
  defaultPresetId = "30d",
  syncTimeRange,
  onResolvedPrimaryTitle,
  exportFilenameBase = "statistik",
  onExportHandleChange,
  embedded = false,
  preferConfigLabels = false,
  timeResolution = "auto",
  onVisibleRows,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const series = useMemo(() => withCanonicalGenerationColors(seriesProp), [seriesProp]);
  const formatLocale = useFormatLocale();
  const { zone } = useZone();
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ updatedAt?: string }>({});
  const [loading, setLoading] = useState(true);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blobDocsByPath, setBlobDocsByPath] = useState<Record<string, EntsoeScalarSeriesDoc>>({});
  const [pngExporting, setPngExporting] = useState(false);
  const [svgExporting, setSvgExporting] = useState(false);
  const [pngExportError, setPngExportError] = useState<string | null>(null);
  const chartExportRef = useRef<HTMLDivElement>(null);

  const blobPaths = useMemo(() => sourceData?.paths ?? series.map((s) => s.path), [series, sourceData]);
  const lookaheadMs = useMaxLookaheadMs(blobPaths);

  const internalRange = useTimeRangeFilter(rows, defaultPresetId, lookaheadMs);
  const presetId = syncTimeRange?.presetId ?? internalRange.presetId;
  const customStartStr = syncTimeRange?.customStartStr ?? internalRange.customStartStr;
  const customEndStr = syncTimeRange?.customEndStr ?? internalRange.customEndStr;

  const { startMs, endMs, filteredPoints, rangeLabel } = useMemo(
    () => computeTimeRangeView(rows, presetId, customStartStr, customEndStr, lookaheadMs),
    [rows, presetId, customStartStr, customEndStr, lookaheadMs],
  );

  // Lets the page show summary figures for exactly the rows the chart displays.
  useEffect(() => {
    onVisibleRows?.(filteredPoints as Row[], startMs, endMs);
  }, [onVisibleRows, filteredPoints, startMs, endMs]);

  const applyPreset = internalRange.applyPreset;
  const setCustomStartStr = internalRange.setCustomStartStr;
  const setCustomEndStr = internalRange.setCustomEndStr;

  const seriesSig = JSON.stringify(
    series.map((s) => ({ p: s.path, k: s.dataKey, y: s.yAxisId ?? "left", l: s.label })),
  );

  const displayLabelsByDataKey = useMemo(() => {
    const labels: Record<string, string> = {};
    for (const s of series) {
      const configLabel = s.label?.trim();
      if ((embedded || preferConfigLabels) && configLabel) {
        labels[s.dataKey] = configLabel;
      } else {
        labels[s.dataKey] = entsoeLocalizedDisplayTitle(
          blobDocsByPath[s.path],
          s.label,
          locale,
        );
      }
    }
    return labels;
  }, [series, blobDocsByPath, locale, embedded, preferConfigLabels]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let hasRows = false;
    const paths = [...new Set(blobPaths)];

    const run = async (background = false) => {
      if (cancelled || inFlight) return;
      inFlight = true;
      const { from, to } = isoRangeForEntsoeBlob({
        presetId,
        customStartStr,
        customEndStr,
        lookaheadMs,
      });
      if (!background) {
        setLoading(true);
        setError(null);
        setPartialWarning(null);
        setBlobDocsByPath({});
      }
      try {
        const entries = await fetchEntsoeBlobs(paths, { from, to, zone });
        if (cancelled) return;

        const byPath = new Map<string, EntsoeScalarSeriesDoc>();
        let latestUpdated: string | undefined;
        for (const e of entries) {
          if (e.ok && e.json && typeof e.json === "object") {
            byPath.set(e.path, e.json as EntsoeScalarSeriesDoc);
            const doc = e.json as EntsoeScalarSeriesDoc;
            const u = doc.lastFetchedAt ?? doc.updatedAt;
            if (typeof u === "string" && (!latestUpdated || u > latestUpdated)) latestUpdated = u;
          }
        }

        const missing = paths.filter((p) => !byPath.has(p));
        if (missing.length === paths.length) {
          if (background && hasRows) {
            setPartialWarning(t("charts.loadFailed"));
            return;
          }
          const firstFail = entries.find((e) => !e.ok);
          setError(
            firstFail?.json?.error ??
              t("charts.missingData", { paths: missing.join(", ") }),
          );
          setRows([]);
          setMeta({});
          setBlobDocsByPath({});
          if (series.length === 1) onResolvedPrimaryTitle?.(null);
          setLoading(false);
          return;
        }

        const docsRecord: Record<string, EntsoeScalarSeriesDoc> = {};
        for (const [path, doc] of byPath) {
          docsRecord[path] = doc;
        }
        const mapsWithKeys = series.map((s) => {
          const doc = byPath.get(s.path) ?? {};
          const scale = chartPowerUnitScale(doc.unit, s.yAxisId === "right" ? rightAxisLabel : leftAxisLabel);
          const average = timeResolution === "hour" ? averageByHour : quarterHourSeries;
          return { map: average(scalarPointsFromDoc(doc).map((p) => ({ ...p, v: p.v * scale }))), dataKey: s.dataKey };
        });

        const merged = sourceData ? sourceData.buildRows(entries) : mergeHourlyMapsToRows(mapsWithKeys);
        if (background && hasRows && merged.length === 0) {
          setPartialWarning(t("charts.loadFailed"));
          return;
        }
        hasRows = merged.length > 0;
        setBlobDocsByPath(docsRecord);
        setPartialWarning(sourceData ? (entries.some(e => !e.ok && e.status !== 404) ? t("charts.loadFailed") : null) : missing.length
          ? t("charts.missingData", { paths: series.filter((s) => missing.includes(s.path)).map((s) => s.label).join(", ") })
          : null);
        setRows(merged);
        setMeta({ updatedAt: latestUpdated });
        setError(null);

        if (series.length === 1 && onResolvedPrimaryTitle) {
          const doc = byPath.get(series[0]!.path);
          const blobTitle = entsoeBlobTitle(doc);
          onResolvedPrimaryTitle(blobTitle ? entsoeLocalizedDisplayTitle(doc, "", locale) : null);
        }
      } catch (e) {
        if (!cancelled) {
          if (background && hasRows) {
            setPartialWarning(t("charts.loadFailed"));
            return;
          }
          setError(e instanceof Error ? e.message : t("charts.loadFailed"));
          setRows([]);
          if (series.length === 1) onResolvedPrimaryTitle?.(null);
        }
      } finally {
        inFlight = false;
        if (!cancelled) setLoading(false);
      }
    };

    if (presetId === "custom") {
      const t = setTimeout(() => void run(), 450);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    void run();
    // Keep rolling windows current and recover from temporary empty/error responses.
    // Full-history and fixed custom windows do not need continuous downloads.
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void run(true);
    };
    const interval = presetId !== "all" ? setInterval(refreshVisible, 60_000) : undefined;
    if (presetId !== "all") document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [
    presetId,
    customStartStr,
    customEndStr,
    lookaheadMs,
    seriesSig,
    leftAxisLabel,
    rightAxisLabel,
    timeResolution,
    onResolvedPrimaryTitle,
    series,
    blobPaths,
    sourceData,
    zone,
    locale,
    t,
  ]);

  const fmtTime = useMemo(
    () => (ms: number) => formatLocalDateTimeShort(ms, formatLocale),
    [formatLocale],
  );

  const hasRight = series.some((s) => s.yAxisId === "right");

  const seriesKeys = useMemo(() => series.map((s) => s.dataKey), [series]);
  const { isSeriesHidden, hiddenKeys, toggleKey } = useSeriesLegendToggle(
    seriesKeys,
    { labelsByDataKey: displayLabelsByDataKey },
  );

  const legendItems = useMemo(
    () =>
      series.map((s) => ({
        key: s.dataKey,
        label: displayLabelsByDataKey[s.dataKey] ?? s.label,
        color: s.color,
      })),
    [series, displayLabelsByDataKey],
  );

  const unitByDataKey = useMemo(() => {
    const units: Record<string, string> = {};
    for (const s of series) {
      units[s.dataKey] = s.yAxisId === "right" ? rightAxisLabel : leftAxisLabel;
    }
    return units;
  }, [series, leftAxisLabel, rightAxisLabel]);

  const chartData = filteredPoints as Row[];

  const exportHandle = useMemo((): StatChartExportHandle | null => {
    if (loading || error || chartData.length === 0) return null;

    const timeHeader = operationText("downloadTimestamp", undefined, locale);
    const fileBase = statChartExportFilename(exportFilenameBase);

    return {
      canExport: true,
      pngExporting,
      svgExporting,
      exportSvg: async () => {
        const container = chartExportRef.current;
        if (!container) return;
        setSvgExporting(true); setPngExportError(null);
        try {
          const ok = await exportChartAsSvg(container, `${fileBase}.svg`, { legendItems, hiddenLegendKeys: hiddenKeys, brandingText: "powermonitor.net" });
          if (!ok) setPngExportError(chartExportLabels(locale).failed);
        } catch { setPngExportError(chartExportLabels(locale).failed); }
        finally { setSvgExporting(false); }
      },
      exportCsv: () => {
        const header = [
          timeHeader,
          ...series.map((s) => displayLabelsByDataKey[s.dataKey] ?? s.label),
        ];
        const rows = chartData.map((row) => [
          Number.isFinite(row.t) ? new Date(row.t).toISOString() : "",
          ...series.map((s) => {
            const v = row[s.dataKey];
            return typeof v === "number" && Number.isFinite(v) ? v : null;
          }),
        ]);
        downloadCsv(`${fileBase}.csv`, header, rows);
      },
      exportPng: async () => {
        const container = chartExportRef.current;
        if (!container) return;
        setPngExporting(true);
        setPngExportError(null);
        try {
          const svgs = collectChartPlotSvgs(container);
          const bg = chartExportBackground(container);
          const ok = await exportSvgsAsPng(svgs, `${fileBase}.png`, {
            backgroundColor: bg,
            typographyContainer: container,
            legendItems,
            hiddenLegendKeys: hiddenKeys,
            branding: {
              logoUrl: "/branding/powermonitor-mark-light.png",
              text: "powermonitor.net",
            },
          });
          if (!ok) setPngExportError(t("explorer.pngExportFailed"));
        } catch {
          setPngExportError(t("explorer.pngExportFailed"));
        } finally {
          setPngExporting(false);
        }
      },
    };
  }, [
    loading,
    error,
    chartData,
    series,
    displayLabelsByDataKey,
    exportFilenameBase,
    locale,
    pngExporting,
    svgExporting,
    hiddenKeys,
    legendItems,
    t,
  ]);

  useEffect(() => {
    onExportHandleChange?.(exportHandle);
    return () => onExportHandleChange?.(null);
  }, [exportHandle, onExportHandleChange]);
  const showCardHeading = Boolean(title?.trim() || subtitle?.trim());
  const showTimeControls = !syncTimeRange;
  const filterSlot = useStatPageFilterSlot();

  useEffect(() => {
    if (!embedded || !filterSlot) return;

    if (!showTimeControls) {
      filterSlot.setFilterSlot(null);
      return;
    }

    filterSlot.setFilterSlot(
      <TimeRangeToolbar
        compact
        embedded
        presetId={internalRange.presetId}
        applyPreset={applyPreset}
        customStartStr={internalRange.customStartStr}
        setCustomStartStr={setCustomStartStr}
        customEndStr={internalRange.customEndStr}
        setCustomEndStr={setCustomEndStr}
        rangeLabel={rangeLabel}
      />,
    );

    return () => filterSlot.setFilterSlot(null);
  }, [
    embedded,
    filterSlot,
    showTimeControls,
    internalRange.presetId,
    internalRange.customStartStr,
    internalRange.customEndStr,
    rangeLabel,
    applyPreset,
    setCustomStartStr,
    setCustomEndStr,
  ]);

  const chartPlot = loading ? (
    <div
      className="flex items-center justify-center text-sm text-[var(--fg-muted)]"
      style={{ height: heightPx }}
    >
      {t("charts.loadingSeries")}
    </div>
  ) : error ? (
    <div className={CHART_ERROR_BANNER_CLASS}>
      <strong className="font-medium">{t("charts.cannotDisplay")}</strong>{" "}
      <span className="opacity-90">{dataLoadFailedMessage(error)}</span>
    </div>
  ) : chartData.length === 0 ? (
    <div
      className="flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]"
      style={{ minHeight: heightPx }}
    >
      <p>{t("charts.noDataInRange")}</p>
      <p className="text-xs text-[var(--fg-faint)]">{t("charts.tryOtherRange")}</p>
    </div>
  ) : (
    <div className="w-full min-w-0" data-chart-export-plot style={{ height: heightPx }}>
      <AdaptiveTimeSeriesChart
        rows={chartData}
        series={series.map((s) => ({ key: s.dataKey, label: displayLabelsByDataKey[s.dataKey] ?? s.label, color: s.color, axisId: s.yAxisId ?? "left", hidden: isSeriesHidden(s.dataKey) }))}
        axes={[
          { id: "left", label: leftAxisLabel },
          ...(hasRight ? [{ id: "right", label: rightAxisLabel, side: "right" as const }] : []),
        ]}
        domain={[startMs, endMs]}
        resetKey={JSON.stringify([zone, presetId, customStartStr, customEndStr, series.map((s) => [s.path, s.dataKey, s.yAxisId])])}
        height={heightPx}
        formatTime={fmtTime}
        formatValue={(value, key) => formatNumber(value, { maximumFractionDigits: 2 }, formatLocale) + (unitByDataKey[key] ? ` ${unitByDataKey[key]}` : "")}
      />
    </div>
  );

  return (
    <div className={embedded ? CHART_CARD_EMBEDDED_CLASS : CHART_CARD_CLASS}>
      {!embedded && (showCardHeading || meta.updatedAt) ? (
        <div
          className={`flex flex-wrap items-end justify-between gap-2${showCardHeading ? " mb-3" : " mb-2"}`}
        >
          {showCardHeading ? (
            <div>
              {title?.trim() ? (
                <h2 className="text-sm font-medium text-[var(--fg-strong)]">{title}</h2>
              ) : null}
              {subtitle?.trim() ? (
                <p className="text-xs text-[var(--fg-muted)]">{subtitle}</p>
              ) : null}
            </div>
          ) : null}
          {meta.updatedAt ? (
            <p className="text-xs text-[var(--fg-faint)]">
              {t("charts.sourceUpdatedAt")}{" "}
              <time dateTime={meta.updatedAt}>{fmtTime(new Date(meta.updatedAt).getTime())}</time>
            </p>
          ) : null}
        </div>
      ) : null}

      {!embedded && showTimeControls ? (
        <TimeRangeToolbar
          presetId={internalRange.presetId}
          applyPreset={applyPreset}
          customStartStr={internalRange.customStartStr}
          setCustomStartStr={setCustomStartStr}
          customEndStr={internalRange.customEndStr}
          setCustomEndStr={setCustomEndStr}
          rangeLabel={rangeLabel}
        />
      ) : null}

      {pngExportError ? <p role="alert" className={`mb-2 ${CHART_ERROR_BANNER_CLASS}`}>{pngExportError}</p> : null}
      <div
        ref={chartExportRef}
        className={
          embedded
            ? "stats-stat-chart-surface flex min-h-0 flex-col rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-sm)] sm:p-4"
            : "flex min-h-0 flex-col"
        }
      >
        {partialWarning && !loading ? <p role="status" className="mb-2 text-xs text-[var(--fg-muted)]">{partialWarning}</p> : null}
        {chartPlot}
        {legendItems.length > 0 && chartData.length > 0 ? (
          <div className="mt-1 shrink-0" data-chart-export-legend>
            <ClickableSeriesLegend
              className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
              items={legendItems}
              hiddenKeys={hiddenKeys}
              onToggle={toggleKey}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
