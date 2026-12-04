"use client";
import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";

import { useMemo, useState } from "react";

import { BACKTEST_REFERENCE_PCT, COVERAGE_CRITICAL_PCT, COVERAGE_WARNING_PCT } from "@/lib/coverage/constants";
import { formatCoveragePct } from "@/lib/coverage/format";
import { roll3dSeries } from "@/lib/coverage/roll";
import type { CoverageDailyRecord } from "@/lib/coverage/types";

type Props = {
  records: CoverageDailyRecord[];
  title?: string;
};

const W = 800;
const H = 280;
const PAD = { top: 20, right: 16, bottom: 36, left: 52 };

function scaleLinear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

function linePath(
  xs: number[],
  ys: (number | null)[],
  yScale: (v: number) => number,
): string | null {
  const parts: string[] = [];
  for (let i = 0; i < xs.length; i += 1) {
    const y = ys[i];
    if (y === null || !Number.isFinite(y)) continue;
    parts.push(`${parts.length === 0 ? "M" : "L"} ${xs[i]!.toFixed(1)} ${yScale(y).toFixed(1)}`);
  }
  return parts.length ? parts.join(" ") : null;
}

export default function CoverageChart({
  records,
  title = operationText("coverageChartTitle"),
}: Props) {
  const ops = useOperations();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const n = records.length;
    const xs = records.map((_, i) => PAD.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW));
    const daily = records.map((r) => r.coveragePct);
    const roll3d = roll3dSeries(records).map((r) => r.roll3dPct);
    const values = [
      ...daily.filter((v): v is number => v !== null && Number.isFinite(v)),
      ...roll3d.filter((v): v is number => v !== null && Number.isFinite(v)),
      COVERAGE_WARNING_PCT,
      COVERAGE_CRITICAL_PCT,
      BACKTEST_REFERENCE_PCT,
    ];
    const min = values.length ? Math.min(...values) : 60;
    const max = values.length ? Math.max(...values) : 100;
    const yMin = Math.max(0, Math.floor(min - 5));
    const yMax = Math.min(100, Math.ceil(max + 2));
    const yScale = scaleLinear([yMin, yMax], [PAD.top + innerH, PAD.top]);
    const yTicks = 5;
    const yTickValues = Array.from(
      { length: yTicks },
      (_, i) => yMin + ((yMax - yMin) * i) / (yTicks - 1),
    );
    return { xs, daily, roll3d, yScale, yTickValues, yMin, yMax };
  }, [records]);

  if (records.length === 0) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">{ops("copy_6da2266a91aa")}</div>
    );
  }

  const { xs, daily, roll3d, yScale, yTickValues } = geometry;
  const dailyPath = linePath(xs, daily, yScale);
  const rollPath = linePath(xs, roll3d, yScale);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{title}</h3>
        <div className="flex flex-wrap gap-3 text-xs text-neutral-600 dark:text-neutral-400">
          <LegendItem color="#2563eb" label={ops("copy_39d3b69ffd2d")} />
          <LegendItem color="#7c3aed" label={ops("copy_4ddcbd6da5e4")} dash />
          <LegendItem color="#d97706" label="85 %" dash />
          <LegendItem color="#dc2626" label="80 %" dash />
          <LegendItem color="#059669" label={ops("copy_cd595831103d")} dash />
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        role="img"
        aria-label={title}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {yTickValues.map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={yScale(v)}
              y2={yScale(v)}
              stroke="currentColor"
              strokeOpacity={0.08}
            />
            <text
              x={PAD.left - 6}
              y={yScale(v) + 4}
              textAnchor="end"
              fontSize={10}
              fill="currentColor"
              opacity={0.55}
            >
              {Math.round(v)} %
            </text>
          </g>
        ))}

        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yScale(COVERAGE_WARNING_PCT)}
          y2={yScale(COVERAGE_WARNING_PCT)}
          stroke="#d97706"
          strokeWidth={1}
          strokeDasharray="6 4"
          opacity={0.7}
        />
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yScale(COVERAGE_CRITICAL_PCT)}
          y2={yScale(COVERAGE_CRITICAL_PCT)}
          stroke="#dc2626"
          strokeWidth={1}
          strokeDasharray="6 4"
          opacity={0.7}
        />
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yScale(BACKTEST_REFERENCE_PCT)}
          y2={yScale(BACKTEST_REFERENCE_PCT)}
          stroke="#059669"
          strokeWidth={1}
          strokeDasharray="4 3"
          opacity={0.6}
        />

        {records.map((rec, i) =>
          i % 5 === 0 || i === records.length - 1 ? (
            <text
              key={rec.deliveryDate}
              x={xs[i]}
              y={H - 8}
              textAnchor="middle"
              fontSize={9}
              fill="currentColor"
              opacity={0.55}
            >
              {rec.deliveryDate.slice(5)}
            </text>
          ) : null,
        )}

        {dailyPath ? (
          <path d={dailyPath} fill="none" stroke="#2563eb" strokeWidth={2} opacity={0.85} />
        ) : null}
        {rollPath ? (
          <path d={rollPath} fill="none" stroke="#7c3aed" strokeWidth={2.5} strokeDasharray="5 3" />
        ) : null}

        {daily.map((v, i) => {
          if (v === null || !Number.isFinite(v)) return null;
          return (
            <circle
              key={`dot-${i}`}
              cx={xs[i]}
              cy={yScale(v)}
              r={hoverIdx === i ? 5 : 3}
              fill="#2563eb"
              stroke="#fff"
              strokeWidth={1}
            />
          );
        })}

        {xs.map((x, i) => (
          <rect
            key={`hover-${i}`}
            x={x - (W - PAD.left - PAD.right) / Math.max(records.length * 2, 2)}
            y={PAD.top}
            width={((W - PAD.left - PAD.right) / Math.max(records.length - 1, 1)) * 0.8}
            height={H - PAD.top - PAD.bottom}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}

        {hoverIdx !== null ? (
          <g>
            <line
              x1={xs[hoverIdx]}
              x2={xs[hoverIdx]}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke="currentColor"
              strokeOpacity={0.15}
            />
            <text x={xs[hoverIdx]! + 8} y={PAD.top + 12} fontSize={10} fill="currentColor">
              {records[hoverIdx]!.deliveryDate}{ops("copy_ee3ac78147f3")}{formatCoveragePct(daily[hoverIdx])}{ops("copy_eab0b60dcde9")}{formatCoveragePct(roll3d[hoverIdx])}
            </text>
          </g>
        ) : null}
      </svg>
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{ops("copy_c73d87ecd2a2")}</p>
    </div>
  );
}

function LegendItem({
  color,
  label,
  dash = false,
}: {
  color: string;
  label: string;
  dash?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-block h-0.5 w-4"
        style={{
          backgroundColor: dash ? "transparent" : color,
          borderTop: dash ? `2px dashed ${color}` : undefined,
        }}
      />
      {label}
    </span>
  );
}
