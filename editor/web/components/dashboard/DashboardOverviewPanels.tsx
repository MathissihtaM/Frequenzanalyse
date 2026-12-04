"use client";
import "@/lib/i18n/ns/dashboard";

import { generationChanges, renewableComparison, strongestBorders, negativePrices, pumping } from "@/lib/dashboard-insights";
import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  OVERVIEW_BLOB_PATHS,
  DEFAULT_OVERVIEW_BLOCKS,
  OVERVIEW_LOAD_PATH,
  OVERVIEW_PRICE_PATH,
  OVERVIEW_STORAGE_PATH,
  overviewPhysicalPaths,
  buildOverviewNow,
  buildOverviewTimeline,
  buildOverviewTomorrow,
  PRICE_SLOT_MS,
  slotPrices,
  priceStats,
  lastPointAtOrBefore,
  localDayBounds,
  niceAxisMax,
  overviewRangeWindow,
  renewableShareInWindow,
  type OverviewBlockId,
  type OverviewGroupId,
  type OverviewPoint,
  type OverviewRangeId,
  type OverviewSeriesMap,
  type OverviewTimeline,
} from "@/lib/dashboard-overview";
import { getPsrColor, getPsrLabel, GENERATION_GROUP_COLORS } from "@/lib/generation-source-colors";
import { OVERVIEW_DEFAULT_WIDTH, type GridWidth } from "@/lib/dashboard-layout";
import { loadDashboardPrices, loadDashboardSnapshot, pricesAt, snapshotEntries } from "@/lib/dashboard-snapshot";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { scalarPointsFromDoc } from "@/lib/hourly-merge";
import { formatNumber } from "@/lib/i18n/format";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { MS_HOUR } from "@/lib/time-units";
import { isSyncZone, ZONE_NEIGHBORS, zoneLabel } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

import DeferredGuestChartMount from "./DeferredGuestChartMount";
import { ChartHover, useFillHeight } from "./ChartHover";
import NeighborPriceMap, { priceRampColor, type NeighborFlow } from "./NeighborPriceMap";
import { fetchZoneBorderPhysicalFlows } from "@/lib/de-physical-flows";
import styles from "./DashboardOverviewPanels.module.css";

const REFRESH_MS = 5 * 60_000;

const GROUP_LABEL: Record<OverviewGroupId, TranslationKey> = {
  nuclear: "dashboard.ovGenNuclear",
  other: "dashboard.ovGenOther",
  gas: "dashboard.ovGenGas",
  coal: "dashboard.ovGenCoal",
  renewableOther: "dashboard.ovGenRenewableOther",
  windOffshore: "dashboard.ovGenWindOffshore",
  windOnshore: "dashboard.ovGenWindOnshore",
  solar: "dashboard.ovGenSolar",
};
const GROUP_COLOR: Record<OverviewGroupId, string> = {
  nuclear: getPsrColor("B14"),
  gas: getPsrColor("B04"),
  coal: getPsrColor("B02"),
  renewableOther: GENERATION_GROUP_COLORS.renewable,
  windOffshore: getPsrColor("B18"),
  windOnshore: getPsrColor("B19"),
  solar: getPsrColor("B16"),
  other: getPsrColor("B20"),
};
const generationColor = (id: OverviewGroupId) => GROUP_COLOR[id];

function toSeries(entries: Awaited<ReturnType<typeof fetchEntsoeBlobs>>): OverviewSeriesMap {
  const map = new Map<string, OverviewPoint[]>();
  for (const entry of entries) {
    if (!entry.ok || !entry.json) {
      // Keep transport failures distinguishable from a successfully fetched,
      // unpublished (empty) production type. Never turn a failed source into zero.
      if (entry.status !== 404) map.set(entry.path, [{ t: Number.NaN, v: Number.NaN }]);
      continue;
    }
    const points = scalarPointsFromDoc(entry.json).sort((a, b) => a.t - b.t);
    map.set(entry.path, points);
  }
  return map;
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => { if (!document.hidden) setNow(Date.now()); };
    const id = window.setInterval(update, REFRESH_MS);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", update); };
  }, []);
  return now;
}

const OVERVIEW_CACHE_PREFIX = "pm-ov-cache-v1:";
/** Last-known values older than this are not shown while the fresh request runs. */
const OVERVIEW_CACHE_MAX_AGE_MS = 6 * 60 * 60_000;

function readCachedSeries(cacheKey: string, fromMs: number, toMs: number): OverviewSeriesMap | null {
  try {
    const raw = window.localStorage.getItem(OVERVIEW_CACHE_PREFIX + cacheKey);
    if (!raw) return null;
    const doc = JSON.parse(raw) as { savedAt: number; fromMs: number; toMs: number; series: [string, OverviewPoint[]][] };
    if (Date.now() - doc.savedAt > OVERVIEW_CACHE_MAX_AGE_MS || doc.fromMs !== fromMs || doc.toMs !== toMs) return null;
    return new Map(doc.series);
  } catch {
    return null;
  }
}

function writeCachedSeries(cacheKey: string, fromMs: number, toMs: number, series: OverviewSeriesMap): void {
  try {
    window.localStorage.setItem(
      OVERVIEW_CACHE_PREFIX + cacheKey,
      JSON.stringify({ savedAt: Date.now(), fromMs, toMs, series: [...series] }),
    );
  } catch {
    // Storage full or blocked: the dashboard still works, only without the instant first paint.
  }
}

/** Where the shown series came from; a later source only replaces an earlier, weaker one. */
type SeriesSource = "cache" | "snapshot" | "api";
const SOURCE_RANK: Record<SeriesSource, number> = { cache: 0, snapshot: 1, api: 2 };
type SeriesState = { key: string; series: OverviewSeriesMap | null; failed: boolean; source: SeriesSource };

/** API results always win; cache and snapshot only fill in until the API has answered. */
function acceptSeries(prev: SeriesState, next: SeriesState): SeriesState {
  if (prev.key === next.key && SOURCE_RANK[prev.source] >= SOURCE_RANK[next.source] && prev.series) return prev;
  return next;
}

/**
 * Loads the requested time window from the current snapshot and fills gaps from the API.
 * `enabled: false` skips the request
 * while the zone is being resolved. Local storage can supply the first paint.
 */
