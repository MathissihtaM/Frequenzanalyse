"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
  CHART_ACTUAL_STROKE,
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_DELTA_STROKE,
  CHART_ERROR_BANNER_CLASS,
  CHART_GRID_CLASS,
  CHART_TOOLTIP_SURFACE_CLASS,
} from "@/components/charts/ChartTooltip";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  entsoeLocalizedDisplayTitlesJoined,
  type EntsoeScalarSeriesDoc,
} from "@/lib/entsoe-series";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import {
  averageByHourDetailed,
  buildForecastActualDeltaRowsFromBuckets,
  scalarPointsFromDoc,
  sumHourlyBucketsIntersection,
  type ForecastActualDeltaRow,
} from "@/lib/hourly-merge";
import { formatLocalDateTimeShort, formatNumber } from "@/lib/i18n/format";
import { useLocale, useTranslations, useFormatLocale } from "@/lib/i18n/locale-context";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";

export type ForecastActualDeltaChartProps = {
  title: string;
  subtitle?: string;
  description?: string;
  forecastPaths: readonly string[];
  actualPaths: readonly string[];
  forecastLegendFallback?: string;
  actualLegendFallback?: string;
  /** Statistik-Seiten: i18n-Fallbacks statt Blob-`title` in Legende/Tooltip. */
  preferConfigLabels?: boolean;
  heightPx?: number;
  className?: string;
};

const DELTA_KEY = "deltaMw";

const QUALITY_REASON_KEYS: Record<string, string> = {
  non_finite: "charts.qualityReason.nonFinite",
  incomplete_hour: "charts.qualityReason.incompleteHour",
  negative_generation: "charts.qualityReason.negativeGeneration",
  implausible_level: "charts.qualityReason.implausibleLevel",
  gesamt_mismatch: "charts.qualityReason.gesamtMismatch",
  extreme_delta: "charts.qualityReason.extremeDelta",
};

