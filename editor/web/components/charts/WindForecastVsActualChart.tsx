"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import ChartTooltip, {
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
  makeMwFormatter,
  CHART_ACTUAL_STROKE,
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_ERROR_BANNER_CLASS,
  CHART_FORECAST_STROKE,
  CHART_GRID_CLASS,
} from "@/components/charts/ChartTooltip";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  entsoeLocalizedDisplayTitlesJoined,
  type EntsoeScalarSeriesDoc,
} from "@/lib/entsoe-series";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { useLocale, useTranslations, useFormatLocale } from "@/lib/i18n/locale-context";
import {
  averageByHour,
  mergeHourlyMapsToRowsIntersection,
  scalarPointsFromDoc,
  sumHourlyMapsIntersection,
} from "@/lib/hourly-merge";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";

const FORECAST_PATHS = [
  "generation/forecast/wind_onshore_day_ahead.json",
  "generation/forecast/wind_offshore_day_ahead.json",
] as const;

const ACTUAL_PATHS = ["generation/actual/B18.json", "generation/actual/B19.json"] as const;

type Row = { t: number; forecastMw?: number; actualMw?: number };

type Props = {
  /** Statistik-Seiten: i18n-Fallbacks statt Blob-`title` in Legende/Tooltip. */
  preferConfigLabels?: boolean;
};

export default function WindForecastVsActualChart({
  preferConfigLabels = true,
}: Props = {}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const formatLocale = useFormatLocale();
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ updatedAt?: string }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const forecastFallback = t("charts.forecastLegendFallback");
  const actualFallback = t("charts.actualLegendFallback");
  const [docsByPath, setDocsByPath] = useState<Record<string, EntsoeScalarSeriesDoc>>({});
  const forecastLegend = useMemo(
    () =>
      preferConfigLabels
        ? forecastFallback
        : entsoeLocalizedDisplayTitlesJoined(
            FORECAST_PATHS.map((p) => docsByPath[p]),
            " · ",
            forecastFallback,
            locale,
          ),
    [preferConfigLabels, docsByPath, forecastFallback, locale],
  );
  const actualLegend = useMemo(
    () =>
      preferConfigLabels
        ? actualFallback
        : entsoeLocalizedDisplayTitlesJoined(
            ACTUAL_PATHS.map((p) => docsByPath[p]),
            " · ",
            actualFallback,
            locale,
          ),
    [preferConfigLabels, docsByPath, actualFallback, locale],
  );

  const blobPaths = useMemo(() => [...FORECAST_PATHS, ...ACTUAL_PATHS], []);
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

  useEffect(() => {
    let cancelled = false;
    const { from, to } = isoRangeForEntsoeBlob({
      presetId,
      customStartStr,
      customEndStr,
      lookaheadMs,
    });
    const paths = [...FORECAST_PATHS, ...ACTUAL_PATHS];

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const entries = await fetchEntsoeBlobs(paths, { from, to });
        if (cancelled) return;

        const byPath = new Map<string, EntsoeScalarSeriesDoc>();
        let latestUpdated: string | undefined;
        for (const e of entries) {
          if (e.ok && e.json && typeof e.json === "object") {
            byPath.set(e.path, e.json as EntsoeScalarSeriesDoc);
            const u = e.json.updatedAt;
            if (typeof u === "string" && (!latestUpdated || u > latestUpdated)) latestUpdated = u;
          }
        }

        const missing = paths.filter((p) => !byPath.has(p));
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

        const fMaps = FORECAST_PATHS.map((p) =>
          averageByHour(scalarPointsFromDoc(byPath.get(p)!)),
        );
        const aMaps = ACTUAL_PATHS.map((p) =>
          averageByHour(scalarPointsFromDoc(byPath.get(p)!)),
        );

        const forecastMap = sumHourlyMapsIntersection(fMaps);
        const actualMap = sumHourlyMapsIntersection(aMaps);

        const merged = mergeHourlyMapsToRowsIntersection([
          { map: forecastMap, dataKey: "forecastMw" },
          { map: actualMap, dataKey: "actualMw" },
        ]) as Row[];

        setRows(merged);
        setMeta({ updatedAt: latestUpdated });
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
  }, [presetId, customStartStr, customEndStr, lookaheadMs, t]);

  const mwUnit = t("units.mw");
  const mwTooltipFormatter = useMemo(
    () => makeMwFormatter({ maximumFractionDigits: 1, suffix: ` ${mwUnit}`, locale: formatLocale }),
    [mwUnit, formatLocale],
  );

  const fmtTime = useMemo(
    () => (ms: number) => formatLocalDateTimeShort(ms, formatLocale),
    [formatLocale],
  );

  const chartData = filteredPoints as Row[];
  const seriesLabelsByKey = useMemo(
    () => ({
      forecastMw: forecastLegend,
      actualMw: actualLegend,
    }),
    [forecastLegend, actualLegend],
  );
  const { isSeriesHidden, legendProps } = useSeriesLegendToggle(
    ["forecastMw", "actualMw"],
    { labelsByDataKey: seriesLabelsByKey },
  );

  return (
    <div className={CHART_CARD_CLASS}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-[var(--fg-strong)]">
            {t("charts.windForecastActualTitle")}
          </h2>
          <p className="text-xs text-[var(--fg-muted)]">
            {t("charts.windForecastActualDescription")}
          </p>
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
        <div className="flex h-[360px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("charts.loadingSeries")}
        </div>
      ) : error ? (
        <div className={CHART_ERROR_BANNER_CLASS}>
          <strong className="font-medium">{t("charts.cannotDisplay")}</strong>{" "}
          <span className="opacity-90">{dataLoadFailedMessage(error)}</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex h-[360px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("charts.noDataPoints")}
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex min-h-[360px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
          <p>{t("charts.noDataInRange")}</p>
        </div>
      ) : (
        <div className="h-[360px] w-full min-w-0">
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
              <Tooltip
                content={(props) => (
                  <ChartTooltip
                    {...props}
                    fmtTime={fmtTime}
                    formatValue={mwTooltipFormatter}
                  />
                )}
                contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
              />
              <Legend {...legendProps} />
              <Line
                type="monotone"
                dataKey="forecastMw"
                name={forecastLegend}
                stroke={CHART_FORECAST_STROKE}
                strokeWidth={1.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
                hide={isSeriesHidden("forecastMw")}
              />
              <Line
                type="monotone"
                dataKey="actualMw"
                name={actualLegend}
                stroke={CHART_ACTUAL_STROKE}
                strokeWidth={1.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
                hide={isSeriesHidden("actualMw")}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
