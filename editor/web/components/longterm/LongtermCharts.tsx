"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { getPsrColor } from "@/lib/generation-source-colors";
import { formatNumber } from "@/lib/i18n/format";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

import styles from "./LongtermCharts.module.css";

type SmardMonthly = {
  months: string[];
  series: Record<string, (number | null)[]>;
  source: { name: string; url: string; license: string };
  fetchedAt: string;
};
type InstalledYearly = {
  years: number[];
  series: Record<string, (number | null)[]>;
  source: { name: string; url: string; license: string };
};

/** Stack order bottom → top; colours follow the chart palette (PSR B01–B20). */
const GENERATION: { key: string; color: string; renewable: boolean }[] = [
  { key: "nuclear", color: getPsrColor("B14"), renewable: false },
  { key: "lignite", color: getPsrColor("B02"), renewable: false },
  { key: "hardCoal", color: "#57534e", renewable: false },
  { key: "gas", color: getPsrColor("B04"), renewable: false },
  { key: "otherConventional", color: getPsrColor("B20"), renewable: false },
  { key: "pumpedStorage", color: getPsrColor("B10"), renewable: false },
  { key: "biomass", color: getPsrColor("B01"), renewable: true },
  { key: "hydro", color: getPsrColor("B12"), renewable: true },
  { key: "otherRenewable", color: getPsrColor("B15"), renewable: true },
  { key: "windOffshore", color: getPsrColor("B18"), renewable: true },
  { key: "windOnshore", color: getPsrColor("B19"), renewable: true },
  { key: "solar", color: getPsrColor("B16"), renewable: true },
];

const CAPACITY: { key: string; color: string; planned?: string }[] = [
  { key: "nuclear", color: getPsrColor("B14") },
  { key: "lignite", color: getPsrColor("B02") },
  { key: "hardCoal", color: "#57534e" },
  { key: "gas", color: getPsrColor("B04") },
  { key: "oil", color: getPsrColor("B06") },
  { key: "otherConventional", color: getPsrColor("B20") },
  { key: "pumpedStorage", color: getPsrColor("B10") },
  { key: "battery", color: "#a78bfa" },
  { key: "biomass", color: getPsrColor("B01") },
  { key: "hydro", color: getPsrColor("B12") },
  { key: "windOffshore", color: getPsrColor("B18"), planned: "windOffshorePlanned" },
  { key: "windOnshore", color: getPsrColor("B19"), planned: "windOnshorePlanned" },
  { key: "solar", color: getPsrColor("B16"), planned: "solarPlanned" },
];

const PAD = { l: 44, r: 12, t: 22, b: 26 };

/** Chart width in CSS px, so axis text keeps its size at every card width. */
function useChartWidth(fallback = 760): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => { if (el.clientWidth > 0) setWidth(Math.round(el.clientWidth)); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function useJson<T>(url: string): T | null | "error" {
  const [state, setState] = useState<T | null | "error">(null);
  useEffect(() => {
    let cancelled = false;
    fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: T) => { if (!cancelled) setState(d); })
      .catch(() => { if (!cancelled) setState("error"); });
    return () => { cancelled = true; };
  }, [url]);
  return state;
}

/** Round tick step (1/2/2.5/5 × 10^k) giving at most four intervals; returns the axis max as well. */
function niceScale(v: number): { max: number; ticks: number[] } {
  if (!(v > 0)) return { max: 1, ticks: [0, 1] };
  const raw = v / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((c) => c * mag >= raw) ?? 10) * mag;
  const max = Math.ceil(v / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= max + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { max, ticks };
}

function monthLabel(key: string, locale: SupportedLocale, style: "short" | "long" = "short"): string {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat(toBcp47(locale), { month: style === "long" ? "long" : "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y!, m! - 1, 1)));
}

function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.card}>
      <header className={styles.cardHead}><h2>{title}</h2>{aside}</header>
      {children}
    </section>
  );
}