function useOverviewSeries(
  zone: string,
  fromMs: number,
  toMs: number,
  refreshKey: number,
  enabled = true,
  cacheKey?: string,
) {
  const [state, setState] = useState<SeriesState>({ key: "", series: null, failed: false, source: "cache" });
  const paths = useMemo(() => [...OVERVIEW_BLOB_PATHS.filter(path => path !== OVERVIEW_STORAGE_PATH || cacheKey === "short"), ...(cacheKey === "short" && isSyncZone(zone) ? overviewPhysicalPaths(zone) : [])], [zone, cacheKey]);
  const key = `${zone}|${fromMs}|${toMs}|${refreshKey}`;
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const storeKey = cacheKey ? `${cacheKey}:${zone}` : null;
    if (storeKey) {
      const cached = readCachedSeries(storeKey, fromMs, toMs);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
      if (cached) setState((prev) => acceptSeries(prev, { key, series: cached, failed: false, source: "cache" }));
    }
    async function load() {
      const snapshot = toMs - fromMs < 10 * 24 * MS_HOUR ? await loadDashboardSnapshot(zone) : null;
      if (cancelled) return;
      const covered = paths.flatMap((path) => snapshotEntries(snapshot, [path], fromMs, toMs) ?? []);
      if (covered.some((entry) => entry.ok)) {
        const series = toSeries(covered);
        setState((prev) => acceptSeries(prev, { key, series, failed: false, source: "snapshot" }));
      }
      const current = snapshot && Date.now() - Date.parse(snapshot.builtAt) <= 20 * 60_000;
      const coveredPaths = new Set(current ? covered.map((entry) => entry.path) : []);
      const missing = paths.filter((path) => !coveredPaths.has(path));
      if (!missing.length) return;
      const extra = await fetchEntsoeBlobs(missing, { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(), zone });
      if (cancelled) return;
      const merged = new Map(covered.map((entry) => [entry.path, entry]));
      for (const entry of extra) {
        if (entry.ok || entry.status === 404 || !merged.get(entry.path)?.ok) merged.set(entry.path, entry);
      }
      const entries = [...merged.values()];
      const series = toSeries(entries);
      setState({ key, series, failed: !entries.some((entry) => entry.ok), source: "api" });
      if (storeKey && entries.some((entry) => entry.ok)) writeCachedSeries(storeKey, fromMs, toMs, series);
    }
    void load()
      .catch(() => {
        if (cancelled) return;
        setState((prev) => ({ ...prev, key, series: prev.key.startsWith(`${zone}|${fromMs}|${toMs}|`) ? prev.series : null, failed: true }));
      });
    return () => { cancelled = true; };
  }, [zone, fromMs, toMs, key, enabled, cacheKey, paths]);
  // A change of zone or reporting window starts a new view.
  const sameWindow = state.key.startsWith(`${zone}|${fromMs}|${toMs}|`);
  return { series: sameWindow ? state.series : null, failed: sameWindow && state.failed };
}

function useNeighborPrices(zone: string, now: number) {
  const [state, setState] = useState<{ zone: string; rows: { zone: string; price: number }[] } | null>(null);
  const neighbors = useMemo(() => (isSyncZone(zone) ? [zone, ...ZONE_NEIGHBORS[zone]] : [zone]), [zone]);
  const slot = Math.floor(now / PRICE_SLOT_MS);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const t = slot * PRICE_SLOT_MS;
      const prices = await loadDashboardPrices();
      if (cancelled) return;
      const rows = pricesAt(prices, neighbors, t) ?? [];
      if (rows.length) setState({ zone, rows });
      const covered = new Set(rows.map((row) => row.zone));
      const from = new Date(t - 3 * MS_HOUR).toISOString();
      const to = new Date(t + 2 * MS_HOUR).toISOString();
      const extra = await Promise.all(neighbors.filter((z) => !covered.has(z)).map(async (z) => {
        try {
          const entries = await fetchEntsoeBlobs([OVERVIEW_PRICE_PATH], { from, to, zone: z });
          const point = lastPointAtOrBefore(toSeries(entries).get(OVERVIEW_PRICE_PATH) ?? [], t);
          return point && t - point.t <= MS_HOUR ? { zone: z, price: point.v } : null;
        } catch { return null; }
      }));
      if (!cancelled) setState({ zone, rows: [...rows, ...extra.filter((r) => r !== null)].sort((a, b) => b.price - a.price) });
    }
    void load();
    return () => { cancelled = true; };
  }, [zone, neighbors, slot]);
  // A zone switch must not keep showing the previous zone's neighbours.
  return state?.zone === zone ? state.rows : null;
}

/**
 * Net cross-border flow per neighbour as the mean of the last 24 hours (MW, positive = export),
 * so every border shows a value even when single 15-minute readings are still missing.
 */
function useNeighborFlows(zone: string, now: number): NeighborFlow[] | null {
  const [state, setState] = useState<{ key: string; flows: NeighborFlow[] } | null>(null);
  const slot = Math.floor(now / (15 * 60_000));
  const key = `${zone}|${slot}`;
  useEffect(() => {
    if (!isSyncZone(zone)) return;
    let cancelled = false;
    const to = slot * 15 * 60_000;
    fetchZoneBorderPhysicalFlows(zone, {
      timeMode: "range",
      from: new Date(to - 24 * 3_600_000).toISOString(),
      to: new Date(to).toISOString(),
      stat: "mean",
    })
      .then((res) => {
        const net = new Map<string, number>();
        for (const f of res.exportFlows) net.set(f.counterpart, (net.get(f.counterpart) ?? 0) + f.value);
        for (const f of res.importFlows) net.set(f.counterpart, (net.get(f.counterpart) ?? 0) - f.value);
        if (!cancelled) setState({ key, flows: [...net].map(([z, mw]) => ({ zone: z, netMw: mw })) });
      })
      .catch(() => { if (!cancelled) setState({ key, flows: [] }); });
    return () => { cancelled = true; };
  }, [zone, key, slot]);
  return state?.key === key ? state.flows : null;
}

function fmt(value: number, digits: number, locale: SupportedLocale): string {
  return formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits }, locale);
}
function timeLabel(ms: number, locale: SupportedLocale): string {
  return new Date(ms).toLocaleTimeString(toBcp47(locale), { hour: "2-digit", minute: "2-digit" });
}
function dayLabel(ms: number, locale: SupportedLocale): string {
  return new Date(ms).toLocaleDateString(toBcp47(locale), { weekday: "short", day: "2-digit", month: "2-digit" });
}

/** Step path for hourly values; null values break the line. */
function stepPath(values: (number | null)[], x0: number, x1: number, y: (v: number) => number): string {
  const n = values.length;
  let d = "";
  let open = false;
  values.forEach((v, i) => {
    if (v == null) { open = false; return; }
    const xa = x0 + ((x1 - x0) * i) / n;
    const xb = x0 + ((x1 - x0) * (i + 1)) / n;
    d += open ? `V${y(v).toFixed(1)}H${xb.toFixed(1)}` : `M${xa.toFixed(1)},${y(v).toFixed(1)}H${xb.toFixed(1)}`;
    open = true;
  });
  return d;
}

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={`${styles.card} ${className ?? ""}`}>{children}</section>;
}

export const OVERVIEW_BLOCK_LABEL: Record<OverviewBlockId, TranslationKey> = {
  price: "dashboard.ovBlockPrice",
  mix: "dashboard.ovBlockMix",
  demand: "dashboard.ovDemandToday",
  ramps: "dashboard.ramps",
  forecastCheck: "dashboard.forecastCheck",
  borderLeaders: "dashboard.borderLeaders",
  negativePrices: "dashboard.negativePrices",
  pumping: "dashboard.pumping",

  loadTrade: "dashboard.ovBalance",
  week: "dashboard.ovBlockWeek",
  tomorrow: "dashboard.ovBlockTomorrow",
  neighbors: "dashboard.ovBlockNeighbors",
};

/** Class names shared with the personal dashboard grid (colour tokens live on .root). */
export const overviewGridClass = `${styles.root} ${styles.grid}`;
export const gridSpanClass = (w: GridWidth) => styles[`w${w}`] ?? "";

type OverviewData = {
  now: number;
  zone: string;
  locale: SupportedLocale;
  bounds: ReturnType<typeof localDayBounds>;
  /** Yesterday 00:00 to the end of tomorrow: enough for every card except the history chart. */
  series: OverviewSeriesMap | null;
  refreshKey: number;
  ready: boolean;
  failed: boolean;
  nowData: ReturnType<typeof buildOverviewNow> | null;
  tomorrow: ReturnType<typeof buildOverviewTomorrow> | null;
};

const OverviewDataContext = createContext<OverviewData | null>(null);

