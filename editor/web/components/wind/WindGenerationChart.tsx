"use client";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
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
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_ERROR_BANNER_CLASS,
  CHART_GRID_CLASS,
} from "@/components/charts/ChartTooltip";
import ClickableSeriesLegend from "@/components/charts/ClickableSeriesLegend";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  entsoeLocalizedDisplayTitle,
  type EntsoeScalarSeriesDoc,
  seriesPointsFromDoc,
} from "@/lib/entsoe-series";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { mergeWindActualSeries, type WindMergedRow } from "@/lib/wind-series";
import {
  WIND_OFFSHORE_PSR_COLOR,
  WIND_ONSHORE_PSR_COLOR,
} from "@/lib/generation-source-colors";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

const WIND_ONSHORE_PATH = "generation/actual/B19.json";
const WIND_OFFSHORE_PATH = "generation/actual/B18.json";

export default function WindGenerationChart() {
  const t = useTranslations();
  const { locale } = useLocale();
  const onshoreFallback = t("figures.windOnshoreFallback");
  const offshoreFallback = t("figures.windOffshoreFallback");
  const [merged, setMerged] = useState<WindMergedRow[]>([]);
  const [meta, setMeta] = useState<{ updatedAt?: string }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onshoreDoc, setOnshoreDoc] = useState<EntsoeScalarSeriesDoc | null>(null);
  const [offshoreDoc, setOffshoreDoc] = useState<EntsoeScalarSeriesDoc | null>(null);
  const onshoreLegend = useMemo(
    () => entsoeLocalizedDisplayTitle(onshoreDoc, onshoreFallback, locale),
    [onshoreDoc, onshoreFallback, locale],
  );
  const offshoreLegend = useMemo(
    () => entsoeLocalizedDisplayTitle(offshoreDoc, offshoreFallback, locale),
    [offshoreDoc, offshoreFallback, locale],
  );
  const { isSeriesHidden, toggleKey, hiddenKeys } = useSeriesLegendToggle(["onshore", "offshore"]);

  const lookaheadMs = useMaxLookaheadMs([WIND_ONSHORE_PATH, WIND_OFFSHORE_PATH]);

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
  } = useTimeRangeFilter(merged, "30d", lookaheadMs);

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
        const entries = await fetchEntsoeBlobs([WIND_ONSHORE_PATH, WIND_OFFSHORE_PATH], {
          from,
          to,
        });
        const byPath = Object.fromEntries(entries.map((e) => [e.path, e]));

        if (cancelled) return;

        const onRes = byPath[WIND_ONSHORE_PATH];
        const offRes = byPath[WIND_OFFSHORE_PATH];

        const onDoc = onRes?.ok && onRes.json ? (onRes.json as EntsoeScalarSeriesDoc) : null;
        const offDoc = offRes?.ok && offRes.json ? (offRes.json as EntsoeScalarSeriesDoc) : null;

        const onshorePts = onDoc ? seriesPointsFromDoc(onDoc) : [];
        const offshorePts = offDoc ? seriesPointsFromDoc(offDoc) : [];

        setOnshoreDoc(onDoc);
        setOffshoreDoc(offDoc);

        const combined = mergeWindActualSeries(onshorePts, offshorePts);
        setMerged(combined);

        const u1 =
          onRes?.json && typeof onRes.json.updatedAt === "string"
            ? onRes.json.updatedAt
            : undefined;
        const u2 =
          offRes?.json && typeof offRes.json.updatedAt === "string"
            ? offRes.json.updatedAt
            : undefined;
        let updatedAt: string | undefined;
        if (u1 && u2) {
          updatedAt = new Date(u1) >= new Date(u2) ? u1 : u2;
        } else {
          updatedAt = u1 ?? u2;
        }
        setMeta({ updatedAt });

        if (!onRes?.ok && !offRes?.ok) {
          const e1 = onRes?.json?.error;
          const e2 = offRes?.json?.error;
          if (e1 === "not_found" && e2 === "not_found") {
            setError(null);
          } else {
            setError(
              (typeof e1 === "string" ? e1 : null) ??
                (typeof e2 === "string" ? e2 : null) ??
                t("figures.windLoadFailed"),
            );
          }
        } else {
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : t("charts.loadFailed"));
          setMerged([]);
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
  }, [presetId, customStartStr, customEndStr, lookaheadMs, t]);

  const fmtTime = useMemo(() => (ms: number) => formatLocalDateTimeShort(ms), []);

  const chartData = filteredPoints;

  const hasAnyPoint = merged.some(
    (r) => r.onshore !== null || r.offshore !== null,
  );

  return (
    <div className={CHART_CARD_CLASS}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-[var(--fg-strong)]">
            {t("figures.windChartTitle")}
          </h2>
          <p className="text-xs text-[var(--fg-muted)]">
            {t("figures.windChartSource")}{" "}
            <code className="rounded bg-[var(--bg-surface-muted)] px-1 py-0.5 text-[11px]">
              {WIND_ONSHORE_PATH}
            </code>{" "}
            ·{" "}
            <code className="rounded bg-[var(--bg-surface-muted)] px-1 py-0.5 text-[11px]">
              {WIND_OFFSHORE_PATH}
            </code>
          </p>
        </div>
        {meta.updatedAt ? (
          <p className="text-xs text-[var(--fg-faint)]">
            {t("charts.dataAsOf")}{" "}
            <time dateTime={meta.updatedAt}>{fmtTime(new Date(meta.updatedAt).getTime())}</time>
          </p>
        ) : null}
      </div>

      {!loading && !error && merged.length > 0 ? (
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
          <div className="mb-4 border-b border-[var(--border-default)] pb-4">
            <ClickableSeriesLegend
              className="flex flex-wrap items-center gap-x-6 gap-y-2"
              items={[
                { key: "onshore", label: onshoreLegend, color: WIND_ONSHORE_PSR_COLOR },
                { key: "offshore", label: offshoreLegend, color: WIND_OFFSHORE_PSR_COLOR },
              ]}
              hiddenKeys={hiddenKeys}
              onToggle={toggleKey}
            />
          </div>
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
      ) : !hasAnyPoint ? (
        <div className="flex h-[320px] items-center justify-center text-sm text-[var(--fg-muted)]">
          {t("figures.windNoMeasurements")}
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
          <p>{t("charts.noDataInRange")}</p>
          <p className="text-xs text-[var(--fg-faint)]">
            {t("charts.tryOtherRange")}
          </p>
        </div>
      ) : isSeriesHidden("onshore") && isSeriesHidden("offshore") ? (
        <div className="flex min-h-[380px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[var(--fg-muted)]">
          <p>{t("figures.windNoSeriesVisible")}</p>
          <p className="text-xs text-[var(--fg-faint)]">{t("figures.windLegendToggleHint")}</p>
        </div>
      ) : (
        <div className="h-[380px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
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
                    formatValue={makeMwFormatter({ suffix: " MW" })}
                  />
                )}
                contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
              />
              <Line
                type="monotone"
                dataKey="onshore"
                name={onshoreLegend}
                stroke={WIND_ONSHORE_PSR_COLOR}
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
                hide={isSeriesHidden("onshore")}
              />
              <Line
                type="monotone"
                dataKey="offshore"
                name={offshoreLegend}
                stroke={WIND_OFFSHORE_PSR_COLOR}
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
                hide={isSeriesHidden("offshore")}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
