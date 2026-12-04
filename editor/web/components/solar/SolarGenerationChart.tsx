"use client";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useRef, useState } from "react";
import AdaptiveTimeSeriesChart from "@/components/charts/AdaptiveTimeSeriesChart";

import {
  CHART_CARD_CLASS,
  CHART_ERROR_BANNER_CLASS,
} from "@/components/charts/ChartTooltip";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  entsoeBlobTitle,
  entsoeLocalizedDisplayTitle,
  type EntsoeScalarSeriesDoc,
  seriesPointsFromDoc,
} from "@/lib/entsoe-series";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { SOLAR_PSR_COLOR } from "@/lib/generation-source-colors";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useZone } from "@/lib/zone/zone-context";
import { chartExportBackground, collectChartPlotSvgs, downloadCsv, exportSvgsAsPng } from "@/lib/svg-export";
import { exportChartAsSvg } from "@/lib/chart-vector-export";
import { chartExportLabels } from "@/lib/chart-export-labels";
import { statChartExportFilename, type StatChartExportHandle } from "@/lib/stat-chart-export";
import { operationText } from "@/lib/i18n/operations";

const PV_ACTUAL_PATH = "generation/actual/B16.json";

type SolarGenProps = {
  /** Blob-`title` für die Statistik-Seitenüberschrift, sonst `null`. */
  onResolvedTitle?: (t: string | null) => void;
  onExportHandleChange?: (handle: StatChartExportHandle | null) => void;
};