/**
 * Shares the short dashboard window. History and neighbouring zones load with their cards.
 */
export function OverviewDataProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const { zone, ready } = useZone();
  const now = useNow();
  const bounds = useMemo(() => localDayBounds(now), [now]);
  const refreshKey = Math.floor(now / REFRESH_MS);
  const yesterdayStart = useMemo(() => {
    const d = new Date(bounds.todayStart);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
  }, [bounds.todayStart]);
  const { series, failed } = useOverviewSeries(zone, yesterdayStart, bounds.tomorrowEnd, refreshKey, ready, "short");
  const nowData = useMemo(() => (series ? buildOverviewNow(series, now, bounds, isSyncZone(zone) ? zone : "DE_LU") : null), [series, now, bounds, zone]);
  const tomorrow = useMemo(() => (series ? buildOverviewTomorrow(series, bounds) : null), [series, bounds]);
  const value = useMemo(
    () => ({ now, zone, locale, bounds, series, refreshKey, ready, failed, nowData, tomorrow }),
    [now, zone, locale, bounds, series, refreshKey, ready, failed, nowData, tomorrow],
  );
  return <OverviewDataContext.Provider value={value}>{children}</OverviewDataContext.Provider>;
}

function WeekBlock({ data }: { data: OverviewData }) {
  const t = useTranslations();
  const [range, setRange] = useState<OverviewRangeId>("week");
  const view = useMemo(() => overviewRangeWindow(range, data.bounds), [range, data.bounds]);
  const { series: source } = useOverviewSeries(data.zone, view.startMs, data.bounds.tomorrowEnd, data.refreshKey);
  const timeline = useMemo(
    () => (source ? buildOverviewTimeline(source, { startMs: view.startMs, endMs: view.endMs, bucketMs: view.bucketMs }) : null),
    [source, view],
  );
  if (!timeline) {
    return (
      <Card>
        <div className={styles.cardHead}><span>{t(OVERVIEW_BLOCK_LABEL.week)}</span></div>
        <p className={styles.muted} role="status">{t("common.loading")}</p>
      </Card>
    );
  }
  return <WeekChart timeline={timeline} range={range} setRange={setRange} locale={data.locale} />;
}

function NeighborsBlock({ data }: { data: OverviewData }) {
  const rows = useNeighborPrices(data.zone, data.now);
  const flows = useNeighborFlows(data.zone, data.now);
  return <NeighborsCard rows={rows} flows={flows} own={data.zone} locale={data.locale} />;
}

/** One overview card; must sit inside OverviewDataProvider. */
export function OverviewBlock({ id }: { id: OverviewBlockId }) {
  const t = useTranslations();
  const data = useContext(OverviewDataContext);
  if (!data) return null;
  // Never repeat today in the outlook slot while tomorrow's prices are pending.
  if (id === "tomorrow" && !data.tomorrow?.stats) return null;
  if (data.ready && (id === "week" || id === "neighbors")) {
    return <DeferredGuestChartMount heightPx={336} rootMargin="100px">
      {id === "week" ? <WeekBlock data={data} /> : <NeighborsBlock data={data} />}
    </DeferredGuestChartMount>;
  }
  if (!data.ready || !data.series) {
    return (
      <Card>
        <div className={styles.cardHead}><span>{t(OVERVIEW_BLOCK_LABEL[id])}</span></div>
        <p className={styles.muted} role="status">{data.failed ? t("dashboard.marketStatsRefreshFailed") : t("common.loading")}</p>
      </Card>
    );
  }
  const { now, series, nowData, bounds, locale, tomorrow, zone } = data;
  switch (id) {
    case "price": return <PriceNowCard now={now} series={series} data={nowData} bounds={bounds} locale={locale} />;
    case "mix": return <MixCard data={nowData} locale={locale} />;
    case "ramps": return <GenerationChangeCard series={series} now={now} locale={locale} />;
    case "forecastCheck": case "borderLeaders": case "negativePrices": case "pumping":
      return <InsightCard id={id} series={series} now={now} bounds={bounds} locale={locale} zone={zone} />;
    case "demand": return <DemandCard series={series} now={now} start={bounds.todayStart} locale={locale} />;
    case "loadTrade": return <LoadTradeCard data={nowData} locale={locale} />;
    case "tomorrow": return tomorrow?.stats ? <TomorrowCard data={tomorrow} locale={locale} /> : null;
  }
}

/** Read-only overview with the default layout (guest dashboard). */
export default function DashboardOverviewPanels() {
  return (
    <OverviewDataProvider>
      <div className={overviewGridClass} data-summary-stack>
        {DEFAULT_OVERVIEW_BLOCKS.map((id) => (
          <div key={id} data-block={id} className={`${styles.block} ${gridSpanClass(OVERVIEW_DEFAULT_WIDTH[id])}`}>
            <OverviewBlock id={id} />
          </div>
        ))}
      </div>
    </OverviewDataProvider>
  );
}

