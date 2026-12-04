"use client";

import { useMemo } from "react";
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

import ChartTooltip, {
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
  makeMwFormatter,
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_DELTA_STROKE,
  CHART_GRID_CLASS,
} from "@/components/charts/ChartTooltip";
import { useSeriesLegendToggle } from "@/components/charts/use-series-legend-toggle";
import { formatLocalDateTimeShort } from "@/lib/i18n/format";
import { useTranslations } from "@/lib/i18n/locale-context";

export type DeltaChartRow = {
  t: number;
  modelDelta?: number;
  tsoDelta?: number;
};

const MODEL_DELTA_STROKE = CHART_DELTA_STROKE;
const TSO_DELTA_STROKE = "#b45309";

type Props = {
  title: string;
  subtitle?: string;
  rows: DeltaChartRow[];
  heightPx?: number;
};

export default function ForecastDeltaChart({ title, subtitle, rows, heightPx = 240 }: Props) {
  const t = useTranslations();
  const fmtTime = useMemo(() => (ms: number) => formatLocalDateTimeShort(ms), []);
  const { isSeriesHidden, legendProps } = useSeriesLegendToggle(["modelDelta", "tsoDelta"]);

  return (
    <div className={CHART_CARD_CLASS}>
      <div className="mb-3">
        <h3 className="text-sm font-medium text-[var(--fg-strong)]">{title}</h3>
        {subtitle ? <p className="text-xs text-[var(--fg-muted)]">{subtitle}</p> : null}
      </div>
      <div className="w-full min-w-0" style={{ height: heightPx }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
            <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="4 4" />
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
            <Line
              type="monotone"
              dataKey="modelDelta"
              name={t("forecastCompare.modelMinusActual")}
              stroke={MODEL_DELTA_STROKE}
              strokeWidth={1.5}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              hide={isSeriesHidden("modelDelta")}
            />
            <Line
              type="monotone"
              dataKey="tsoDelta"
              name={t("forecastCompare.tsoMinusActual")}
              stroke={TSO_DELTA_STROKE}
              strokeWidth={1.5}
              strokeDasharray="5 3"
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              hide={isSeriesHidden("tsoDelta")}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
