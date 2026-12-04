"use client";
import { formatInt } from "@/lib/i18n/format";
import { useOperations } from "@/lib/i18n/use-operations";

import { useMemo, useState } from "react";

import { formatMw } from "@/lib/scorecard/format";
import type { IntradaySeries } from "@/lib/scorecard/load-intraday-series";

type Props = {
  series: IntradaySeries;
  title?: string;
};

const COLORS = {
  ours: "#2563eb",
  da: "#d97706",
  actual: "#059669",
  band: "#2563eb",
};

const W = 800;
const H = 280;
const PAD = { top: 16, right: 16, bottom: 36, left: 56 };

function finiteValues(series: IntradaySeries): number[] {
  const all: (number | null | undefined)[] = [
    ...series.oursMw,
    ...series.daMw,
    ...series.actualMw,
    ...(series.p10Mw ?? []),
    ...(series.p90Mw ?? []),
  ];
  return all.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
}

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

function bandPath(
  xs: number[],
  p10: (number | null)[],
  p90: (number | null)[],
  yScale: (v: number) => number,
): string | null {
  const upper: string[] = [];
  const lower: string[] = [];
  for (let i = 0; i < xs.length; i += 1) {
    const hi = p90[i];
    const lo = p10[i];
    if (hi === null || lo === null || !Number.isFinite(hi) || !Number.isFinite(lo)) continue;
    upper.push(`${xs[i]!.toFixed(1)},${yScale(hi).toFixed(1)}`);
    lower.unshift(`${xs[i]!.toFixed(1)},${yScale(lo).toFixed(1)}`);
  }
  if (!upper.length) return null;
  return `M ${upper.join(" L ")} L ${lower.join(" L ")} Z`;
}

export default function IntradayCompareChart({
  series,
  title,
}: Props) {
  const ops = useOperations();
  const resolvedTitle = title ?? ops("intradayNationalTitle");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const xs = series.labelsBerlin.map((_, i) => PAD.left + (i / 23) * innerW);
    const values = finiteValues(series);
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 1;
    const padY = (max - min) * 0.08 || 500;
    const yScale = scaleLinear([min - padY, max + padY], [PAD.top + innerH, PAD.top]);
    const yTicks = 5;
    const yTickValues = Array.from({ length: yTicks }, (_, i) => min - padY + ((max + padY - (min - padY)) * i) / (yTicks - 1));
    return { xs, yScale, yTickValues, innerW, innerH };
  }, [series]);

  if (!series.available) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">{ops("copy_e7d9a3aa89cc")}{!series.flags.forecast ? ops("intradayMissingForecast") : null}
        {series.flags.forecast && !series.flags.da && !series.flags.actual ? ops("intradayMissingDayAheadActual") : null}
      </div>
    );
  }

  const { xs, yScale, yTickValues } = geometry;
  const oursPath = linePath(xs, series.oursMw, yScale);
  const daPath = linePath(xs, series.daMw, yScale);
  const band = series.p10Mw && series.p90Mw ? bandPath(xs, series.p10Mw, series.p90Mw, yScale) : null;

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{resolvedTitle}</h3>
        <div className="flex flex-wrap gap-3 text-xs text-neutral-600 dark:text-neutral-400">
          <LegendItem color={COLORS.ours} label={ops("copy_abe130a4bfd1")} dash={false} dot={false} />
          <LegendItem color={COLORS.da} label={ops("copy_d5c9ad489b16")} dash />
          <LegendItem color={COLORS.actual} label={ops("copy_df53a0c58e2f")} dot />
          {band ? <LegendItem color={COLORS.band} label={ops("copy_4fcc65190f78")} band /> : null}
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        role="img"
        aria-label={resolvedTitle}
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
              {formatInt(Math.round(v))}
            </text>
          </g>
        ))}

        {series.labelsBerlin.map((label, i) =>
          i % 3 === 0 ? (
            <text
              key={label + i}
              x={xs[i]}
              y={H - 8}
              textAnchor="middle"
              fontSize={10}
              fill="currentColor"
              opacity={0.55}
            >
              {label}
            </text>
          ) : null,
        )}

        {band ? <path d={band} fill={COLORS.band} fillOpacity={0.12} stroke="none" /> : null}
        {daPath ? (
          <path d={daPath} fill="none" stroke={COLORS.da} strokeWidth={2} strokeDasharray="6 4" />
        ) : null}
        {oursPath ? (
          <path d={oursPath} fill="none" stroke={COLORS.ours} strokeWidth={2.5} />
        ) : null}

        {series.actualMw.map((v, i) => {
          if (v === null || !Number.isFinite(v)) return null;
          return (
            <circle
              key={i}
              cx={xs[i]}
              cy={yScale(v)}
              r={hoverIdx === i ? 5 : 3.5}
              fill={COLORS.actual}
              stroke="#fff"
              strokeWidth={1}
            />
          );
        })}

        {xs.map((x, i) => (
          <rect
            key={i}
            x={x - (W - PAD.left - PAD.right) / 48}
            y={PAD.top}
            width={(W - PAD.left - PAD.right) / 24}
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
              {series.labelsBerlin[hoverIdx]}{ops("copy_c2daf7eb1c25")}{formatMw(series.oursMw[hoverIdx])}{ops("copy_3ef3a0034c17")}{" "}
              {formatMw(series.daMw[hoverIdx])}{ops("copy_94270ca1fab2")}{formatMw(series.actualMw[hoverIdx])}
            </text>
          </g>
        ) : null}
      </svg>
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{ops("copy_2bfafe0a1e14")}{" "}
        {series.flags.actual && series.actualMw.some((v) => v === null)
          ? ops("copy_011eea3d094b")
          : null}
      </p>
    </div>
  );
}

function LegendItem({
  color,
  label,
  dash = false,
  dot = false,
  band = false,
}: {
  color: string;
  label: string;
  dash?: boolean;
  dot?: boolean;
  band?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {band ? (
        <span className="inline-block h-3 w-4 rounded-sm opacity-30" style={{ backgroundColor: color }} />
      ) : dot ? (
        <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      ) : (
        <span
          className="inline-block h-0.5 w-4"
          style={{
            backgroundColor: dash ? "transparent" : color,
            borderTop: dash ? `2px dashed ${color}` : undefined,
          }}
        />
      )}
      {label}
    </span>
  );
}