function PriceNowCard({ now, series, data, bounds, locale }: {
  now: number;
  series: OverviewSeriesMap;
  data: ReturnType<typeof buildOverviewNow> | null;
  bounds: ReturnType<typeof localDayBounds>;
  locale: SupportedLocale;
}) {
  const t = useTranslations();
  // Until tomorrow's auction result is out (~13:00), show yesterday and today instead of an empty right half.
  const hasTomorrow = data?.tomorrow != null;
  const startMs = useMemo(() => {
    if (hasTomorrow) return bounds.todayStart;
    const d = new Date(bounds.todayStart);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
  }, [hasTomorrow, bounds.todayStart]);
  const endMs = hasTomorrow ? bounds.tomorrowEnd : bounds.tomorrowStart;
  const slots = useMemo(() => slotPrices(series, startMs, endMs), [series, startMs, endMs]);
  const yesterday = useMemo(() => {
    if (hasTomorrow) return null;
    return priceStats(slotPrices(series, startMs, bounds.todayStart), startMs);
  }, [hasTomorrow, series, startMs, bounds.todayStart]);
  const todayOutlook = useMemo(() => buildOverviewTomorrow(new Map([[OVERVIEW_PRICE_PATH, series.get(OVERVIEW_PRICE_PATH) ?? []]]), {
    todayStart: bounds.todayStart,
    tomorrowStart: bounds.todayStart,
    tomorrowEnd: bounds.tomorrowStart,
  }), [series, bounds.todayStart, bounds.tomorrowStart]);
  const max = niceAxisMax(Math.max(1, ...slots.filter((v): v is number => v != null)));
  const X0 = 34, X1 = 346, Y0 = 118, Y1 = 8;
  const y = (v: number) => Y0 - ((Y0 - Y1) * Math.max(0, v)) / max;
  const span = endMs - startMs;
  const nowX = X0 + ((X1 - X0) * (now - startMs)) / span;
  const midX = X0 + ((X1 - X0) * ((hasTomorrow ? bounds.tomorrowStart : bounds.todayStart) - startMs)) / span;
  const nowPrice = data?.price?.price;
  const change = data?.today && data.tomorrow ? (data.tomorrow.mean / data.today.mean - 1) * 100 : null;
  const leftLabel = hasTomorrow ? t("dashboard.ovToday") : t("dashboard.ovYesterday");
  const rightLabel = hasTomorrow ? t("dashboard.ovTomorrow") : t("dashboard.ovToday");
  const ticks = [0, max / 3, (2 * max) / 3, max];
  return (
    <Card className={`${styles.cardWide} ${styles.priceCard}`}>
      <div className={styles.priceHeader}>
        <div className={styles.priceHeading}>
          <Link href="/statistics/market/day-ahead-price">{t("dashboard.ovPriceNow")}</Link>
          {data?.price ? <time dateTime={new Date(data.price.t).toISOString()}>{timeLabel(data.price.t, locale)}</time> : null}
        </div>
        <div className={styles.priceQuote}>
          <strong>{nowPrice != null ? fmt(nowPrice, 2, locale) : "—"}</strong>
          <span>€/MWh</span>
        </div>
      </div>
      <dl className={styles.priceComparison}>
        {[
          { label: leftLabel, stats: hasTomorrow ? data?.today : yesterday },
          { label: rightLabel, stats: hasTomorrow ? data?.tomorrow : data?.today },
        ].map((day, index) => <div key={day.label}>
          <dt>{day.label} Ø</dt>
          <dd>{day.stats ? fmt(day.stats.mean, 2, locale) : "—"}<small>€/MWh</small></dd>
          {day.stats ? <span>{fmt(day.stats.min.price, 2, locale)} – {fmt(day.stats.max.price, 2, locale)}</span> : null}
          {index === 1 && change != null ? <span>{change >= 0 ? "+" : "−"}{fmt(Math.abs(change), 0, locale)} %</span> : null}
        </div>)}
      </dl>
      {!hasTomorrow ? <p className={styles.pricePending}>{t("dashboard.ovTomorrowPricesPending")}</p> : null}
      <ChartHover vbWidth={350} x0={X0} x1={X1} count={slots.length} render={(i) => {
        const v = slots[i];
        if (v == null) return null;
        const at = startMs + i * PRICE_SLOT_MS;
        return <><strong>{dayLabel(at, locale)}, {timeLabel(at, locale)}–{timeLabel(at + PRICE_SLOT_MS, locale)}</strong><div className={styles.hoverRow}><span>€/MWh</span><b>{fmt(v, 2, locale)}</b></div></>;
      }}>
      <svg viewBox="0 0 350 140" className={styles.svg} role="img" aria-label={`${t("dashboard.ovPricePerHour")}, ${leftLabel} / ${rightLabel}`}>
        {ticks.map((v) => <line key={v} x1={X0} x2={X1} y1={y(v)} y2={y(v)} className={styles.gridLine} />)}
        {hasTomorrow ? <rect x={midX} y={Y1} width={X1 - midX} height={Y0 - Y1} style={{ fill: "var(--ov-band)" }} /> : null}
        {!hasTomorrow ? <line x1={midX} x2={midX} y1={Y1} y2={Y0} className={styles.gridLine} /> : null}
        {now >= startMs && now < endMs ? (
          <line x1={nowX} x2={nowX} y1={Y1} y2={Y0} style={{ stroke: "var(--fg-muted)", strokeWidth: 1 }} />
        ) : null}
        <path d={stepPath(slots, X0, X1, y)} style={{ fill: "none", stroke: "var(--ov-line)", strokeWidth: 2, strokeLinejoin: "round" }} />
        {nowPrice != null ? <circle cx={nowX} cy={y(nowPrice)} r={4} style={{ fill: "var(--ov-line)", stroke: "var(--bg-surface)", strokeWidth: 2 }} /> : null}
        {ticks.map((v) => <text key={v} x={X0 - 6} y={y(v) + 4} textAnchor="end" className={styles.axisText}>{fmt(v, 0, locale)}</text>)}
        <text x={(X0 + midX) / 2} y={134} textAnchor="middle" className={styles.axisText}>{leftLabel}</text>
        <text x={(midX + X1) / 2} y={134} textAnchor="middle" className={styles.axisText}>{rightLabel}</text>
      </svg>
      </ChartHover>
      <PriceWindows data={todayOutlook} locale={locale} />
    </Card>
  );
}

function MixCard({ data, locale }: { data: ReturnType<typeof buildOverviewNow> | null; locale: SupportedLocale }) {
  const t = useTranslations();
  const mix = (data?.mix ?? []).filter((m) => m.mw > 0);
  const total = data?.generationMw ?? 0;
  const ordered = [...mix].sort((a, b) => Number(b.renewable) - Number(a.renewable) || b.mw - a.mw);
  const legend = [...mix].sort((a, b) => b.mw - a.mw);
  return (
    <Card className={styles.cardWide}>
      <div className={styles.cardHead}>
        <Link href="/statistics/generation/mix">{t("dashboard.ovRenewableShare")}</Link>
        {data?.mixAt ? <span>{timeLabel(data.mixAt, locale)}</span> : null}
      </div>
      <div className={styles.hero}>
        <span className={styles.heroValue}>{data?.renewableShare != null ? `${fmt(data.renewableShare * 100, 0, locale)} %` : "—"}</span>
        {total > 0 ? <span className={styles.heroUnit}>{data?.mixExcluded.length ? "≥ " : ""}{t("dashboard.ovOfTotal", { total: fmt(total / 1000, 1, locale) })}</span> : null}
      </div>
      {total > 0 ? (
        <div className={styles.mixBar} role="img" aria-label={legend.map((m) => `${t(GROUP_LABEL[m.id])} ${fmt(m.mw / 1000, 1, locale)} GW`).join(", ")}>
          {ordered.map((m) => <span key={m.id} style={{ flex: `${m.mw} 1 0`, background: generationColor(m.id) }} />)}
        </div>
      ) : null}
      {data?.mixExcluded.length ? <p className={styles.muted}>{t("dashboard.ovIncompleteSource")}</p> : null}
      {data?.mixAt == null ? <p className={styles.muted}>{t("dashboard.ovWaitingCommon")}</p> : null}
      <div className={styles.legendGrid}>
        {legend.map((m) => (
          <div key={m.id} className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: generationColor(m.id) }} />
            <span>{t(GROUP_LABEL[m.id])}</span>
            <strong>{fmt(m.mw / 1000, 1, locale)} GW</strong>
          </div>
        ))}
      </div>
    </Card>
  );
}

function GenerationChangeCard({ series, now, locale }: {
  series: OverviewSeriesMap; now: number; locale: SupportedLocale;
}) {
  const t = useTranslations();
  const changes = generationChanges(series, now);
  const start = changes ? changes.t - 3 * MS_HOUR : null;
  const peak = Math.max(changes?.up?.mw ?? 0, Math.abs(changes?.down?.mw ?? 0));
  return <Card className={styles.cardNarrow}>
    <h2 className={styles.sectionTitle}>{t("dashboard.ramps")}</h2>
    {changes && start != null ? <>
      <span className={styles.updatedTime}>
        {dayLabel(start, locale)} {timeLabel(start, locale)} – {new Date(start).toDateString() !== new Date(changes.t).toDateString() && dayLabel(changes.t, locale) + " "}{timeLabel(changes.t, locale)}
      </span>
      <dl className={styles.rampChart}>
        {([{ label: t("dashboard.rising"), change: changes.up }, { label: t("dashboard.falling"), change: changes.down }]).map(({ label, change }) => (
          <div key={label} className={styles.rampRow}>
            <dt>{label}</dt>
            <dd>
              <div className={styles.rampReading}>
                <strong>{change ? getPsrLabel(change.code, locale) : "—"}</strong>
                {change && <span>{formatNumber(Math.abs(change.mw) < 1000 ? change.mw : change.mw / 1000,
                  { maximumFractionDigits: Math.abs(change.mw) < 1000 ? 1 : 2, signDisplay: "exceptZero" }, locale)} {Math.abs(change.mw) < 1000 ? "MW" : "GW"}</span>}
              </div>
              <div className={styles.rampTrack} aria-hidden="true">
                {change && <i style={{ width: `${50 * Math.abs(change.mw) / peak}%`,
                  [change.mw > 0 ? "left" : "right"]: "50%", backgroundColor: getPsrColor(change.code) }} />}
              </div>
            </dd>
          </div>
        ))}
      </dl>
    </> : <p className={styles.muted}>{t("common.noData")}</p>}
  </Card>;
}

