"use client";
import "@/lib/i18n/ns/figures";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { NeighborIso3 } from "@/figures/types";
import ChartTooltip, {
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
  makeMwFormatter,
  CHART_ACTUAL_STROKE,
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_ERROR_BANNER_CLASS,
  CHART_FLOW_IMPORT_STROKE,
  CHART_FLOW_NET_STROKE,
  CHART_GRID_CLASS,
} from "@/components/charts/ChartTooltip";
import ClickableSeriesLegend from "@/components/charts/ClickableSeriesLegend";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchBorderFlowDetailBlobs } from "@/lib/fetch-border-flow-detail";
import { fetchEntsoeBlobs, type FetchEntsoeBlobsOptions, type EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import {
  allPhysicalFlowBlobPaths,
  mergedPhysicalFlowGesamtDeFromBlobEntries,
  mergedPhysicalFlowGesamtForZoneFromBlobEntries,
  mergedPhysicalFlowSeriesFromBlobEntries,
  mergedPhysicalFlowSeriesForCounterpart,
  physicalFlowBlobPathsForCounterpart,
  physicalFlowBlobPathsForNeighbor,
  physicalFlowBlobPathsForZone,
} from "@/lib/physical-flows-aggregate";
import type { SyncZoneCode } from "@/lib/zone-labels";
import { DEFAULT_ZONE, normalizeZone } from "@/lib/zone-labels";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { formatLocalDateTimeShort, formatNumber } from "@/lib/i18n/format";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { translate } from "@/lib/i18n/translate";

export type NeighborFlowRow = {
  t: number;
  exportMw: number | null;
  importMw: number | null;
  /** Export − Import (MW); nur `null`, wenn weder Export noch Import am Zeitstempel. */
  netMw: number | null;
};

function combineExportImport(
  exp: { t: number; mw: number }[],
  imp: { t: number; mw: number }[],
): NeighborFlowRow[] {
  const expM = new Map(exp.map((p) => [p.t, p.mw]));
  const impM = new Map(imp.map((p) => [p.t, p.mw]));
  const times = new Set([...expM.keys(), ...impM.keys()]);
  return [...times]
    .sort((a, b) => a - b)
    .map((t) => {
      const e = expM.has(t) ? expM.get(t)! : null;
      const i = impM.has(t) ? impM.get(t)! : null;
      const hasAny = e != null || i != null;
      return {
        t,
        exportMw: e,
        importMw: i,
        netMw: hasAny ? (e ?? 0) - (i ?? 0) : null,
      };
    });
}

export type NeighborPhysicalFlowsChartProps =
  | { neighbor: NeighborIso3; gesamtDe?: false; focusZone?: never; counterpart?: never }
  | { gesamtDe: true; focusZone?: SyncZoneCode; neighbor?: never; counterpart?: never }
  | { focusZone: SyncZoneCode; counterpart: SyncZoneCode; neighbor?: never; gesamtDe?: false };

function isGesamtDe(
  p: NeighborPhysicalFlowsChartProps,
): p is { gesamtDe: true; focusZone?: SyncZoneCode } {
  return p.gesamtDe === true;
}

function isCounterpartMode(
  p: NeighborPhysicalFlowsChartProps,
): p is { focusZone: SyncZoneCode; counterpart: SyncZoneCode } {
  return "counterpart" in p && p.counterpart != null;
}

function meanDefined(get: (r: NeighborFlowRow) => number | null, rows: NeighborFlowRow[]): number | null {
  const vs = rows.map(get).filter((v): v is number => v != null && Number.isFinite(v));
  if (vs.length === 0) return null;
  return vs.reduce((a, b) => a + b, 0) / vs.length;
}

function formatAvgMw(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${formatNumber(n, { maximumFractionDigits: 1 })} MW`;
}

export default function NeighborPhysicalFlowsChart(props: NeighborPhysicalFlowsChartProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const gesamt = isGesamtDe(props);
  const counterpartMode = isCounterpartMode(props);
  const neighbor = !gesamt && !counterpartMode ? props.neighbor : null;
  const focusZone = gesamt
    ? normalizeZone(props.focusZone)
    : counterpartMode
      ? props.focusZone
      : DEFAULT_ZONE;
  const counterpart = counterpartMode ? props.counterpart : null;
  const [rows, setRows] = useState<NeighborFlowRow[]>([]);
  const [meta, setMeta] = useState<{ updatedAt?: string }>({});
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fullEntriesRef = useRef<EntsoeBlobFetchEntry[] | null>(null);
  const FLOW_SERIES = ["exportMw", "importMw", "netMw"] as const;
  const { isSeriesHidden, toggleKey, hiddenKeys } = useSeriesLegendToggle(FLOW_SERIES);

  const paths = useMemo(() => {
    if (counterpartMode && counterpart) {
      return physicalFlowBlobPathsForCounterpart(focusZone, counterpart);
    }
    if (gesamt) {
      return focusZone === DEFAULT_ZONE
        ? allPhysicalFlowBlobPaths()
        : physicalFlowBlobPathsForZone(focusZone);
    }
    return physicalFlowBlobPathsForNeighbor(neighbor!);
  }, [gesamt, counterpartMode, focusZone, counterpart, neighbor]);
  const lookaheadMs = useMaxLookaheadMs(paths);
  const hasRowsRef = useRef(false);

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
  } = useTimeRangeFilter(rows, "30d", lookaheadMs);

  const blobZone = focusZone !== DEFAULT_ZONE ? focusZone : undefined;
  const loadEntries = useCallback((options: Omit<FetchEntsoeBlobsOptions, "zone">) => {
    if (counterpartMode && counterpart) return fetchBorderFlowDetailBlobs(focusZone, counterpart, options);
    return fetchEntsoeBlobs(paths, {...options, zone: blobZone});
  }, [counterpartMode, counterpart, focusZone, paths, blobZone]);


  const applyEntries = useCallback(
    (entries: EntsoeBlobFetchEntry[]) => {
      const { export: ex, import: im, updatedAt } = counterpartMode && counterpart
        ? mergedPhysicalFlowSeriesForCounterpart(focusZone, counterpart, entries)
        : gesamt
          ? focusZone === DEFAULT_ZONE
            ? mergedPhysicalFlowGesamtDeFromBlobEntries(entries)
            : mergedPhysicalFlowGesamtForZoneFromBlobEntries(focusZone, entries)
          : mergedPhysicalFlowSeriesFromBlobEntries(neighbor!, entries);
      if (!ex.length && !im.length) {
        const firstErr = entries.find((e) => !e.ok && e.json?.error)?.json?.error;
        setError(
          typeof firstErr === "string"
            ? firstErr
            : translate("figures.flowsNoUsablePoints", locale),
        );
        setRows([]);
        setMeta({});
        return false;
      }
      const next = combineExportImport(ex, im);
      hasRowsRef.current = next.length > 0;
      setRows(next);
      setMeta({ updatedAt });
      setError(null);
      return true;
    },
    [gesamt, counterpartMode, neighbor, locale, focusZone, counterpart],
  );

  useEffect(() => {
    fullEntriesRef.current = null;
    hasRowsRef.current = false;
  }, [paths]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (paths.length === 0) {
        if (!cancelled) {
          setError(
            gesamt
              ? translate("figures.flowsNoBorderMeta", locale)
              : translate("figures.flowsNoSeriesForCountry", locale),
          );
          setRows([]);
          setMeta({});
          setLoading(false);
          setLoadingHistory(false);
        }
        return;
      }

      if (fullEntriesRef.current && presetId !== "custom") {
        applyEntries(fullEntriesRef.current);
        setLoading(false);
        setLoadingHistory(false);
        return;
      }

      setError(null);

      if (presetId === "all") {
        const { from, to } = isoRangeForEntsoeBlob({
          presetId: "30d",
          customStartStr: "",
          customEndStr: "",
          lookaheadMs,
        });
        setLoading(!hasRowsRef.current);
        try {
          const quick = await loadEntries({ from, to });
          if (cancelled) return;
          applyEntries(quick);
          setLoading(false);

          setLoadingHistory(true);
          const full = await loadEntries({
            onProgress: (partial) => {
              if (!cancelled) applyEntries(partial);
            },
          });
          if (cancelled) return;
          fullEntriesRef.current = full;
          applyEntries(full);
        } catch (e) {
          if (!cancelled) {
            setError(e instanceof Error ? e.message : translate("charts.loadFailed", locale));
            if (!hasRowsRef.current) setRows([]);
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
            setLoadingHistory(false);
          }
        }
        return;
      }

      const { from, to } = isoRangeForEntsoeBlob({
        presetId,
        customStartStr,
        customEndStr,
        lookaheadMs,
      });
      setLoading(true);
      try {
        const entries = await loadEntries({ from, to });
        if (cancelled) return;
        applyEntries(entries);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : translate("charts.loadFailed", locale));
          setRows([]);
        }
      } finally {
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
    return () => {
      cancelled = true;
    };
  }, [gesamt, counterpartMode, neighbor, paths, presetId, customStartStr, customEndStr, lookaheadMs, applyEntries, locale, loadEntries]);

  const fmtTime = useMemo(() => (ms: number) => formatLocalDateTimeShort(ms), []);

  const chartData = filteredPoints;
  const hasAnyLine = FLOW_SERIES.some((k) => !isSeriesHidden(k));

  const rangeAverages = useMemo(() => {
    if (chartData.length === 0) return null;
    return {
      export: meanDefined((r) => r.exportMw, chartData),
      import: meanDefined((r) => r.importMw, chartData),
      net: meanDefined((r) => r.netMw, chartData),
    };
  }, [chartData]);

  return (
    <div className={CHART_CARD_CLASS}>
      {meta.updatedAt ? (
        <div className="mb-3 text-right text-xs text-[var(--fg-faint)]">
          {t("charts.dataAsOf")}{" "}
          <time dateTime={meta.updatedAt}>{fmtTime(new Date(meta.updatedAt).getTime())}</time>
        </div>
      ) : null}

      {!loading && !error && rows.length > 0 ? (
        <>
          <TimeRangeToolbar
            presetId={presetId}
            applyPreset={applyPreset}
            customStartStr={customStartStr}
            setCustomStartStr={setCustomStartStr}
            customEndStr={customEndStr}
            setCustomEndStr={setCustomEndStr}
            rangeLabel={rangeLabel}
          />
          {loadingHistory ? (
            <p className="mt-2 text-xs text-[var(--fg-muted)]" role="status">
              {t("figures.flowsLoadingHistory")}
            </p>
          ) : null}
          {rangeAverages ? (
            <div
              className="mt-3 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 py-2"
              role="status"
              aria-label={t("figures.flowsAverageAria", {
                export: formatAvgMw(rangeAverages.export),
                import: formatAvgMw(rangeAverages.import),
                net: formatAvgMw(rangeAverages.net),
              })}
            >
              <p className="mb-2 text-xs font-medium text-[var(--fg-muted)]">{t("figures.flowsAverage")}</p>
              <div className="flex flex-col gap-1.5 text-xs tabular-nums text-[var(--fg-default)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: CHART_ACTUAL_STROKE }}
                    aria-hidden
                  />
                  <span className="text-[var(--fg-muted)]">{t("figures.flowsExport")}</span>{" "}
                  <span className="font-medium">{formatAvgMw(rangeAverages.export)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: CHART_FLOW_IMPORT_STROKE }}
                    aria-hidden
                  />
                  <span className="text-[var(--fg-muted)]">{t("figures.flowsImport")}</span>{" "}
                  <span className="font-medium">{formatAvgMw(rangeAverages.import)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: CHART_FLOW_NET_STROKE }}
                    aria-hidden
                  />
                  <span className="text-[var(--fg-muted)]">{t("figures.flowsNet")}</span>{" "}
                  <span className="font-medium">{formatAvgMw(rangeAverages.net)}</span>
                </span>
              </div>
            </div>
          ) : null}
          <ClickableSeriesLegend
            className={[
              "flex flex-wrap items-center gap-x-4 gap-y-2",
              rangeAverages != null ? "mt-8" : "mt-3",
            ].join(" ")}
            items={[
              { key: "exportMw", label: t("figures.flowsExport"), color: CHART_ACTUAL_STROKE },
              { key: "importMw", label: t("figures.flowsImport"), color: CHART_FLOW_IMPORT_STROKE },
              { key: "netMw", label: t("figures.flowsNetLegend"), color: CHART_FLOW_NET_STROKE },
            ]}
            hiddenKeys={hiddenKeys}
            onToggle={toggleKey}
          />
        </>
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
      ) : rows.length === 0 ? (
        <div className="flex h-[320px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("figures.flowsNoMeasurements")}
        </div>
      ) : chartData.length === 0 ? (
        <div className="mt-8 flex min-h-[320px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
          <p>{t("charts.noDataInRange")}</p>
          <p className="text-xs text-[var(--fg-faint)]">{t("charts.tryOtherRange")}</p>
        </div>
      ) : (
        <div className="mt-10 w-full">
          {!hasAnyLine ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
              <p>{t("figures.flowsNoLineVisible")}</p>
              <p className="text-xs text-[var(--fg-faint)]">{t("figures.flowsLegendToggleHint")}</p>
            </div>
          ) : (
            <div className="h-[360px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className={CHART_GRID_CLASS} />
                  <XAxis
                    type="number"
                    dataKey="t"
                    domain={[startMs, endMs]}
                    allowDataOverflow
                    tickFormatter={fmtTime}
                    minTickGap={28}
                    stroke={CHART_AXIS_STROKE}
                    tick={{ fontSize: 11, fill: CHART_AXIS_STROKE }}
                  />
                  <YAxis
                    width={48}
                    tickFormatter={(v) => `${v}`}
                    stroke={CHART_AXIS_STROKE}
                    tick={{ fontSize: 11, fill: CHART_AXIS_STROKE }}
                    label={{
                      value: "MW",
                      angle: -90,
                      position: "insideLeft",
                      style: { fill: CHART_AXIS_STROKE, fontSize: 11 },
                    }}
                  />
                  <Tooltip
                    content={(props) => (
                      <ChartTooltip
                        {...props}
                        fmtTime={fmtTime}
                        formatValue={makeMwFormatter({
                          maximumFractionDigits: 1,
                          suffix: " MW",
                        })}
                      />
                    )}
                    contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
                  />
                  <Line
                    type="monotone"
                    dataKey="exportMw"
                    name={t("figures.flowsExport")}
                    stroke={CHART_ACTUAL_STROKE}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                    hide={isSeriesHidden("exportMw")}
                  />
                  <Line
                    type="monotone"
                    dataKey="importMw"
                    name={t("figures.flowsImport")}
                    stroke={CHART_FLOW_IMPORT_STROKE}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                    hide={isSeriesHidden("importMw")}
                  />
                  <Line
                    type="monotone"
                    dataKey="netMw"
                    name={t("figures.flowsNetLegend")}
                    stroke={CHART_FLOW_NET_STROKE}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                    hide={isSeriesHidden("netMw")}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
