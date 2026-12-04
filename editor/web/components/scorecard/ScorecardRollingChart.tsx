"use client";
import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";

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
  CHART_AXIS_STROKE,
  CHART_CARD_CLASS,
  CHART_GRID_CLASS,
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
} from "@/components/charts/ChartTooltip";
import { formatSkillPct } from "@/lib/scorecard/format";

type Point = { date: string; zonalAsOfPct: number | null };

type Props = {
  series: Point[];
  title?: string;
};

export default function ScorecardRollingChart({
  series,
  title = operationText("rollingChartTitle"),
}: Props) {
  const ops = useOperations();
  const rows = series.filter((p) => p.zonalAsOfPct !== null);
  if (rows.length < 2) {
    return (
      <div className={`${CHART_CARD_CLASS} p-4 text-sm text-neutral-600 dark:text-neutral-400`}>
        {title}{ops("copy_fadd120db76f")}</div>
    );
  }

  const data = rows.map((p) => ({
    date: p.date.slice(5),
    skill: p.zonalAsOfPct as number,
  }));

  return (
    <div className={`${CHART_CARD_CLASS} p-4`}>
      <h3 className="mb-3 text-sm font-medium text-neutral-800 dark:text-neutral-200">{title}</h3>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className={CHART_GRID_CLASS} />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: CHART_AXIS_STROKE }} />
            <YAxis
              tick={{ fontSize: 11, fill: CHART_AXIS_STROKE }}
              tickFormatter={(v) => `${v}%`}
              width={48}
            />
            <Tooltip
              contentStyle={TRANSPARENT_TOOLTIP_CONTENT_STYLE}
              content={(props) => (
                <ChartTooltip
                  {...props}
                  formatValue={(raw) => ({
                    value:
                      typeof raw === "number" && Number.isFinite(raw)
                        ? formatSkillPct(raw)
                        : "—",
                    name: operationText("rollingChartTitle"),
                  })}
                />
              )}
            />
            <Line
              type="monotone"
              dataKey="skill"
              stroke="#2563eb"
              strokeWidth={2}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
