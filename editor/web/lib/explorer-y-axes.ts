export const EXPLORER_Y_AXIS_NEUTRAL = "#737373";
export const EXPLORER_Y_AXIS_WIDTH = 52;

export type ExplorerYAxisSpec = {
  id: string;
  unit: string;
  color: string;
  orientation: "left" | "right";
};

type SeriesListRow = {
  variableName: string;
  entry: { unit?: string };
  color: string;
};

export function buildExplorerYAxisLayout(
  keys: string[],
  seriesList: SeriesListRow[],
  chartSeriesMeta: Record<string, { color: string; label: string }>,
): {
  yAxisIdByKey: Record<string, string>;
  axes: ExplorerYAxisSpec[];
  hasMultipleAxes: boolean;
  unitLabel: string;
  chartMarginY: { left: number; right: number };
} {
  if (keys.length === 0) {
    return {
      yAxisIdByKey: {},
      axes: [],
      hasMultipleAxes: false,
      unitLabel: "",
      chartMarginY: { left: 0, right: 12 },
    };
  }

  const unitByKey: Record<string, string> = {};
  for (const k of keys) {
    const row = seriesList.find((s) => s.variableName === k);
    const u = row?.entry.unit?.trim();
    unitByKey[k] = u || "—";
  }

  const uniqueUnits: string[] = [];
  for (const k of keys) {
    const u = unitByKey[k]!;
    if (!uniqueUnits.includes(u)) uniqueUnits.push(u);
  }

  const unitLabel =
    uniqueUnits.length === 1 ? uniqueUnits[0]! : "Werte (mehrere Einheiten)";

  if (uniqueUnits.length <= 1) {
    const id = "0";
    const yAxisIdByKey: Record<string, string> = {};
    for (const k of keys) yAxisIdByKey[k] = id;
    const color = chartSeriesMeta[keys[0]!]?.color ?? EXPLORER_Y_AXIS_NEUTRAL;
    return {
      yAxisIdByKey,
      axes: [{ id, unit: uniqueUnits[0] ?? "", color, orientation: "left" }],
      hasMultipleAxes: false,
      unitLabel,
      chartMarginY: { left: 0, right: 12 },
    };
  }

  const axes: ExplorerYAxisSpec[] = uniqueUnits.map((unit, i) => {
    const firstKey = keys.find((k) => unitByKey[k] === unit)!;
    const color = chartSeriesMeta[firstKey]?.color ?? EXPLORER_Y_AXIS_NEUTRAL;
    return {
      id: `u${i}`,
      unit,
      color,
      orientation: i % 2 === 0 ? ("left" as const) : ("right" as const),
    };
  });

  const yAxisIdByKey: Record<string, string> = {};
  for (const k of keys) {
    const unit = unitByKey[k]!;
    const idx = uniqueUnits.indexOf(unit);
    yAxisIdByKey[k] = `u${idx}`;
  }

  const leftCount = axes.filter((a) => a.orientation === "left").length;
  const rightCount = axes.filter((a) => a.orientation === "right").length;

  return {
    yAxisIdByKey,
    axes,
    hasMultipleAxes: true,
    unitLabel,
    chartMarginY: {
      left: Math.max(0, (leftCount - 1) * EXPLORER_Y_AXIS_WIDTH),
      right:
        rightCount > 0
          ? Math.max(28, 16 + rightCount * 28 + Math.max(0, rightCount - 1) * 24)
          : 12,
    },
  };
}

export function explorerChartMargin(
  chartMarginY: { left: number; right: number },
  base: { top?: number; bottom?: number } = {},
): { top: number; right: number; left: number; bottom: number } {
  return {
    top: base.top ?? 8,
    right: chartMarginY.right,
    left: chartMarginY.left,
    bottom: base.bottom ?? 0,
  };
}