function Tooltip({ x, chartWidth, children }: { x: number; chartWidth: number; children: ReactNode }) {
  const left = `${(x / chartWidth) * 100}%`;
  const flip = x > chartWidth * 0.6;
  return <div className={styles.tooltip} style={{ left, transform: flip ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}>{children}</div>;
}

function useHoverIndex(count: number, x0: number, x1: number, W: number) {
  const [index, setIndex] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    if (!svg || count === 0) return;
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const i = Math.round(((x - x0) / Math.max(1, x1 - x0)) * (count - 1));
    setIndex(Math.max(0, Math.min(count - 1, i)));
  };
  return { ref, index, onMove, onLeave: () => setIndex(null) };
}

function YearlyMix({ data }: { data: SmardMonthly }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const years = useMemo(() => {
    const byYear = new Map<string, number[]>();
    data.months.forEach((m, i) => {
      const y = m.slice(0, 4);
      byYear.set(y, [...(byYear.get(y) ?? []), i]);
    });
    return [...byYear].map(([year, idx]) => {
      const sum = (key: string) => idx.reduce((s, i) => s + (data.series[key]?.[i] ?? 0), 0) / 1e6;
      const values = GENERATION.map((g) => sum(g.key));
      const total = values.reduce((s, v) => s + v, 0);
      const renewable = GENERATION.reduce((s, g, i) => s + (g.renewable ? values[i]! : 0), 0);
      const lastMonth = data.months[idx.at(-1)!]!;
      return { year, values, total, share: total > 0 ? renewable / total : null, load: sum("load"), partial: idx.length < 12 ? lastMonth : null };
    }).filter((y) => y.total > 0);
  }, [data]);
  const [wrapRef, W] = useChartWidth();
  const H = Math.max(240, Math.min(320, W * 0.42));
  const { max, ticks } = niceScale(Math.max(...years.map((y) => y.total)));
  const innerW = W - PAD.l - PAD.r;
  const slot = innerW / years.length;
  const barW = Math.min(44, slot * 0.68);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const [hover, setHover] = useState<number | null>(null);
  const fmt = (v: number, d = 1) => formatNumber(v, { maximumFractionDigits: d, minimumFractionDigits: d }, locale);
  const h = hover != null ? years[hover] : null;
  return (
    <Card title={t("longterm.yearlyMix")} aside={<span className={styles.unit}>TWh</span>}>
      <div className={styles.chartWrap} ref={wrapRef}>
        <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={t("longterm.yearlyMix")}
          onPointerLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className={styles.grid} />
              <text x={PAD.l - 6} y={y(v) + 3} className={styles.axis} textAnchor="end">{formatNumber(v, { maximumFractionDigits: 0 }, locale)}</text>
            </g>
          ))}
          {years.map((yr, i) => {
            const cx = PAD.l + slot * i + slot / 2;
            let acc = 0;
            return (
              <g key={yr.year} className={`${styles.bar} ${hover === i ? styles.barActive : ""} ${hover != null && hover !== i ? styles.barDim : ""}`}
                onPointerEnter={() => setHover(i)}>
                <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
                {yr.values.map((v, k) => {
                  const y0 = y(acc);
                  acc += v;
                  return <rect key={k} x={cx - barW / 2} y={y(acc)} width={barW} height={Math.max(0, y0 - y(acc))} fill={GENERATION[k]!.color}
                    opacity={yr.partial ? 0.55 : 1} />;
                })}
                {yr.share != null ? <text x={cx} y={y(yr.total) - 6} textAnchor="middle" className={styles.barLabel}>{fmt(yr.share * 100, 0)} %</text> : null}
                <text x={cx} y={H - 8} textAnchor="middle" className={styles.axis}>{yr.partial ? `${yr.year}*` : yr.year}</text>
              </g>
            );
          })}
        </svg>
        {h && hover != null ? (
          <Tooltip x={PAD.l + slot * hover + slot / 2} chartWidth={W}>
            <strong>{h.year}{h.partial ? ` · ${t("longterm.until", { month: monthLabel(h.partial, locale) })}` : ""}</strong>
            <table>
              <tbody>
                {[...GENERATION].map((g, k) => ({ g, v: h.values[k]! })).reverse().filter(({ v }) => v > 0.05).map(({ g, v }) => (
                  <tr key={g.key}><td><i style={{ background: g.color }} />{t(`longterm.src_${g.key}` as TranslationKey)}</td><td>{fmt(v)}</td></tr>
                ))}
                <tr className={styles.sum}><td>{t("longterm.total")}</td><td>{fmt(h.total)}</td></tr>
                <tr><td>{t("longterm.share")}</td><td>{h.share != null ? `${fmt(h.share * 100)} %` : "–"}</td></tr>
                <tr><td>{t("longterm.load")}</td><td>{fmt(h.load)}</td></tr>
              </tbody>
            </table>
          </Tooltip>
        ) : null}
      </div>
      <ul className={styles.legend}>
        {[...GENERATION].reverse().map((g) => <li key={g.key}><i style={{ background: g.color }} />{t(`longterm.src_${g.key}` as TranslationKey)}</li>)}
      </ul>
    </Card>
  );
}

