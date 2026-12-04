"use client";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useRef, useState } from "react";

import type { HourlyMwPoint } from "@/lib/entsoe-plant";
import { formatDecimal } from "@/lib/i18n/format";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { PlantOutage } from "@/lib/plant-names";

export type PlantChartSpan = { s: number; e: number };

type Props = {
  points: readonly HourlyMwPoint[];
  startMs: number;
  endMs: number;
  nominal: number | null;
  outages: readonly PlantOutage[];
  /** null: no redispatch data for this country, lanes are left out. */
  curtailed: readonly PlantChartSpan[] | null;
  raised: readonly PlantChartSpan[] | null;
  /** Latest published hour of the whole series; the rest of the window is shaded as publication lag. */
  lastDataMs: number | null;
  name: string;
};

const PAD_L = 44;
const PAD_R = 8;
const TOP = 20;
const BASE = 200;
const LANES = [226, 256, 286] as const;
const H = 316;
const GAP_MS = 2 * 3_600_000;
const DAY = 86_400_000;

function niceStep(max: number): number {
  for (const s of [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) if (max / s <= 4) return s;
  return 10_000;
}

function dayTicks(startMs: number, endMs: number): { t: number; month: boolean }[] {
  const span = endMs - startMs;
  const out: { t: number; month: boolean }[] = [];
  if (span > 120 * DAY) {
    const d = new Date(startMs);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    d.setMonth(d.getMonth() + 1);
    const step = span > 240 * DAY ? 2 : 1;
    while (d.getTime() < endMs) {
      out.push({ t: d.getTime(), month: true });
      d.setMonth(d.getMonth() + step);
    }
    return out;
  }
  const step = span > 12 * DAY ? 7 : span > 3 * DAY ? 1 : 0;
  const d = new Date(startMs);
  d.setHours(0, 0, 0, 0);
  if (d.getTime() < startMs) d.setDate(d.getDate() + 1);
  if (step === 0) {
    while (d.getTime() < endMs) { out.push({ t: d.getTime(), month: false }); d.setDate(d.getDate() + 1); }
    return out;
  }
  while (d.getTime() < endMs) {
    out.push({ t: d.getTime(), month: false });
    d.setDate(d.getDate() + step);
  }
  return out;
}

/** Hourly output with nominal line, outage shading, publication lag and outage/redispatch lanes on one time axis. */
export default function PlantProfileChart({ points, startMs, endMs, nominal, outages, curtailed, raised, lastDataMs, name }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const bcp = toBcp47(locale);
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [hover, setHover] = useState<HourlyMwPoint | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visible = useMemo(() => points.filter((p) => p.t >= startMs && p.t <= endMs), [points, startMs, endMs]);
  const maxMw = Math.max(nominal ?? 0, ...visible.map((p) => p.mw), 1);
  const step = niceStep(maxMw * 1.05);
  const yMax = Math.max(maxMw * 1.04, step);
  const x = (ms: number) => PAD_L + ((ms - startMs) / (endMs - startMs)) * (w - PAD_L - PAD_R);
  const y = (mw: number) => BASE - (Math.max(0, mw) / yMax) * (BASE - TOP);
  const clampX = (ms: number) => x(Math.min(endMs, Math.max(startMs, ms)));

  const segments = useMemo(() => {
    const segs: HourlyMwPoint[][] = [];
    let cur: HourlyMwPoint[] = [];
    for (const p of visible) {
      const prev = cur[cur.length - 1];
      if (prev && p.t - prev.t > GAP_MS) { segs.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) segs.push(cur);
    return segs;
  }, [visible]);

  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += step) yTicks.push(v);
  const ticks = dayTicks(startMs, endMs);
  const narrow = w < 560;
  const fmtTick = (tk: { t: number; month: boolean }) =>
    tk.month
      ? new Date(tk.t).toLocaleDateString(bcp, { month: "short", ...(narrow ? {} : { year: "2-digit" }) })
      : new Date(tk.t).toLocaleDateString(bcp, narrow ? { day: "2-digit", month: "2-digit" } : { weekday: "short", day: "2-digit", month: "2-digit" });
  const mw = (v: number) => formatDecimal(v, 0, locale);
  const labelTicks: typeof ticks = [];
  for (const tk of ticks) {
    const tx = x(tk.t);
    const prev = labelTicks[labelTicks.length - 1];
    if (prev && tx - x(prev.t) < (narrow ? 56 : 84)) continue;
    if (tx > w - PAD_R - (narrow ? 14 : 24)) continue;
    labelTicks.push(tk);
  }
  const inWin = (s: number, e: number) => e > startMs && s < endMs;
  const span = (s: number, e: number) => ({ x: clampX(s), w: Math.max(2, clampX(e) - clampX(s)) });
  const lagFrom = lastDataMs != null && lastDataMs < endMs ? Math.max(lastDataMs, startMs) : null;

  const onMove = (ev: React.PointerEvent<SVGRectElement>) => {
    if (!visible.length) return;
    const box = ev.currentTarget.getBoundingClientRect();
    const ms = startMs + ((ev.clientX - box.left) / box.width) * (endMs - startMs);
    let lo = 0, hi = visible.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (visible[mid]!.t < ms) lo = mid + 1; else hi = mid; }
    const a = visible[Math.max(0, lo - 1)]!, b = visible[lo]!;
    const p = Math.abs(a.t - ms) < Math.abs(b.t - ms) ? a : b;
    setHover(Math.abs(p.t - ms) > GAP_MS ? null : p);
  };

  const lanes: { label: string; cls: string; spans: { k: string; s: number; e: number; cls?: string }[] }[] = [
    {
      label: t("figures.plantOutages"),
      cls: "",
      spans: outages.filter(([s, e]) => inWin(s, e)).map(([s, e, k]) => ({ k: `o${s}${k}`, s, e, cls: k === "U" ? "is-unplanned" : "is-planned" })),
    },
    ...(curtailed && raised ? [
    { label: t("figures.plantRdDown"), cls: "is-down", spans: curtailed.filter((r) => inWin(r.s, r.e)).map((r) => ({ k: `d${r.s}-${r.e}`, ...r })) },
    { label: t("figures.plantRdUp"), cls: "is-up", spans: raised.filter((r) => inWin(r.s, r.e)).map((r) => ({ k: `u${r.s}-${r.e}`, ...r })) },
    ] : []),
  ];

  return (
    <div ref={wrap} className="pm-pchart">
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`${name}: ${t("figures.plantGeneration")}, MW`}>
        <g className="pm-pchart-grid">
          {yTicks.map((v) => <line key={v} x1={PAD_L} x2={w - PAD_R} y1={y(v)} y2={y(v)} />)}
        </g>
        {outages.filter(([s, e, k]) => k === "U" && inWin(s, e)).map(([s, e]) => {
          const r = span(s, e);
          return <rect key={`u${s}`} className="pm-pchart-unplanned" x={r.x} y={TOP - 8} width={r.w} height={BASE - TOP + 8} />;
        })}
        {lagFrom != null ? (
          <>
            <rect className="pm-pchart-lag" x={x(lagFrom)} y={TOP - 8} width={x(endMs) - x(lagFrom)} height={BASE - TOP + 8} />
            {x(endMs) - x(lagFrom) > 110 ? (
              <text className="pm-pchart-label" x={(x(lagFrom) + x(endMs)) / 2} y={(TOP + BASE) / 2} textAnchor="middle">{t("figures.plantLag")}</text>
            ) : null}
          </>
        ) : null}
        {nominal ? (
          <>
            <line className="pm-pchart-nominal" x1={PAD_L} x2={w - PAD_R} y1={y(nominal)} y2={y(nominal)} />
            <text className="pm-pchart-axis" x={w - PAD_R - 4} y={y(nominal) - 4} textAnchor="end">{t("figures.plantNominal")} {mw(nominal)} MW</text>
          </>
        ) : null}
        {segments.map((seg) => {
          const pts = seg.map((p) => `${x(p.t).toFixed(1)},${y(p.mw).toFixed(1)}`).join(" ");
          const first = seg[0]!, last = seg[seg.length - 1]!;
          return (
            <g key={first.t}>
              <polygon className="pm-pchart-area" points={`${x(first.t).toFixed(1)},${BASE} ${pts} ${x(last.t).toFixed(1)},${BASE}`} />
              <polyline className="pm-pchart-line" points={pts} />
            </g>
          );
        })}
        <g className="pm-pchart-axis">
          {yTicks.map((v) => <text key={v} x={PAD_L - 6} y={y(v) + 4} textAnchor="end">{mw(v)}</text>)}
          <text x={PAD_L + 4} y={10}>MW</text>
        </g>
        {lanes.map((ln, i) => (
          <g key={ln.label} className={`pm-pchart-lane ${ln.cls}`}>
            <text className="pm-pchart-label" x={PAD_L} y={LANES[i]! - 5}>{ln.label}</text>
            <rect className="pm-pchart-track" x={PAD_L} y={LANES[i]} width={w - PAD_L - PAD_R} height={10} />
            {ln.spans.map((sp) => {
              const r = span(sp.s, sp.e);
              return <rect key={sp.k} className={sp.cls} x={r.x} y={LANES[i]} width={r.w} height={10} />;
            })}
          </g>
        ))}
        <g className="pm-pchart-ticks">
          {ticks.map((tk) => <line key={tk.t} x1={x(tk.t)} x2={x(tk.t)} y1={TOP - 8} y2={LANES[2] + 10} />)}
        </g>
        <g className="pm-pchart-label">
          {labelTicks.map((tk) => {
            const tx = x(tk.t);
            return <text key={tk.t} x={tx} y={H - 4} textAnchor={tx < PAD_L + 30 ? "start" : "middle"}>{fmtTick(tk)}</text>;
          })}
        </g>
        {hover ? (
          <g className="pm-pchart-hover">
            <line x1={x(hover.t)} x2={x(hover.t)} y1={TOP - 8} y2={BASE} />
            <circle cx={x(hover.t)} cy={y(hover.mw)} r={4} />
          </g>
        ) : null}
        <rect
          x={PAD_L}
          y={TOP - 8}
          width={w - PAD_L - PAD_R}
          height={BASE - TOP + 8}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover ? (
        <div
          className="pm-pchart-tip"
          style={{ left: Math.min(w - 170, Math.max(0, x(hover.t) + 10)), top: Math.max(0, y(hover.mw) - 52) }}
        >
          <span>{new Date(hover.t).toLocaleString(bcp, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
          <strong>{mw(hover.mw)} MW</strong>
          {nominal ? <span>{formatDecimal((hover.mw / nominal) * 100, 0, locale)} %</span> : null}
        </div>
      ) : null}
    </div>
  );
}
