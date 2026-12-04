"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
  CHART_FORECAST_STROKE,
  CHART_GRID_CLASS,
} from "@/components/charts/ChartTooltip";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { useTranslations } from "@/lib/i18n/locale-context";

export type CompareChartRow = {
  t: number;
  model?: number;
  tso?: number;
  actual?: number;
  p10?: number;
  p90?: number;
  /** [p10, p90] range for the shaded band. */
  band?: [number, number];
};

const TSO_STROKE = "#b45309"; // amber-700 — distinct from model/actual tokens

type Props = {
  title: string;
  subtitle?: string;
  rows: CompareChartRow[];
  heightPx?: number;
};

export default function ForecastCompareChart({ title, subtitle, rows, heightPx = 320 }: Props) {
  const t = useTranslations();
  const fmtTime = useMemo(() => (ms: number) => formatLocalDateTimeShort(ms), []);
  const { isSeriesHidden, legendProps } = useSeriesLegendToggle(["band", "model", "tso", "actual"]);

  const hasBand = rows.some((r) => r.band != null);

  return (
    <div className={CHART_CARD_CLASS}>
      <div className="mb-3">
        <h3 className="text-sm font-medium text-[var(--fg-strong)]">{title}</h3>
        {subtitle ? <p className="text-xs text-[var(--fg-muted)]">{subtitle}</p> : null}
      </div>
      <div className="w-full min-w-0" style={{ height: heightPx }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className={CHART_GRID_CLASS} />
            <XAxis
              type="number"
              dataKey="t"
              domain={["dataMin", "dataMax"]}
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
                value: t("forecastCompare.unitMw"),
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
                  formatValue={makeMwFormatter({ maximumFractionDigits: 0 })}
                  unitFooter={t("forecastCompare.unitMw")}
                />
              )}
              contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
            />
            <Legend {...legendProps} />
            {hasBand ? (
              <Area
                dataKey="band"
                name={t("forecastCompare.bandLegend")}
                stroke="none"
                fill={CHART_FORECAST_STROKE}
                fillOpacity={0.15}
                connectNulls={false}
                isAnimationActive={false}
                hide={isSeriesHidden("band")}
                legendType="plainline"
              />
            ) : null}
            <Line
              type="monotone"
              dataKey="model"
              name={t("forecastCompare.modelLegend")}
              stroke={CHART_FORECAST_STROKE}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              hide={isSeriesHidden("model")}
            />
            <Line
              type="monotone"
              dataKey="tso"
              name={t("forecastCompare.tsoLegend")}
              stroke={TSO_STROKE}
              strokeWidth={1.5}
              strokeDasharray="5 3"
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              hide={isSeriesHidden("tso")}
            />
            <Line
              type="monotone"
              dataKey="actual"
              name={t("forecastCompare.actualLegend")}
              stroke={CHART_ACTUAL_STROKE}
              strokeWidth={1.5}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              hide={isSeriesHidden("actual")}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
