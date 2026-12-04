"use client";
import "@/lib/i18n/ns/figures";
import "@/lib/i18n/ns/statistics";

import { useState } from "react";

import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import { formatDecimal } from "@/lib/i18n/format";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

export type SummaryRow = { t: number } & Record<string, number | undefined>;

type Stat = {
  n: number;
  last: number;
  lastT: number;
  mean: number;
  std: number;
  min: number;
  minT: number;
  max: number;
  maxT: number;
  negative: number;
};

function statsFor(rows: readonly SummaryRow[], key: string): Stat | null {
  let s: Stat | null = null;
  let sum = 0;
  let sumSq = 0;
  for (const r of rows) {
    const v = r[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    if (!s) s = { n: 0, last: v, lastT: r.t, mean: 0, std: 0, min: v, minT: r.t, max: v, maxT: r.t, negative: 0 };
    s.n += 1;
    sum += v;
    sumSq += v * v;
    if (v < s.min) { s.min = v; s.minT = r.t; }
    if (v > s.max) { s.max = v; s.maxT = r.t; }
    if (v < 0) s.negative += 1;
    if (r.t >= s.lastT) { s.last = v; s.lastT = r.t; }
  }
  if (!s) return null;
  s.mean = sum / s.n;
  s.std = Math.sqrt(Math.max(0, sumSq / s.n - s.mean * s.mean));
  return s;
}

function digits(v: number): number {
  const a = Math.abs(v);
  return a >= 1000 ? 0 : a >= 10 ? 1 : 2;
}

/** Prices are the one unit where negative values are a story of their own. */
const isPriceUnit = (unit: string) => /€|EUR|ct/i.test(unit);

function useFormatters() {
  const { locale } = useLocale();
  const bcp = toBcp47(locale);
  return {
    // "-0" reads like an error; values that round to zero show as 0.
    num: (v: number, ref = v) => {
      const d = digits(ref);
      return formatDecimal(Number(v.toFixed(d)) === 0 ? 0 : v, d, locale);
    },
    when: (ms: number) =>
      new Date(ms).toLocaleString(bcp, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
    time: (ms: number) => new Date(ms).toLocaleTimeString(bcp, { hour: "2-digit", minute: "2-digit" }),
    day: (ms: number) => new Date(ms).toLocaleDateString(bcp, { weekday: "short", day: "2-digit", month: "2-digit" }),
  };
}

type Common = {
  rows: readonly SummaryRow[];
  series: MultiSeriesConfig[];
  leftUnit: string;
  rightUnit: string;
};

const unitOf = (s: MultiSeriesConfig, left: string, right: string) => (s.yAxisId === "right" ? right : left);

/** Key figures for the visible range: one strip for single series, one row per series otherwise. */
/** Same footprint as `StatKpis` while the chart data loads, so the chart below does not jump. */
export function StatKpisPlaceholder({ series }: { series: readonly MultiSeriesConfig[] }) {
  const t = useTranslations();
  if (series.length === 1) {
    return (
      <dl className="pm-kpis" aria-hidden>
        {[t("statistics.sumLast"), t("statistics.sumMean"), t("statistics.sumMin"), t("statistics.sumMax")].map((label) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="pm-kpi-value">–</dd>
            <dd className="pm-kpi-sub">&nbsp;</dd>
          </div>
        ))}
      </dl>
    );
  }
  // Header row plus one row per series, as in the multi-series table.
  return <div aria-hidden style={{ marginTop: 4, marginBottom: 18, minHeight: 33 + 29 * series.length }} />;
}

export function StatKpis({ rows, series, leftUnit, rightUnit, nowMs }: Common & { nowMs: number }) {
  const t = useTranslations();
  const f = useFormatters();
  if (rows.length === 0) return null;

  if (series.length === 1) {
    const s = series[0]!;
    const unit = unitOf(s, leftUnit, rightUnit);
    const past = rows.filter((r) => r.t <= nowMs);
    const future = rows.filter((r) => r.t > nowMs);
    const st = statsFor(past.length ? past : rows, s.dataKey);
    if (!st) return null;
    const ahead = future.length ? statsFor(future, s.dataKey) : null;
    const ref = Math.max(Math.abs(st.max), Math.abs(st.min));
    return (
      <dl className="pm-kpis" aria-label={t("statistics.sumAria")}>
        <div>
          <dt>{t("statistics.sumLast")}, {f.time(st.lastT)}</dt>
          <dd className="pm-kpi-value">{f.num(st.last, ref)}<small>{unit}</small></dd>
        </div>
        <div>
          <dt>{t("statistics.sumMean")}</dt>
          <dd className="pm-kpi-value">{f.num(st.mean, ref)}</dd>
          <dd className="pm-kpi-sub">{t("statistics.sumStd")} {f.num(st.std, ref)}</dd>
        </div>
        <div>
          <dt>{t("statistics.sumMin")}</dt>
          <dd className="pm-kpi-value">{f.num(st.min, ref)}</dd>
          <dd className="pm-kpi-sub">{f.when(st.minT)}</dd>
        </div>
        <div>
          <dt>{t("statistics.sumMax")}</dt>
          <dd className="pm-kpi-value">{f.num(st.max, ref)}</dd>
          <dd className="pm-kpi-sub">{f.when(st.maxT)}</dd>
        </div>
        {isPriceUnit(unit) ? (
          <div>
            <dt>{t("statistics.sumNegative")}</dt>
            <dd className="pm-kpi-value">{st.negative}</dd>
            <dd className="pm-kpi-sub">{t("statistics.sumOfValues", { count: String(st.n) })}</dd>
          </div>
        ) : null}
        {ahead ? (
          <div>
            <dt>{t("statistics.sumAhead")}</dt>
            <dd className="pm-kpi-value">{f.num(ahead.mean, ref)}</dd>
            <dd className="pm-kpi-sub">{t("statistics.sumMean")} · {f.day(future[0]!.t)}</dd>
          </div>
        ) : null}
      </dl>
    );
  }

  const perSeries = series
    .map((s) => ({ s, st: statsFor(rows, s.dataKey) }))
    .filter((x): x is { s: MultiSeriesConfig; st: Stat } => x.st != null);
  if (perSeries.length === 0) return null;
  return (
    <div className="pm-days" style={{ marginTop: 4, marginBottom: 18, overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th />
            <th>{t("statistics.sumLast")}</th>
            <th>{t("statistics.sumMean")}</th>
            <th>{t("statistics.sumMin")}</th>
            <th>{t("statistics.sumMax")}</th>
          </tr>
        </thead>
        <tbody>
          {perSeries.map(({ s, st }) => (
            <tr key={s.dataKey}>
              <td>
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: s.color }} />
                {s.label}
              </td>
              <td>{f.num(st.last, st.max)}<small>{unitOf(s, leftUnit, rightUnit)}</small></td>
              <td>{f.num(st.mean, st.max)}</td>
              <td>{f.num(st.min, st.max)}</td>
              <td>{f.num(st.max, st.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Day = { key: string; t: number; mean: number; min: number; minT: number; max: number; maxT: number; negative: number };

function dailyStats(rows: readonly SummaryRow[], key: string): Day[] {
  const byDay = new Map<string, Day & { sum: number; n: number }>();
  for (const r of rows) {
    const v = r[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const d = new Date(r.t);
    const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const e = byDay.get(k);
    if (!e) {
      byDay.set(k, { key: k, t: r.t, mean: 0, sum: v, n: 1, min: v, minT: r.t, max: v, maxT: r.t, negative: v < 0 ? 1 : 0 });
    } else {
      e.sum += v;
      e.n += 1;
      if (v < e.min) { e.min = v; e.minT = r.t; }
      if (v > e.max) { e.max = v; e.maxT = r.t; }
      if (v < 0) e.negative += 1;
    }
  }
  return [...byDay.values()].map((e) => ({ ...e, mean: e.sum / e.n })).sort((a, b) => b.t - a.t);
}

const MAX_DAY_SPAN_MS = 32 * 86_400_000;

/** Daily mean, low, high (with time), spread and negative count; single-series pages only. */
export function StatDayTable({
  rows,
  startMs,
  endMs,
  series,
  leftUnit,
  rightUnit,
  nowMs,
}: Common & { startMs: number; endMs: number; nowMs: number }) {
  const t = useTranslations();
  const f = useFormatters();
  const [all, setAll] = useState(false);
  if (series.length !== 1 || endMs - startMs > MAX_DAY_SPAN_MS) return null;
  const s = series[0]!;
  const unit = unitOf(s, leftUnit, rightUnit);
  const days = dailyStats(rows, s.dataKey);
  if (days.length < 2) return null;
  const ref = Math.max(...days.map((d) => Math.max(Math.abs(d.max), Math.abs(d.min))));
  const price = isPriceUnit(unit);
  const today = new Date(nowMs).toDateString();
  const shown = all ? days : days.slice(0, 8);
  return (
    <section className="pm-days" aria-labelledby="days-h">
      <h3 id="days-h">{t("statistics.sumDays")}</h3>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>{t("statistics.sumDay")}</th>
              <th>{t("statistics.sumMean")} {unit}</th>
              <th>{t("statistics.sumMin")}</th>
              <th>{t("statistics.sumMax")}</th>
              <th>{t("statistics.sumSpread")}</th>
              {price ? <th>{t("statistics.sumNegativeShort")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => {
              const future = d.t > nowMs && new Date(d.t).toDateString() !== today;
              return (
                <tr key={d.key} className={future ? "is-future" : undefined}>
                  <td>{f.day(d.t)}{future ? <small>{t("statistics.sumAheadShort")}</small> : null}</td>
                  <td>{f.num(d.mean, ref)}</td>
                  <td>{f.num(d.min, ref)}<small>{f.time(d.minT)}</small></td>
                  <td>{f.num(d.max, ref)}<small>{f.time(d.maxT)}</small></td>
                  <td>{f.num(d.max - d.min, ref)}</td>
                  {price ? <td>{d.negative}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {days.length > 8 ? (
        <button
          type="button"
          className="mt-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg-strong)]"
          onClick={() => setAll((v) => !v)}
        >
          {all ? "−" : t("figures.plantAllCount", { count: String(days.length) })}
        </button>
      ) : null}
    </section>
  );
}
