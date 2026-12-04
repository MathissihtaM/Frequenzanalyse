"use client";

import { YAxis } from "recharts";

import {
  CHART_FONT_NUMERIC,
  CHART_FONT_SANS,
} from "@/components/charts/ChartTooltip";
import {
  EXPLORER_Y_AXIS_NEUTRAL,
  EXPLORER_Y_AXIS_WIDTH,
  type ExplorerYAxisSpec,
} from "@/lib/explorer-y-axes";

type Props = {
  axes: ExplorerYAxisSpec[];
  hasMultipleAxes: boolean;
  tickFontSize?: number;
  labelFontSize?: number;
};

export default function ExplorerChartYAxes({
  axes,
  hasMultipleAxes,
  tickFontSize = 11,
  labelFontSize,
}: Props) {
  const labelFs = labelFontSize ?? tickFontSize;

  return (
    <>
      {axes.map((axis) => {
        const color = hasMultipleAxes ? axis.color : EXPLORER_Y_AXIS_NEUTRAL;
        return (
          <YAxis
            key={axis.id}
            yAxisId={axis.id}
            orientation={axis.orientation}
            width={EXPLORER_Y_AXIS_WIDTH}
            stroke={color}
            tick={{ fontSize: tickFontSize, fill: color, fontFamily: CHART_FONT_NUMERIC }}
            label={{
              value: axis.unit,
              angle: axis.orientation === "right" ? 90 : -90,
              position: axis.orientation === "right" ? "insideRight" : "insideLeft",
              style: { fontSize: labelFs, fill: color, fontFamily: CHART_FONT_SANS },
            }}
          />
        );
      })}
    </>
  );
}