export default function SolarGenerationChart({ onResolvedTitle, onExportHandleChange }: SolarGenProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const chartHeadingFallback = t("figures.solarChartHeadingFallback");
  const lineNameFallback = t("figures.solarLineFallback");
  const [points, setPoints] = useState<{ t: number; mw: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seriesDoc, setSeriesDoc] = useState<EntsoeScalarSeriesDoc | null>(null);
  const chartExportRef = useRef<HTMLDivElement>(null);
  const [pngExporting, setPngExporting] = useState(false);
  const [svgExporting, setSvgExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const chartHeading = useMemo(
    () => entsoeLocalizedDisplayTitle(seriesDoc, chartHeadingFallback, locale),
    [seriesDoc, chartHeadingFallback, locale],
  );
  const lineLegendName = useMemo(
    () => entsoeLocalizedDisplayTitle(seriesDoc, lineNameFallback, locale),
    [seriesDoc, lineNameFallback, locale],
  );

  const lookaheadMs = useMaxLookaheadMs([PV_ACTUAL_PATH]);

  const {
    presetId,
    applyPreset,
    customStartStr,
    setCustomStartStr,
    customEndStr,
    setCustomEndStr,
    startMs,
    endMs,
    filteredPoints,
    rangeLabel,
  } = useTimeRangeFilter(points, "30d", lookaheadMs);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let hasPoints = false;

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
      }
      try {
        const [entry] = await fetchEntsoeBlobs([PV_ACTUAL_PATH], { from, to, zone });
        const json = entry?.json;

        if (cancelled) return;

        if (!entry?.ok || !json) {
          if (background && hasPoints) return;
          onResolvedTitle?.(null);
          setSeriesDoc(null);
          setError(
            (typeof json?.error === "string" ? json.error : null) ??
              t("figures.solarDataNotLoaded", { status: entry?.status ?? "?" }),
          );
          setPoints([]);
          setLoading(false);
          return;
        }

        const doc = json as EntsoeScalarSeriesDoc;
        const pts = seriesPointsFromDoc(doc);
        if (background && hasPoints && pts.length === 0) return;
        hasPoints = pts.length > 0;
        setSeriesDoc(doc);
        const blobTitle = entsoeBlobTitle(doc);
        onResolvedTitle?.(blobTitle ? entsoeLocalizedDisplayTitle(doc, "", locale) : null);

        setPoints(pts);
        setError(null);
      } catch (e) {
        if (!cancelled) {
          if (background && hasPoints) return;
          onResolvedTitle?.(null);
          setSeriesDoc(null);
          setError(e instanceof Error ? e.message : t("charts.loadFailed"));
          setPoints([]);
        }
      } finally {
        inFlight = false;
        if (!cancelled) setLoading(false);
      }
    };

    if (presetId === "custom") {
      const t = setTimeout(() => {
        void run();
      }, 450);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    void run();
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
  }, [presetId, customStartStr, customEndStr, lookaheadMs, onResolvedTitle, zone, locale, t]);

  const fmtTime = useMemo(() => (ms: number) => formatLocalDateTimeShort(ms), []);

  const chartData = filteredPoints;
  const latestObservation = points.at(-1)?.t;
  const exportHandle = useMemo((): StatChartExportHandle | null => {
    if (loading || error || !chartData.length) return null;
    const fileBase = statChartExportFilename("generation_solar");
    const legendItems = [{ key: "mw", label: lineLegendName, color: SOLAR_PSR_COLOR }];
    return {
      canExport: true, pngExporting, svgExporting,
      exportCsv: () => downloadCsv(`${fileBase}.csv`, [operationText("downloadTimestamp", undefined, locale), `${lineLegendName} (MW)`], chartData.map((row) => [new Date(row.t).toISOString(), row.mw])),
      exportPng: async () => {
        const container = chartExportRef.current; if (!container) return;
        setPngExporting(true); setExportError(null);
        try {
          const ok = await exportSvgsAsPng(collectChartPlotSvgs(container), `${fileBase}.png`, { backgroundColor: chartExportBackground(container), legendItems, typographyContainer: container, branding: { logoUrl: "/branding/powermonitor-mark-light.png", text: "powermonitor.net" } });
          if (!ok) setExportError(chartExportLabels(locale).failed);
        } catch { setExportError(chartExportLabels(locale).failed); }
        finally { setPngExporting(false); }
      },
      exportSvg: async () => {
        const container = chartExportRef.current; if (!container) return;
        setSvgExporting(true); setExportError(null);
        try {
          const ok = await exportChartAsSvg(container, `${fileBase}.svg`, { legendItems, brandingText: "powermonitor.net" });
          if (!ok) setExportError(chartExportLabels(locale).failed);
        } catch { setExportError(chartExportLabels(locale).failed); }
        finally { setSvgExporting(false); }
      },
    };
  }, [loading, error, chartData, lineLegendName, locale, pngExporting, svgExporting]);
  useEffect(() => {
    onExportHandleChange?.(exportHandle);
    return () => onExportHandleChange?.(null);
  }, [exportHandle, onExportHandleChange]);

  return (
    <div ref={chartExportRef} className={CHART_CARD_CLASS}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-[var(--fg-strong)]">{chartHeading}</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            {t("figures.solarChartDesc")}
          </p>
        </div>
        {latestObservation != null ? (
          <p className="text-xs text-[var(--fg-faint)]">
            {t("charts.dataAsOf")}{" "}
            <time dateTime={new Date(latestObservation).toISOString()}>{fmtTime(latestObservation)}</time>
          </p>
        ) : null}
      </div>

      {!loading && !error && points.length > 0 ? (
        <TimeRangeToolbar
          presetId={presetId}
          applyPreset={applyPreset}
          customStartStr={customStartStr}
          setCustomStartStr={setCustomStartStr}
          customEndStr={customEndStr}
          setCustomEndStr={setCustomEndStr}
          rangeLabel={rangeLabel}
        />
      ) : null}

      {loading ? (
        <div className="flex h-[320px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("charts.loadingSeries")}
        </div>
      ) : error ? (
        <div className={CHART_ERROR_BANNER_CLASS}>
          <strong className="font-medium">{t("charts.cannotDisplay")}</strong>{" "}
          <span className="opacity-90">{dataLoadFailedMessage(error)}</span>
        </div>
      ) : points.length === 0 ? (
        <div className="flex h-[320px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("figures.solarNoMeasurements")}
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
          <p>{t("charts.noDataInRange")}</p>
          <p className="text-xs text-[var(--fg-faint)]">
            {t("charts.tryOtherRange")}
          </p>
        </div>
      ) : (
        <AdaptiveTimeSeriesChart
          rows={chartData}
          series={[{ key: "mw", label: lineLegendName, color: SOLAR_PSR_COLOR, axisId: "power" }]}
          axes={[{ id: "power", label: "MW" }]}
          domain={[startMs, endMs]}
          resetKey={JSON.stringify([zone, presetId, customStartStr, customEndStr])}
          height={360}
          formatTime={fmtTime}
          formatValue={(value) => `${value.toLocaleString(locale, { maximumFractionDigits: 2 })} MW`}
        />
      )}
      {exportError ? <p role="alert" className="mt-2 text-xs text-amber-700 dark:text-amber-300">{exportError}</p> : null}
    </div>
  );
}