function InsightCard({ id, series, now, bounds, locale, zone }: {
  id: "forecastCheck" | "borderLeaders" | "negativePrices" | "pumping";
  series: OverviewSeriesMap; now: number; bounds: ReturnType<typeof localDayBounds>; locale: SupportedLocale; zone: string;
}) {
  const t = useTranslations();
  const power = (mw: number, signed = false) => formatNumber(mw / 1000, {
    maximumFractionDigits: 2, signDisplay: signed ? "exceptZero" : "auto",
  }, locale) + " GW";
  const stamp = (ts: number) => dayLabel(ts, locale) + " " + timeLabel(ts, locale);
  const rows: { label: string; value: string; detail?: string }[] = [];
  let subtitle: string | undefined;
  switch (id) {
    case "forecastCheck": {
      for (const wind of [true, false]) {
        const comparison = renewableComparison(series, now, wind);
        rows.push({ label: wind ? t("dashboard.windTotal") : t("dashboard.ovGenSolar"),
          value: comparison ? "Δ " + power(comparison.actual - comparison.forecast, true) : "—",
          detail: comparison ? [stamp(comparison.t), t("dashboard.daForecast") + " " + power(comparison.forecast),
            t("dashboard.actualPower") + " " + power(comparison.actual)].join(" · ") : undefined });
      }
      break;
    }
    case "borderLeaders": {
      const borders = isSyncZone(zone) ? strongestBorders(series, now, ZONE_NEIGHBORS[zone]) : null;
      if (borders) {
        subtitle = stamp(borders.t);
        for (const [label, border] of [[t("dashboard.ovPhysicalNetImport"), borders.incoming], [t("dashboard.ovPhysicalNetExport"), borders.outgoing]] as const) {
          rows.push({ label, value: border ? zoneLabel(border.zone, locale) + "  " + power(Math.abs(border.mw)) : "—" });
        }
      }
      break;
    }
    case "negativePrices": {
      const prices = negativePrices(series, now, bounds);
      rows.push({ label: t("dashboard.ovToday"), value: prices.hours == null ? "—" : formatNumber(prices.hours, {}, locale) + " h" });
      rows.push({ label: prices.active ? t("dashboard.negativeNow") : t("dashboard.nextWindow"),
        value: prices.start == null ? t("dashboard.noPublishedWindow") : prices.active
          ? prices.end == null ? t("dashboard.endOpen") : stamp(prices.end)
          : stamp(prices.start) + (prices.end == null ? "" : " – " + stamp(prices.end)) });
      break;
    }
    case "pumping": {
      const storage = pumping(series, now);
      if (storage) {
        subtitle = stamp(storage.t);
        rows.push({ label: t("dashboard.turbines"), value: power(storage.production) },
          { label: t("dashboard.ovStorageAbsorption"), value: power(storage.charging) },
          { label: t("dashboard.netFeedIn"), value: power(storage.net, true) });
      }
      break;
    }
  }
  return <Card className={styles.cardNarrow}>
    <div className={styles.cardHead}><h2 className={styles.sectionTitle}>{t(OVERVIEW_BLOCK_LABEL[id])}</h2></div>
    {subtitle && <span className={styles.updatedTime}>{subtitle}</span>}
    {rows.length ? <dl className={styles.insightRows}>{rows.map(row => <div key={row.label}>
      <dt>{row.label}</dt><dd>{row.value}{row.detail && <small>{row.detail}</small>}</dd>
    </div>)}</dl> : <p className={styles.muted}>{t("common.noData")}</p>}
  </Card>;
}

function DemandCard({ series, now, start, locale }: { series: OverviewSeriesMap; now: number; start: number; locale: SupportedLocale }) {
  const t = useTranslations();
  const today = (series.get(OVERVIEW_LOAD_PATH) ?? []).filter(p => p.t >= start && p.t <= now && Number.isFinite(p.v));
  const latest = today.at(-1);
  const peak = today.reduce<OverviewPoint | undefined>((best, p) => !best || p.v > best.v ? p : best, undefined);
  return (
    <Card className={styles.cardNarrow}>
      <div className={styles.cardHead}>
        <h2 className={styles.sectionTitle}><Link href="/statistics/consumption/actual-load">{t("dashboard.ovDemandToday")}</Link></h2>
      </div>
      {latest && peak ? <dl className={styles.priceComparison}>
        {[{label: t("dashboard.ovLoad"), point: latest}, {label: t("dashboard.ovLoadPeak"), point: peak}].map(({label, point}) => (
          <div key={label}><dt>{label}</dt><dd>{fmt(point.v / 1000, 1, locale)} <small>GW</small></dd><small>{timeLabel(point.t, locale)}</small></div>
        ))}
      </dl> : <p className={styles.muted}>{t("common.noData")}</p>}
    </Card>
  );
}