function MonthlyLine({ data, title, unit, values, color, digits, min0 = true }: {
  data: SmardMonthly; title: string; unit: string; values: (number | null)[]; color: string; digits: number; min0?: boolean;
}) {
  const { locale } = useLocale();
  const [wrapRef, W] = useChartWidth(520);
  const H = 190;
  const first = values.findIndex((v) => v != null);
  const months = data.months.slice(Math.max(0, first));
  const vals = values.slice(Math.max(0, first));
  const finite = vals.filter((v): v is number => v != null);
  const lo = min0 ? 0 : Math.min(0, ...finite);
  const { max: hi, ticks } = niceScale(Math.max(...finite));
  const x0 = PAD.l, x1 = W - PAD.r;
  const x = (i: number) => x0 + ((x1 - x0) * i) / Math.max(1, months.length - 1);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo || 1));
  let d = "";
  let open = false;
  vals.forEach((v, i) => {
    if (v == null) { open = false; return; }
    d += `${open ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    open = true;
  });
  const area = `${d}L${x(vals.length - 1).toFixed(1)},${y(lo).toFixed(1)}L${x(Math.max(0, vals.findIndex((v) => v != null))).toFixed(1)},${y(lo).toFixed(1)}Z`;
  const { ref, index, onMove, onLeave } = useHoverIndex(months.length, x0, x1, W);
  const yearTicks = months.map((m, i) => ({ m, i })).filter(({ m }) => m.endsWith("-01") && Number(m.slice(0, 4)) % (W < 560 ? 4 : 2) === 0);
  const fmt = (v: number) => formatNumber(v, { maximumFractionDigits: digits, minimumFractionDigits: digits }, locale);
  return (
    <Card title={title} aside={<span className={styles.unit}>{unit}</span>}>
      <div className={styles.chartWrap} ref={wrapRef}>
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={styles.svg} onPointerMove={onMove} onPointerLeave={onLeave} role="img" aria-label={title}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={x0} x2={x1} y1={y(v)} y2={y(v)} className={styles.grid} />
              <text x={x0 - 6} y={y(v) + 3} textAnchor="end" className={styles.axis}>{formatNumber(v, { maximumFractionDigits: 0 }, locale)}</text>
            </g>
          ))}
          {yearTicks.map(({ m, i }) => <text key={m} x={x(i)} y={H - 8} textAnchor="middle" className={styles.axis}>{m.slice(0, 4)}</text>)}
          <path d={area} fill={color} opacity={0.12} />
          <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
          {index != null && vals[index] != null ? (
            <g className={styles.cross}>
              <line x1={x(index)} x2={x(index)} y1={PAD.t} y2={H - PAD.b} />
              <circle cx={x(index)} cy={y(vals[index]!)} r={4} fill={color} />
            </g>
          ) : null}
        </svg>
        {index != null && vals[index] != null ? (
          <Tooltip x={x(index)} chartWidth={W}>
            <strong>{monthLabel(months[index]!, locale, "long")}</strong>
            <span className={styles.tipValue}>{fmt(vals[index]!)} {unit}</span>
          </Tooltip>
        ) : null}
      </div>
    </Card>
  );
}

function InstalledCapacity({ data }: { data: InstalledYearly }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [wrapRef, W] = useChartWidth();
  const thisYear = new Date().getFullYear();
  const years = data.years.filter((year) => year <= 2030);
  const actualCount = years.filter((year) => year <= thisYear).length;
  const H = Math.max(240, Math.min(320, W * 0.42));
  const x0 = PAD.l, x1 = W - PAD.r;
  const x = (i: number) => x0 + ((x1 - x0) * i) / Math.max(1, years.length - 1);
  const value = (key: string, i: number) => data.series[key]?.[data.years.indexOf(years[i]!)] ?? null;
  const all = CAPACITY.flatMap((c) => years.map((_, i) => [value(c.key, i), c.planned ? value(c.planned, i) : null]).flat())
    .filter((v): v is number => v != null);
  const { max, ticks } = niceScale(Math.max(1, ...all));
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const { ref, index, onMove, onLeave } = useHoverIndex(years.length, x0, x1, W);
  const fmt = (v: number) => formatNumber(v, { maximumFractionDigits: 1, minimumFractionDigits: 1 }, locale);
  const [focus, setFocus] = useState<string | null>(null);
  const linePath = (key: string, from = 0, to = actualCount) => {
    let d = "";
    let open = false;
    for (let i = from; i < to; i += 1) {
      const v = value(key, i);
      if (v == null) { open = false; continue; }
      d += `${open ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      open = true;
    }
    return d;
  };
  return (
    <Card title={t("longterm.installed")} aside={<span className={styles.unit}>GW</span>}>
      <div className={styles.chartWrap} ref={wrapRef}>
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={styles.svg} onPointerMove={onMove} onPointerLeave={onLeave} role="img" aria-label={t("longterm.installed")}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={x0} x2={x1} y1={y(v)} y2={y(v)} className={styles.grid} />
              <text x={x0 - 6} y={y(v) + 3} textAnchor="end" className={styles.axis}>{formatNumber(v, { maximumFractionDigits: 0 }, locale)}</text>
            </g>
          ))}
          {years.map((year, i) => (year % (W < 560 ? 6 : 4) === 2 || i === years.length - 1
            ? <text key={year} x={x(i)} y={H - 8} textAnchor="middle" className={styles.axis}>{year}</text> : null))}
          <rect x={x(actualCount - 1)} y={PAD.t} width={Math.max(0, x1 - x(actualCount - 1))} height={H - PAD.t - PAD.b} className={styles.future} />
          {CAPACITY.map((c) => {
            const dim = focus != null && focus !== c.key;
            const planned = c.planned ? years.map((_, i) => ({ i, v: value(c.planned!, i) })).filter((pt): pt is { i: number; v: number } => pt.v != null) : [];
            const last = actualCount - 1;
            const lastValue = value(c.key, last);
            const target = planned.filter((pt) => pt.i >= last);
            return (
              <g key={c.key} className={styles.series} opacity={dim ? 0.18 : 1}>
                <path d={linePath(c.key)} fill="none" stroke={c.color} strokeWidth={focus === c.key ? 2.6 : 1.8} strokeLinejoin="round" />
                {target.length > 0 && lastValue != null ? (
                  <polyline points={[`${x(last).toFixed(1)},${y(lastValue).toFixed(1)}`, ...target.filter((pt) => pt.i > last).map((pt) => `${x(pt.i).toFixed(1)},${y(pt.v).toFixed(1)}`)].join(" ")}
                    fill="none" stroke={c.color} strokeWidth={1.5} strokeDasharray="4 3" />
                ) : null}
                {planned.map((pt) => <circle key={pt.i} cx={x(pt.i)} cy={y(pt.v)} r={2.6} fill="var(--bg-surface)" stroke={c.color} strokeWidth={1.4} />)}
              </g>
            );
          })}
          {index != null ? <line x1={x(index)} x2={x(index)} y1={PAD.t} y2={H - PAD.b} className={styles.crossLine} /> : null}
        </svg>
        {index != null ? (
          <Tooltip x={x(index)} chartWidth={W}>
            <strong>{years[index]}</strong>
            <table>
              <tbody>
                {[...CAPACITY].reverse().map((c) => ({ c, v: index < actualCount ? value(c.key, index) : null, p: c.planned ? value(c.planned, index) : null }))
                  .filter(({ v, p }) => (v != null && v > 0.05) || p != null)
                  .map(({ c, v, p }) => (
                    <tr key={c.key}>
                      <td><i style={{ background: c.color }} />{t(`longterm.src_${c.key}` as TranslationKey)}</td>
                      <td>{v != null && v > 0.05 ? fmt(v) : ""}{p != null ? ` (${t("longterm.target")} ${fmt(p)})` : ""}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Tooltip>
        ) : null}
      </div>
      <ul className={styles.legend}>
        {[...CAPACITY].reverse().map((c) => (
          <li key={c.key} onPointerEnter={() => setFocus(c.key)} onPointerLeave={() => setFocus(null)} className={styles.legendItem}>
            <i style={{ background: c.color }} />{t(`longterm.src_${c.key}` as TranslationKey)}
          </li>
        ))}
        <li><i className={styles.dashed} style={{ borderColor: "var(--fg-muted)" }} />{t("longterm.target")}</li>
      </ul>
    </Card>
  );
}

export default function LongtermCharts() {
  const t = useTranslations();
  const smard = useJson<SmardMonthly>("/data/longterm/smard-monthly.json");
  const installed = useJson<InstalledYearly>("/data/longterm/installed-power-yearly.json");
  const shares = useMemo(() => {
    if (!smard || smard === "error") return [];
    return smard.months.map((_, i) => {
      let total = 0, ren = 0, any = false;
      for (const g of GENERATION) {
        const v = smard.series[g.key]?.[i];
        if (v == null) continue;
        any = true;
        total += v;
        if (g.renewable) ren += v;
      }
      return any && total > 0 ? (ren / total) * 100 : null;
    });
  }, [smard]);
  if (smard === "error" || installed === "error") return <p className={styles.error}>—</p>;
  return (
    <div className={styles.root}>
      {smard ? <YearlyMix data={smard} /> : <div className={styles.skeleton} style={{ height: 380 }} />}
      <div className={styles.row}>
        {smard ? <MonthlyLine data={smard} title={t("longterm.renewableShare")} unit="%" values={shares} color={getPsrColor("B01")} digits={1} /> : <div className={styles.skeleton} style={{ height: 250 }} />}
        {smard ? <MonthlyLine data={smard} title={t("longterm.price")} unit="€/MWh" values={smard.series.price ?? []} color={getPsrColor("B04")} digits={2} min0={false} /> : <div className={styles.skeleton} style={{ height: 250 }} />}
      </div>
      {installed ? <InstalledCapacity data={installed} /> : <div className={styles.skeleton} style={{ height: 380 }} />}
      <p className={styles.sources}>
        {t("longterm.source")}: <a href="https://www.smard.de" target="_blank" rel="noopener noreferrer">SMARD</a> (Bundesnetzagentur, CC BY 4.0) ·{" "}
        <a href="https://www.energy-charts.info" target="_blank" rel="noopener noreferrer">Energy-Charts</a> (Fraunhofer ISE, CC BY 4.0)
      </p>
    </div>
  );
}