export default function ForecastActualDeltaChart({
  title,
  subtitle,
  description,
  forecastPaths,
  actualPaths,
  forecastLegendFallback,
  actualLegendFallback,
  preferConfigLabels = false,
  heightPx = 360,
  className,
}: ForecastActualDeltaChartProps) {
  const t = useTranslations();
  const { locale } = useLocale();
  const formatLocale = useFormatLocale();
  const resolvedSubtitle = subtitle ?? t("charts.forecastActualDeltaSubtitle");
  const resolvedForecastFallback = forecastLegendFallback ?? t("charts.forecastLegendFallback");
  const resolvedActualFallback = actualLegendFallback ?? t("charts.actualLegendFallback");
  const [rows, setRows] = useState<ForecastActualDeltaRow[]>([]);
  const [meta, setMeta] = useState<{ updatedAt?: string; qualityFilteredHours?: number }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docsByPath, setDocsByPath] = useState<Record<string, EntsoeScalarSeriesDoc>>({});
  const forecastLegend = useMemo(
    () =>
      preferConfigLabels
        ? resolvedForecastFallback
        : entsoeLocalizedDisplayTitlesJoined(
            forecastPaths.map((p) => docsByPath[p]),
            " · ",
            resolvedForecastFallback,
            locale,
          ),
    [
      preferConfigLabels,
      docsByPath,
      forecastPaths,
      resolvedForecastFallback,
      locale,
    ],
  );
  const actualLegend = useMemo(
    () =>
      preferConfigLabels
        ? resolvedActualFallback
        : entsoeLocalizedDisplayTitlesJoined(
            actualPaths.map((p) => docsByPath[p]),
            " · ",
            resolvedActualFallback,
            locale,
          ),
    [
      preferConfigLabels,
      docsByPath,
      actualPaths,
      resolvedActualFallback,
      locale,
    ],
  );

  const blobPaths = useMemo(
    () => [...forecastPaths, ...actualPaths],
    [forecastPaths, actualPaths],
  );
  const lookaheadMs = useMaxLookaheadMs(blobPaths);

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

  const pathsKey = blobPaths.join("\0");

  useEffect(() => {
    let cancelled = false;
    const { from, to } = isoRangeForEntsoeBlob({
      presetId,
      customStartStr,
      customEndStr,
      lookaheadMs,
    });

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const entries = await fetchEntsoeBlobs([...blobPaths], { from, to });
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

        const missing = blobPaths.filter((p) => !byPath.has(p));
        if (missing.length > 0) {
          const firstFail = entries.find((e) => !e.ok);
          setDocsByPath({});
          setError(
            firstFail?.json?.error ??
              t("charts.missingData", { paths: missing.join(", ") }),
          );
          setRows([]);
          setLoading(false);
          return;
        }

        const docsRecord: Record<string, EntsoeScalarSeriesDoc> = {};
        for (const [path, doc] of byPath) {
          docsRecord[path] = doc;
        }
        setDocsByPath(docsRecord);

        const forecastMap = sumHourlyBucketsIntersection(
          forecastPaths.map((p) => averageByHourDetailed(scalarPointsFromDoc(byPath.get(p)!))),
        );
        const actualMap = sumHourlyBucketsIntersection(
          actualPaths.map((p) => averageByHourDetailed(scalarPointsFromDoc(byPath.get(p)!))),
        );

        const built = buildForecastActualDeltaRowsFromBuckets(forecastMap, actualMap, {
          forecastPaths,
          actualPaths,
        });
        setRows(built);
        setMeta({
          updatedAt: latestUpdated,
          qualityFilteredHours: built.filter((r) => r.qualityFiltered).length,
        });
        setError(null);
      } catch (e) {
        if (!cancelled) {
          setDocsByPath({});
          setError(e instanceof Error ? e.message : t("charts.loadFailed"));
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (presetId === "custom") {
      const timer = setTimeout(() => void run(), 450);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    presetId,
    customStartStr,
    customEndStr,
    lookaheadMs,
    pathsKey,
    blobPaths,
    forecastPaths,
    actualPaths,
    t,
  ]);

  const fmtTime = useMemo(
    () => (ms: number) => formatLocalDateTimeShort(ms, formatLocale),
    [formatLocale],
  );
  const deltaLegend = t("charts.deltaLegend");
  const chartData = filteredPoints as ForecastActualDeltaRow[];
  const deltaLabelsByKey = useMemo(
    () => ({ [DELTA_KEY]: deltaLegend }),
    [deltaLegend],
  );
  const { isSeriesHidden, legendProps } = useSeriesLegendToggle([DELTA_KEY], {
    labelsByDataKey: deltaLabelsByKey,
  });
  const qualityReasonLabel = (reason: string) => {
    const key = QUALITY_REASON_KEYS[reason];
    return key ? t(key as "charts.qualityReason.nonFinite") : reason;
  };

  return (
    <div className={className ?? CHART_CARD_CLASS}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-[var(--fg-strong)]">{title}</h2>
          {description ? (
            <p className="text-xs text-[var(--fg-muted)]">{description}</p>
          ) : resolvedSubtitle ? (
            <p className="text-xs text-[var(--fg-muted)]">{resolvedSubtitle}</p>
          ) : null}
          {!loading && !error && (meta.qualityFilteredHours ?? 0) > 0 ? (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              {t("charts.qualityFilteredHours", { count: meta.qualityFilteredHours ?? 0 })}
            </p>
          ) : null}
        </div>
        {meta.updatedAt ? (
          <p className="text-xs text-[var(--fg-faint)]">
            {t("charts.dataAsOf")}{" "}
            <time dateTime={meta.updatedAt}>{fmtTime(new Date(meta.updatedAt).getTime())}</time>
          </p>
        ) : null}
      </div>

      {!loading && !error && rows.length > 0 ? (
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
      ) : rows.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-[var(--fg-muted)]"
          style={{ height: heightPx }}
        >
          {t("charts.noForecastActualOverlap")}
        </div>
      ) : chartData.length === 0 ? (
        <div
          className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]"
          style={{ minHeight: heightPx }}
        >
          <p>{t("charts.noCommonHours")}</p>
        </div>
      ) : (
        <div className="w-full min-w-0" style={{ height: heightPx }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                width={52}
                stroke={CHART_AXIS_STROKE}
                tick={{ fontSize: 11, fill: CHART_AXIS_STROKE }}
                label={{
                  value: t("units.mw"),
                  angle: -90,
                  position: "insideLeft",
                  style: { fill: CHART_AXIS_STROKE, fontSize: 11 },
                }}
              />
              <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="4 4" />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as ForecastActualDeltaRow | undefined;
                  if (!row) return null;
                  const header =
                    typeof label === "number" && Number.isFinite(label)
                      ? fmtTime(label)
                      : "";
                  const deltaPrefix = row.deltaMw > 0 ? "+" : "";
                  return (
                    <div className={CHART_TOOLTIP_SURFACE_CLASS}>
                      {header ? (
                        <p className="mb-1.5 border-b border-[var(--border-default)] pb-1.5 font-medium text-[var(--fg-strong)]">
                          {header}
                        </p>
                      ) : null}
                      {row.qualityFiltered ? (
                        <p className="mb-1.5 text-amber-800 dark:text-amber-200">
                          {t("charts.qualityFilteredDisplay", {
                            reason: qualityReasonLabel(row.qualityReason ?? ""),
                          })}
                          {row.rawDeltaMw != null ? (
                            <>
                              {t("charts.rawDelta")}{" "}
                              {row.rawDeltaMw > 0 ? "+" : ""}
                              {formatNumber(row.rawDeltaMw, { maximumFractionDigits: 0 }, formatLocale)} MW
                            </>
                          ) : null}
                        </p>
                      ) : null}
                      <ul className="space-y-1">
                        <li className="flex items-center gap-2 tabular-nums">
                          <span
                            aria-hidden
                            className="inline-block h-2 w-2 shrink-0 rounded-full"
                            style={{ background: CHART_DELTA_STROKE }}
                          />
                          <span className="text-[var(--fg-muted)]">{deltaLegend}</span>
                          <span className="ml-auto font-medium text-[var(--fg-strong)]">
                            {deltaPrefix}
                            {formatNumber(row.deltaMw, { maximumFractionDigits: 1 }, formatLocale)} MW
                          </span>
                        </li>
                        <li className="flex items-center gap-2 tabular-nums">
                          <span
                            aria-hidden
                            className="inline-block h-2 w-2 shrink-0 rounded-full bg-[var(--fg-faint)]"
                          />
                          <span className="truncate text-[var(--fg-muted)]">
                            {forecastLegend}
                          </span>
                          <span className="ml-auto font-medium text-[var(--fg-strong)]">
                            {formatNumber(row.forecastMw, { maximumFractionDigits: 1 }, formatLocale)} MW
                          </span>
                        </li>
                        <li className="flex items-center gap-2 tabular-nums">
                          <span
                            aria-hidden
                            className="inline-block h-2 w-2 shrink-0 rounded-full"
                            style={{ background: CHART_ACTUAL_STROKE }}
                          />
                          <span className="truncate text-[var(--fg-muted)]">
                            {actualLegend}
                          </span>
                          <span className="ml-auto font-medium text-[var(--fg-strong)]">
                            {formatNumber(row.actualMw, { maximumFractionDigits: 1 }, formatLocale)} MW
                          </span>
                        </li>
                      </ul>
                    </div>
                  );
                }}
                contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
              />
              <Legend {...legendProps} />
              <Line
                type="monotone"
                dataKey={DELTA_KEY}
                name={deltaLegend}
                stroke={CHART_DELTA_STROKE}
                strokeWidth={1.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
                hide={isSeriesHidden(DELTA_KEY)}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