function LoadTradeCard({ data, locale }: { data: ReturnType<typeof buildOverviewNow> | null; locale: SupportedLocale }) {
  const t = useTranslations();
  const balance = data?.balance;
  const load = balance?.loadMw;
  const coverage = balance?.coverageMw;
  const difference = balance?.differenceMw;
  const min = Math.min(0, load ?? 0, coverage ?? 0);
  const span = Math.max(load ?? 0, coverage ?? 0, 0) - min || 1;
  const gw = (mw: number | null | undefined, signed = false, digits = 1) => mw == null ? "—" :
    formatNumber(mw / 1000, { minimumFractionDigits: digits, maximumFractionDigits: digits,
      signDisplay: signed ? "exceptZero" : "auto" }, locale) + " GW";
  const bars = [
    { label: t("dashboard.ovReportedLoad"), mw: load, link: "/statistics/consumption/actual-load" },
    { label: t("dashboard.ovCoverage"), mw: coverage },
  ];
  const tradingLabel = (balance?.netImportMw ?? 0) < 0 ? t("dashboard.ovPhysicalNetExport") : t("dashboard.ovPhysicalNetImport");
  const percent = load != null && load > 0 && difference != null
    ? formatNumber(difference / load, { style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" }, locale) : null;

  return (
    <Card className={styles.cardNarrow}>
      <div className={styles.cardHead}><h2 className={styles.sectionTitle}><Link href="/statistics/consumption/electricity-balance">{t("dashboard.ovBalance")}</Link></h2>{balance?.at != null ? <span className={styles.updatedTime}>{dayLabel(balance.at, locale)}, {timeLabel(balance.at, locale)}</span> : null}</div>
      <div className={styles.balanceComparison}>
        {bars.map(({ label, mw, link }) => (
          <div key={label} className={styles.balanceRow}>
            {link ? <Link href={link}>{label}</Link> : <span>{label}</span>}
            <strong>{gw(mw)}</strong>
            <div className={styles.balanceTrack} aria-hidden="true">
              {mw != null && <span style={{ left: `${100 * (Math.min(0, mw) - min) / span}%`, width: `${100 * Math.abs(mw) / span}%` }} />}
            </div>
            {mw == null && balance?.at != null && <small>{t("dashboard.ovPartialBalance")}</small>}
          </div>
        ))}
      </div>
      <div className={styles.balanceInputs}>
        <Link href="/statistics/generation/mix">{gw(balance?.generationMw)} {t("dashboard.ovGeneration")}</Link>
        <Link href="/europe-flows">{gw(balance?.netImportMw, true)} {tradingLabel}</Link>
        <Link href="/statistics/generation/pumped-storage-consumption">{gw(balance?.storageMw == null ? null : -balance.storageMw, true)} {t("dashboard.ovStorageAbsorption")}</Link>
      </div>
      {balance?.at == null && <p className={styles.muted}>{t("dashboard.ovWaitingCommon")}</p>}
      {difference != null && <details className={styles.balanceDetails}>
        <summary>{t("dashboard.ovBalanceDetails")}</summary>
        <p>{t("dashboard.ovBalanceGap")} ({t("dashboard.ovReportedLoad")} − {t("dashboard.ovCoverage")}) <strong>{gw(difference, true, 2)}{percent && ` (${percent})`}</strong></p>
        <p>{t("dashboard.ovSeparateSeries")}</p>
      </details>}
    </Card>
  );
}

function WeekChart({ timeline, range, setRange, locale }: {
  timeline: OverviewTimeline;
  range: OverviewRangeId;
  setRange: (r: OverviewRangeId) => void;
  locale: SupportedLocale;
}) {
  const t = useTranslations();
  const { startMs, endMs, buckets, groups } = timeline;
  const X0 = 40, X1 = 1000;
  const x = (ms: number) => X0 + ((X1 - X0) * (ms - startMs)) / (endMs - startMs);
  const bw = (X1 - X0) / Math.max(1, buckets.length);
  const genMax = niceAxisMax(Math.max(1, ...buckets.map((b) => Math.max(b.totalMw ?? 0, b.loadMw ?? 0))) / 1000);
  const gy = (gw: number) => 220 - (212 * gw) / genMax;

  // Stacked areas over contiguous runs of complete buckets.
  const areas = (() => {
    const out: { id: OverviewGroupId; d: string }[] = [];
    const runs: number[][] = [];
    let run: number[] = [];
    buckets.forEach((b, i) => { if (b.totalMw != null) run.push(i); else if (run.length) { runs.push(run); run = []; } });
    if (run.length) runs.push(run);
    groups.forEach((id, gi) => {
      let d = "";
      for (const r of runs) {
        const top = r.map((i) => {
          const base = buckets[i]!.generation.slice(0, gi).reduce<number>((s, v) => s + (v ?? 0), 0);
          return [X0 + bw * (i + 0.5), base, base + (buckets[i]!.generation[gi] ?? 0)] as const;
        });
        d += "M" + top.map(([px, , tp]) => `${px.toFixed(1)},${gy(tp / 1000).toFixed(1)}`).join("L")
          + "L" + [...top].reverse().map(([px, bs]) => `${px.toFixed(1)},${gy(bs / 1000).toFixed(1)}`).join("L") + "Z";
      }
      out.push({ id, d });
    });
    return out;
  })();

  const loadD = (() => {
    let d = ""; let open = false;
    buckets.forEach((b, i) => {
      if (b.loadMw == null) { open = false; return; }
      d += `${open ? "L" : "M"}${(X0 + bw * (i + 0.5)).toFixed(1)},${gy(b.loadMw / 1000).toFixed(1)}`;
      open = true;
    });
    return d;
  })();

  // Prices keep their 15-minute resolution regardless of the generation bucket size.
  const prices = timeline.prices;
  const sw = (X1 - X0) / Math.max(1, prices.length);
  const pMax = niceAxisMax(Math.max(1, ...prices.filter((v): v is number => v != null)));
  const pMin = Math.min(0, ...prices.filter((v): v is number => v != null));
  const py = (v: number) => 120 - (112 * (v - pMin)) / (pMax - pMin);
  const priceD = (() => {
    let d = ""; let open = false;
    prices.forEach((v, i) => {
      if (v == null) { open = false; return; }
      d += `${open ? "L" : "M"}${(X0 + sw * (i + 0.5)).toFixed(1)},${py(v).toFixed(1)}`;
      open = true;
    });
    return d;
  })();

  const valid = prices.map((v, i) => [v, i] as const).filter((p): p is readonly [number, number] => p[0] != null);
  const hi = valid.reduce<readonly [number, number] | null>((a, p) => (!a || p[0] > a[0] ? p : a), null);
  const lo = valid.reduce<readonly [number, number] | null>((a, p) => (!a || p[0] < a[0] ? p : a), null);

  const days: number[] = [];
  for (let d = new Date(startMs); d.getTime() < endMs; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) days.push(d.getTime());
  const labelEvery = days.length > 10 ? 5 : 1;

  return (
    <Card>
      {timeline.excluded.length ? <p className={styles.muted}>{t("dashboard.ovIncompleteSource")}</p> : null}
      <div className={styles.sectionHead}>
        <div>
          <h2 className={styles.sectionTitle}>{t("dashboard.ovChartTitle")}</h2>
          <span className={styles.sectionSub}>{dayLabel(startMs, locale)} – {dayLabel(endMs - 1, locale)}</span>
        </div>
        <div className={styles.rangeTabs} role="group" aria-label={t("dashboard.ovRangeLabel")}>
          <button type="button" aria-pressed={range === "week"} onClick={() => setRange("week")}>{t("dashboard.ovRange7")}</button>
          <button type="button" aria-pressed={range === "month"} onClick={() => setRange("month")}>{t("dashboard.ovRange30")}</button>
        </div>
      </div>
      <div className={styles.legendRow}>
        {[...groups].reverse().map((id) => (
          <span key={id}><span className={styles.swatch} style={{ background: generationColor(id) }} />{t(GROUP_LABEL[id])}</span>
        ))}
        <span><span className={styles.lineSwatch} />{t("dashboard.ovLoad")}</span>
      </div>
      <div className={styles.chartScroll}>
        <div className={styles.chartInner}>
          <ChartHover vbWidth={1000} x0={X0} x1={X1} count={buckets.length} render={(i) => {
            const b = buckets[i];
            if (!b || (b.totalMw == null && b.loadMw == null)) return null;
            const head = timeline.bucketMs >= 86_400_000 ? dayLabel(b.t, locale) : `${dayLabel(b.t, locale)}, ${timeLabel(b.t, locale)}`;
            return (
              <>
                <strong>{head}</strong>
                {[...groups].map((id, gi) => [id, b.generation[gi]] as const).reverse().filter(([, v]) => v != null && v > 0).map(([id, v]) => (
                  <div key={id} className={styles.hoverRow}><span><span className={styles.hoverSwatch} style={{ background: generationColor(id) }} />{t(GROUP_LABEL[id])}</span><b>{fmt(v! / 1000, 1, locale)} GW</b></div>
                ))}
                {b.loadMw != null ? <div className={styles.hoverRow}><span>{t("dashboard.ovLoad")}</span><b>{fmt(b.loadMw / 1000, 1, locale)} GW</b></div> : null}
              </>
            );
          }}>
          <svg viewBox="0 0 1000 250" className={styles.svg} role="img" aria-label={t("dashboard.ovChartAria")}>
            {[0, genMax / 3, (2 * genMax) / 3, genMax].map((v) => <line key={v} x1={X0} x2={X1} y1={gy(v)} y2={gy(v)} className={styles.gridLine} />)}
            <g>
              {areas.map((a) => <path key={a.id} d={a.d} style={{ fill: generationColor(a.id) }} />)}
            </g>
            <path d={loadD} style={{ fill: "none", stroke: "var(--bg-surface)", strokeWidth: 5, strokeLinejoin: "round" }} />
            <path d={loadD} style={{ fill: "none", stroke: "var(--ov-line)", strokeWidth: 2, strokeLinejoin: "round" }} />
            {days.slice(1).map((d) => <line key={d} x1={x(d)} x2={x(d)} y1={8} y2={226} className={styles.daySep} />)}
            {[0, genMax / 3, (2 * genMax) / 3, genMax].map((v) => <text key={v} x={34} y={gy(v) + 4} textAnchor="end" className={styles.axisText}>{fmt(v, 0, locale)}</text>)}
            <text x={44} y={22} className={styles.axisText}>GW</text>
            {days.map((d, i) => {
              if (i % labelEvery) return null;
              const next = i + 1 < days.length ? days[i + 1]! : endMs;
              const share = range === "week" ? renewableShareInWindow(timeline, d, next) : null;
              return (
                <text key={d} x={(x(d) + x(next)) / 2} y={243} textAnchor="middle" className={styles.dayText}>
                  {dayLabel(d, locale)}{share != null ? ` · ${t("dashboard.ovShareShort", { share: fmt(share * 100, 0, locale) })}` : ""}
                </text>
              );
            })}
          </svg>
          </ChartHover>
          <ChartHover vbWidth={1000} x0={X0} x1={X1} count={prices.length} render={(i) => {
            const v = prices[i];
            if (v == null) return null;
            const at = startMs + i * PRICE_SLOT_MS;
            return <><strong>{dayLabel(at, locale)}, {timeLabel(at, locale)}–{timeLabel(at + PRICE_SLOT_MS, locale)}</strong><div className={styles.hoverRow}><span>€/MWh</span><b>{fmt(v, 2, locale)}</b></div></>;
          }}>
          <svg viewBox="0 0 1000 140" className={styles.svg} role="img" aria-label={t("dashboard.ovPricePerHour")}>
            {[pMin, pMin + (pMax - pMin) / 3, pMin + (2 * (pMax - pMin)) / 3, pMax].map((v) => <line key={v} x1={X0} x2={X1} y1={py(v)} y2={py(v)} className={styles.gridLine} />)}
            {days.slice(1).map((d) => <line key={d} x1={x(d)} x2={x(d)} y1={8} y2={120} className={styles.daySep} />)}
            <path d={priceD} style={{ fill: "none", stroke: "var(--ov-line)", strokeWidth: 2, strokeLinejoin: "round" }} />
            {hi ? <text x={Math.min(X1 - 4, X0 + sw * (hi[1] + 0.5) + 8)} y={Math.max(16, py(hi[0]) + 4)} textAnchor={hi[1] > prices.length * 0.8 ? "end" : "start"} className={styles.dayText} style={{ fontWeight: 600 }}>{fmt(hi[0], 0, locale)} €</text> : null}
            {lo ? <text x={X0 + sw * (lo[1] + 0.5)} y={Math.min(136, py(lo[0]) + 16)} textAnchor="middle" className={styles.dayText} style={{ fontWeight: 600 }}>{fmt(lo[0], 0, locale)} €</text> : null}
            {[pMin, pMax].map((v) => <text key={v} x={34} y={py(v) + 4} textAnchor="end" className={styles.axisText}>{fmt(v, 0, locale)}</text>)}
            <text x={44} y={14} className={styles.axisText}>€/MWh</text>
          </svg>
          </ChartHover>
        </div>
      </div>
    </Card>
  );
}

/** Time-window facts belong with the prices, without a second daily price card. */
function PriceWindows({ data, locale, today = false }: {
  data: ReturnType<typeof buildOverviewTomorrow>;
  locale: SupportedLocale;
  today?: boolean;
}) {
  const t = useTranslations();
  if (!data.stats) return null;
  const cw = data.cheapestWindow;
  const peak = data.stats.max;
  return <div className={styles.priceWindows}>
    {today ? <span className={styles.muted}>{t("dashboard.ovToday")}</span> : null}
    <dl>
      {cw ? <div><dt>{t("dashboard.ovCheapestHours")}</dt><dd>
        <strong>{timeLabel(cw.startMs, locale)}–{timeLabel(cw.endMs, locale)}</strong>
        <span>Ø {fmt(cw.mean, 0, locale)} €/MWh</span>
      </dd></div> : null}
      <div><dt>{t("dashboard.ovPriciestHour")}</dt><dd>
        <strong>{timeLabel(peak.t, locale)}–{timeLabel(peak.t + PRICE_SLOT_MS, locale)}</strong>
        <span>{fmt(peak.price, 0, locale)} €/MWh</span>
      </dd></div>
    </dl>
  </div>;
}

function TomorrowCard({ data, locale }: { data: ReturnType<typeof buildOverviewTomorrow>; locale: SupportedLocale }) {
  const t = useTranslations();
  // Match the SVG coordinate space to each responsive chart box.
  const [priceBoxRef, PH] = useFillHeight(440, 140, 420);
  const [forecastBoxRef, EH] = useFillHeight(440, 140, 420);
  const date = new Date(data.startMs).toLocaleDateString(toBcp47(locale), { weekday: "short", day: "2-digit", month: "2-digit" });
  if (!data.stats) return null;
  const X0 = 36, X1 = 436;
  const pBottom = PH - 22, eBottom = EH - 22;
  const pMax = niceAxisMax(Math.max(1, ...data.prices.filter((v): v is number => v != null)));
  const py = (v: number) => pBottom - ((pBottom - 8) * Math.max(0, v)) / pMax;
  const cw = data.cheapestWindow;
  const slotIdx = (ms: number) => Math.round((ms - data.startMs) / PRICE_SLOT_MS);
  const cwX0 = cw ? X0 + ((X1 - X0) * slotIdx(cw.startMs)) / data.prices.length : 0;
  const cwX1 = cw ? X0 + ((X1 - X0) * slotIdx(cw.endMs)) / data.prices.length : 0;
  const n = data.load.length;
  const eMax = niceAxisMax(Math.max(1, ...data.load.map((v, i) => Math.max(v ?? 0, (data.solar[i] ?? 0) + (data.windOnshore[i] ?? 0) + (data.windOffshore[i] ?? 0)))) / 1000);
  const ey = (gw: number) => eBottom - ((eBottom - 8) * gw) / eMax;
  const px = (i: number) => X0 + ((X1 - X0) * (i + 0.5)) / n;
  const stack = [
    { id: "windOffshore" as const, values: data.windOffshore },
    { id: "windOnshore" as const, values: data.windOnshore },
    { id: "solar" as const, values: data.solar },
  ];
  const base = new Array<number>(n).fill(0);
  const areas = stack.map(({ id, values }) => {
    const top = values.map((v, i) => base[i]! + (v ?? 0));
    const d = "M" + top.map((v, i) => `${px(i).toFixed(1)},${ey(v / 1000).toFixed(1)}`).join("L")
      + "L" + base.map((v, i) => [i, v] as const).reverse().map(([i, v]) => `${px(i).toFixed(1)},${ey(v / 1000).toFixed(1)}`).join("L") + "Z";
    top.forEach((v, i) => { base[i] = v; });
    return { id, d };
  });
  const loadD = "M" + data.load.map((v, i) => (v == null ? null : `${px(i).toFixed(1)},${ey(v / 1000).toFixed(1)}`)).filter(Boolean).join("L");
  const hourTicks = [0, 6, 12, 18, 24];
  const slotRange = (startMs: number, stepMs: number) => `${timeLabel(startMs, locale)}–${timeLabel(startMs + stepMs, locale)}`;
  const gwText = (mw: number | null | undefined) => (mw == null ? "—" : `${fmt(mw / 1000, 1, locale)} GW`);
  return (
    <Card className={`${styles.cardWide} ${styles.fillCard}`}>
      <h2 className={styles.outlookHeading}><span>{t("dashboard.ovTomorrow")}</span><time dateTime={new Date(data.startMs).toISOString()}>{date}</time></h2>
      {data.excluded.length ? <p className={styles.muted}>{t("dashboard.ovIncompleteSource")}</p> : null}
      <div className={styles.outlookSummary}>
        <div className={styles.kpis}>
          <div className={styles.kpi}><span>{t("dashboard.ovPriceAvg")}</span><strong>{fmt(data.stats.mean, 2, locale)}<small>€/MWh</small></strong></div>
          {data.windSolarShare != null ? <div className={styles.kpi}><span>{t("dashboard.ovWindSolarShare")}</span><strong>{fmt(data.windSolarShare * 100, 0, locale)} %</strong></div> : null}
        </div>
        <PriceWindows data={data} locale={locale} />
      </div>
      <div className={styles.twoCharts}>
        <div>
          <span className={styles.outlookChartTitle}>{t("dashboard.ovPricePerHour")}</span>
          <div ref={priceBoxRef} className={styles.fillBox}>
            <ChartHover vbWidth={440} x0={X0} x1={X1} count={data.prices.length} render={(i) => {
              const v = data.prices[i];
              if (v == null) return null;
              const at = data.startMs + i * PRICE_SLOT_MS;
              return <><strong>{slotRange(at, PRICE_SLOT_MS)}</strong><div className={styles.hoverRow}><span>€/MWh</span><b>{fmt(v, 2, locale)}</b></div></>;
            }}>
              <svg viewBox={`0 0 440 ${PH}`} role="img" aria-label={t("dashboard.ovPricePerHour")}>
                {cw ? <rect x={cwX0} y={8} width={cwX1 - cwX0} height={pBottom - 8} style={{ fill: "var(--ov-band)" }} /> : null}
                {[0, pMax / 3, (2 * pMax) / 3, pMax].map((v) => <line key={v} x1={X0} x2={X1} y1={py(v)} y2={py(v)} className={styles.gridLine} />)}
                <path d={stepPath(data.prices, X0, X1, py)} style={{ fill: "none", stroke: "var(--ov-line)", strokeWidth: 2, strokeLinejoin: "round" }} />
                {[0, pMax].map((v) => <text key={v} x={30} y={py(v) + 4} textAnchor="end" className={styles.axisText}>{fmt(v, 0, locale)}</text>)}
                {hourTicks.map((h) => <text key={h} x={X0 + ((X1 - X0) * h) / 24} y={PH - 4} textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"} className={styles.axisText}>{String(h).padStart(2, "0")}</text>)}
              </svg>
            </ChartHover>
          </div>
        </div>
        <div>
          <span className={styles.outlookChartTitle}>{t("dashboard.ovForecast")}</span>
          <span className={styles.legendRow}>
            {[...stack].reverse().map(({ id }) => <span key={id}><span className={styles.swatch} style={{ background: generationColor(id) }} />{t(GROUP_LABEL[id])}</span>)}
            <span><span className={styles.lineSwatch} />{t("dashboard.ovLoad")}</span>
          </span>
          <div ref={forecastBoxRef} className={styles.fillBox}>
            <ChartHover vbWidth={440} x0={X0} x1={X1} count={n} render={(i) => {
              const parts = [data.solar[i], data.windOnshore[i], data.windOffshore[i], data.load[i]];
              if (parts.every((v) => v == null)) return null;
              const at = data.startMs + i * MS_HOUR;
              return (
                <>
                  <strong>{slotRange(at, MS_HOUR)}</strong>
                  {[...stack].reverse().map(({ id, values }) => (
                    <div key={id} className={styles.hoverRow}><span><span className={styles.hoverSwatch} style={{ background: generationColor(id) }} />{t(GROUP_LABEL[id])}</span><b>{gwText(values[i])}</b></div>
                  ))}
                  <div className={styles.hoverRow}><span>{t("dashboard.ovLoad")}</span><b>{gwText(data.load[i])}</b></div>
                </>
              );
            }}>
              <svg viewBox={`0 0 440 ${EH}`} role="img" aria-label={t("dashboard.ovForecast")}>
                {[0, eMax / 2, eMax].map((v) => <line key={v} x1={X0} x2={X1} y1={ey(v)} y2={ey(v)} className={styles.gridLine} />)}
                <g>{areas.map((a) => <path key={a.id} d={a.d} style={{ fill: generationColor(a.id) }} />)}</g>
                <path d={loadD} style={{ fill: "none", stroke: "var(--ov-line)", strokeWidth: 2 }} />
                {[0, eMax].map((v) => <text key={v} x={30} y={ey(v) + 4} textAnchor="end" className={styles.axisText}>{fmt(v, 0, locale)}</text>)}
                {hourTicks.map((h) => <text key={h} x={X0 + ((X1 - X0) * h) / 24} y={EH - 4} textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"} className={styles.axisText}>{String(h).padStart(2, "0")}</text>)}
              </svg>
            </ChartHover>
          </div>
        </div>
      </div>
    </Card>
  );
}

function NeighborsCard({ rows, flows, own, locale }: { rows: { zone: string; price: number }[] | null; flows: NeighborFlow[] | null; own: string; locale: SupportedLocale }) {
  const t = useTranslations();
  const max = Math.max(1, ...(rows ?? []).map((r) => r.price));
  return (
    <Card className={styles.neighborCard}>
      <div className={styles.cardHead}><span className={styles.sectionTitle}>{t("dashboard.ovNeighborsTitle")}</span><span>€/MWh</span></div>
      <div className={styles.neighborBody}>
        {rows && rows.length ? (
          <div>
            <NeighborPriceMap rows={rows} own={own} flows={flows} locale={locale} />
            {flows?.length ? <span className={styles.muted}>{t("dashboard.ovFlowsAvg24")}</span> : null}
          </div>
        ) : null}
        {rows == null ? <p className={styles.muted}>{t("common.loading")}</p> : (
          <div className={styles.neighbors}>
            {rows.map((r) => {
              const isOwn = r.zone === own;
              return [
                <span key={`${r.zone}-n`} className={isOwn ? styles.own : undefined} title={zoneLabel(r.zone, locale)}>{r.zone.replace("_", "-").replace("DE-LU", "DE-LU")}</span>,
                <div key={`${r.zone}-b`} className={styles.barTrack}><div className={`${styles.bar} ${isOwn ? styles.barOwn : ""}`} style={{ width: `${Math.max(2, (100 * Math.max(0, r.price)) / max)}%`, background: priceRampColor(r.price, rows.map((x) => x.price)), outline: isOwn ? "1.5px solid var(--fg-strong)" : undefined, outlineOffset: 1 }} /></div>,
                <span key={`${r.zone}-v`} className={`${styles.num} ${isOwn ? styles.own : ""}`}>{fmt(r.price, 2, locale)}</span>,
              ];
            })}
          </div>
        )}
      </div>
      <Link href="/europe-flows" className={styles.link}>{t("common.navFlows")} ›</Link>
    </Card>
  );
}
