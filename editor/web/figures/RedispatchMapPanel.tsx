"use client";
import "@/lib/i18n/ns/map";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { RedispatchMap, REDISPATCH_COLORS } from "@/figures/RedispatchMap";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import {
  aggregateMatchedForHour,
  eventOverlapsSlot,
  formatDayLabelDe,
  gridDayKey,
  gridDaySlotCount,
  hourBalanceBreakdown,
  hourOffMapBalanceBreakdown,
  mergeHourBalanceBreakdown,
  plantBalancesFromAggregates,
  REDISPATCH_MS_PER_HOUR,
  type MatchedRedispatchEvent,
} from "@/lib/redispatch-day-playback";
import { fetchRedispatchEvents, redispatchReportedMeanMw, type RedispatchEvent } from "@/lib/redispatch-events";
import { matchRedispatchEvents, type RedispatchPlantAggregate } from "@/lib/redispatch-plant-match";
import {
  dayRedispatchWindow, rollingRedispatchWindow, redispatchWindowSlots,
  redispatchDateTimeInput, parseRedispatchDateTime, shiftRedispatchDay,
  type RedispatchWindow,
} from "@/lib/redispatch-time-window";
import { toBcp47 } from "@/lib/i18n/locales";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { formatNumber } from "@/lib/i18n/format";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

import styles from "./RedispatchMapPanel.module.css";

function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
      <rect x="4" y="3" width="3" height="10" rx="0.5" fill="currentColor" />
      <rect x="9" y="3" width="3" height="10" rx="0.5" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
      <path d="M5 3.5v9l7-4.5-7-4.5z" fill="currentColor" />
    </svg>
  );
}

function Triangle({ direction, size = 9 }: { direction: "increase" | "decrease" | "mixed"; size?: number }) {
  const up = direction !== "decrease";
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden className="shrink-0">
      <path d={up ? "M5 1 L9.5 9 H0.5 Z" : "M0.5 1 H9.5 L5 9 Z"} fill={REDISPATCH_COLORS[direction]} />
    </svg>
  );
}

type ListRow = {
  plantName: string;
  increaseMw: number;
  decreaseMw: number;
  onMap: boolean;
};

function rowDirection(row: Pick<ListRow, "increaseMw" | "decreaseMw">): "increase" | "decrease" | "mixed" {
  if (row.increaseMw > row.decreaseMw * 1.05) return "increase";
  if (row.decreaseMw > row.increaseMw * 1.05) return "decrease";
  return "mixed";
}

/** Up/down MW across the complete selected interval; never resets at midnight. */
function DayProfile({ slots, current, onPick, label, labels, disabled }: {
  slots: { up: number; down: number }[];
  current: number;
  onPick: (index: number) => void;
  label: string;
  labels: string[];
  disabled: boolean;
}) {
  const max = Math.max(1, ...slots.map((s) => Math.max(s.up, s.down)));
  const n = Math.max(1, slots.length);
  return (
    <div className={styles.profile} role="group" aria-label={label}>
      {slots.map((s, i) => (
        <button
          key={i}
          type="button"
          disabled={disabled}
          className={`${styles.profileSlot} ${i === current ? styles.profileSlotActive : ""}`}
          style={{ width: `${100 / n}%` }}
          onClick={() => onPick(i)}
          aria-label={labels[i]}
          title={labels[i]}
          aria-pressed={i === current}
        >
          <span className={styles.profileUp} style={{ height: `${(s.up / max) * 50}%`, background: REDISPATCH_COLORS.increase }} />
          <span className={styles.profileDown} style={{ height: `${(s.down / max) * 50}%`, background: REDISPATCH_COLORS.decrease }} />
        </button>
      ))}
      <span className={styles.profileAxis} aria-hidden />
    </div>
  );
}

export function RedispatchMapPanel({ layout = "default" }: { layout?: "default" | "fullscreen" }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const router = useRouter();
  const full = layout === "fullscreen";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [latestEventBegin, setLatestEventBegin] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const hasLoaded = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const [windowRange, setWindowRange] = useState<RedispatchWindow>(() => rollingRedispatchWindow());
  const [customFrom, setCustomFrom] = useState(() => redispatchDateTimeInput(windowRange.from));
  const [customTo, setCustomTo] = useState(() => redispatchDateTimeInput(windowRange.to));
  const [rangeError, setRangeError] = useState(false);
  const [currentHour, setCurrentHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fitMapBounds, setFitMapBounds] = useState(true);
  const [allRawEvents, setAllRawEvents] = useState<RedispatchEvent[]>([]);
  const [allMatched, setAllMatched] = useState<MatchedRedispatchEvent[]>([]);
  const [hoveredPlant, setHoveredPlant] = useState<string | null>(null);
  const [selectedPlant, setSelectedPlant] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const slots = useMemo(() => redispatchWindowSlots(windowRange.from, windowRange.to), [windowRange.from, windowRange.to]);
  const slotCount = slots.length;
  const hour = Math.max(0, Math.min(currentHour, slotCount - 1));
  const activeSlot = slots[hour];
  const selectedDay = windowRange.mode === "day" ? gridDayKey(windowRange.from) : gridDayKey(windowRange.to);
  const dayMatched = useMemo(() => activeSlot ? allMatched.filter(e => eventOverlapsSlot(e, activeSlot.start, activeSlot.end)) : [], [allMatched, activeSlot]);
  const dayRawEvents = useMemo(() => activeSlot ? allRawEvents.filter(e => eventOverlapsSlot(e, activeSlot.start, activeSlot.end)) : [], [allRawEvents, activeSlot]);
  const aggregates = useMemo((): RedispatchPlantAggregate[] => activeSlot ? aggregateMatchedForHour(dayMatched, activeSlot.day, activeSlot.hour) : [], [dayMatched, activeSlot]);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(toBcp47(locale), { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }), [locale]);
  const slotLabels = useMemo(() => slots.map(slot => dateFormat.format(slot.start)), [slots, dateFormat]);
  const intervalLabels = useMemo(() => {
    const shortDate = new Intl.DateTimeFormat(toBcp47(locale), { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" });
    const clock = new Intl.DateTimeFormat(toBcp47(locale), { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const zonedClock = new Intl.DateTimeFormat(toBcp47(locale), { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" });
    return slots.map(slot => {
      const formatter = gridDaySlotCount(slot.day) === 25 ? zonedClock : clock;
      const endDate = gridDayKey(slot.end) !== slot.day ? `${shortDate.format(slot.end)} ` : "";
      return `${shortDate.format(slot.start)} ${formatter.format(slot.start)} – ${endDate}${formatter.format(slot.end)}`;
    });
  }, [slots, locale]);

  useEffect(() => {
    let cancelled = false;
    let busy = false;
    let lastAttemptAt = 0;
    async function load() {
      if (busy) return;
      busy = true;
      lastAttemptAt = Date.now();
      const initial = !hasLoaded.current;
      if (initial) setLoading(true);
      setRefreshing(true);
      setError(null);
      try {
        const from = new Date(windowRange.from).toISOString();
        const to = new Date(windowRange.to).toISOString();
        const result = await fetchRedispatchEvents({ from, to });
        if (cancelled) return;
        if (!result.ok) throw new Error(result.error);
        // Curated plant coordinates ship with the app; unmatched measures stay in the totals.
        const { matched } = await matchRedispatchEvents(result.events, { allowRemote: false });
        if (cancelled) return;
        setAllRawEvents(result.events);
        setAllMatched(matched);
        setUpdatedAt(result.updatedAt);
        setLatestEventBegin(result.latestEventBegin);
        if (initial) {
          setFitMapBounds(true);
          setCurrentHour(windowRange.mode === "rolling" ? Math.max(0, redispatchWindowSlots(windowRange.from, windowRange.to).length - 1) : 0);
        }
        hasLoaded.current = result.events.length > 0;
        if (!result.events.length) setError("map.redispatchNoData");
      } catch (cause) {
        if (!cancelled) setError(dataLoadFailedMessage(cause instanceof Error ? cause.message : "load_failed"));
      } finally {
        busy = false;
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
    void load();
    const refresh = () => {
      if (windowRange.mode === "rolling") setWindowRange(rollingRedispatchWindow());
      else void load();
    };
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60 * 60_000);
    const onFocus = () => { if (Date.now() - lastAttemptAt > 10 * 60_000) refresh(); };
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshVersion, windowRange.from, windowRange.to, windowRange.mode]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setCurrentHour((h) => {
        if (h >= slotCount - 1) {
          setPlaying(false);
          return slotCount - 1;
        }
        return h + 1;
      });
    }, REDISPATCH_MS_PER_HOUR);
    return () => window.clearInterval(id);
  }, [playing, slotCount]);

  useEffect(() => {
    if (!fitMapBounds) return;
    const id = window.setTimeout(() => setFitMapBounds(false), 800);
    return () => window.clearTimeout(id);
  }, [fitMapBounds]);

  const chooseWindow = useCallback((next: RedispatchWindow) => {
    hasLoaded.current = false;
    setPlaying(false);
    setSelectedPlant(null);
    setHoveredPlant(null);
    setCurrentHour(0);
    setWindowRange(next);
    setRangeError(false);
  }, []);
  const changeDay = (next: string) => {
    if (!next || next > gridDayKey(Date.now())) return;
    chooseWindow(dayRedispatchWindow(next));
  };
  const shiftDay = (delta: number) => changeDay(shiftRedispatchDay(selectedDay, delta));
  const changeMode = (mode: RedispatchWindow["mode"]) => {
    if (mode === "rolling") chooseWindow(rollingRedispatchWindow());
    else if (mode === "day") changeDay(selectedDay);
    else {
      setCustomFrom(redispatchDateTimeInput(windowRange.from));
      setCustomTo(redispatchDateTimeInput(windowRange.to));
      setWindowRange(previous => ({ ...previous, mode: "custom" }));
      setRangeError(false);
    }
  };
  const applyCustom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const from = parseRedispatchDateTime(customFrom, "from");
    const to = parseRedispatchDateTime(customTo, "to");
    if (from === null || to === null || from >= to || to > Date.now()) { setRangeError(true); return; }
    chooseWindow({ from, to, mode: "custom" });
  };

  const pickHour = (next: number) => {
    setPlaying(false);
    setSelectedPlant(null);
    setHoveredPlant(null);
    setCurrentHour(next);
  };
  const resetView = () => {
    pickHour(windowRange.mode === "rolling" ? Math.max(0, slotCount - 1) : 0);
    setFitMapBounds(true);
  };

  const openInGrid = useCallback((plant: RedispatchPlantAggregate) => {
    router.push(`/map?lat=${plant.lat.toFixed(5)}&lon=${plant.lon.toFixed(5)}&zoom=11&q=${encodeURIComponent(plant.plantName)}`);
  }, [router]);

  const breakdown = useMemo(() => {
    if (!activeSlot) return null;
    return mergeHourBalanceBreakdown(plantBalancesFromAggregates(aggregates), hourOffMapBalanceBreakdown(dayRawEvents, activeSlot.day, activeSlot.hour));
  }, [aggregates, dayRawEvents, activeSlot]);

  const rows = useMemo((): ListRow[] => {
    if (!breakdown) return [];
    const toRow = (onMap: boolean) => (p: { plantName: string; increaseMw: number; decreaseMw: number }) =>
      ({ plantName: p.plantName, increaseMw: p.increaseMw, decreaseMw: p.decreaseMw, onMap });
    return [...breakdown.onMap.map(toRow(true)), ...breakdown.offMap.map(toRow(false)), ...breakdown.unmapped.map(toRow(false))]
      .filter((r) => r.increaseMw + r.decreaseMw >= 0.5)
      .sort((a, b) => (b.increaseMw + b.decreaseMw) - (a.increaseMw + a.decreaseMw));
  }, [breakdown]);
  const maxRowMw = Math.max(1, ...rows.map((r) => r.increaseMw + r.decreaseMw));

  const profile = useMemo(() => slots.map(slot => {
    const events = allRawEvents.filter(event => eventOverlapsSlot(event, slot.start, slot.end));
    const total = hourBalanceBreakdown(events, slot.day, slot.hour).total;
    return { up: total.increaseMw, down: total.decreaseMw };
  }), [allRawEvents, slots]);
  const measures = dayRawEvents.length;
  const missingMean = dayRawEvents.filter(event => redispatchReportedMeanMw(event) == null).length;
  const mw = (value: number) => formatNumber(Math.round(value), { maximumFractionDigits: 0 }, locale);
  const hourLabel = intervalLabels[hour] ?? "—";

  return (
    <div className={`${styles.root} ${full ? styles.full : ""}`}>
      <div className={styles.toolbar}>
        <select className={styles.modeSelect} title={dateFormat.format(windowRange.from) + " – " + dateFormat.format(windowRange.to)} aria-label={t("map.redispatchPeriod")} value={windowRange.mode} onChange={e => changeMode(e.target.value as RedispatchWindow["mode"])}>
          <option value="rolling">{t("timeRange.last24h")}</option>
          <option value="day">{t("map.redispatchCalendarDay")}</option>
          <option value="custom">{t("timeRange.custom")}</option>
        </select>
        {windowRange.mode === "day" ? (
          <div className={styles.dayNav}>
            <button type="button" className={styles.iconBtn} onClick={() => shiftDay(-1)} disabled={loading} aria-label={t("map.redispatchOlderDay")}>‹</button>
            <label className={styles.dateField}>
              <span>{formatDayLabelDe(selectedDay)}</span>
              <input type="date" value={selectedDay} onChange={e => changeDay(e.target.value)} max={gridDayKey(now)} aria-label={t("map.redispatchSelectDay")} />
            </label>
            <button type="button" className={styles.iconBtn} onClick={() => shiftDay(1)} disabled={loading || selectedDay >= gridDayKey(now)} aria-label={t("map.redispatchNewerDay")}>›</button>
          </div>
        ) : null}
        {windowRange.mode === "custom" ? (
          <form className={styles.customRange} onSubmit={applyCustom} title="Europe/Berlin">
            <label><span>{t("timeRange.from")}</span><input type="datetime-local" required step="60" value={customFrom} max={redispatchDateTimeInput(now)} onChange={e => setCustomFrom(e.target.value)} /></label>
            <label><span>{t("timeRange.to")}</span><input type="datetime-local" required step="60" value={customTo} max={redispatchDateTimeInput(now)} onChange={e => setCustomTo(e.target.value)} /></label>
            <button type="submit" className={styles.applyBtn}>{t("timeRange.apply")}</button>
          </form>
        ) : null}

        <button type="button" className={styles.playBtn} onClick={() => {
          if (!playing && hour >= slotCount - 1) setCurrentHour(0);
          setPlaying(p => !p);
        }} disabled={loading || slotCount === 0} aria-label={playing ? t("map.redispatchPause") : t("map.redispatchPlayStart")}>
          <PlayIcon playing={playing} />
        </button>
        <div className={styles.slider}>
          <div className={styles.timeTrack}>
            <input type="range" min={0} max={Math.max(0, slotCount - 1)} value={hour} disabled={loading || slotCount === 0}
              style={{ "--progress": `${hour / Math.max(1, slotCount - 1) * 100}%` } as CSSProperties}
              onChange={e => pickHour(Number(e.target.value))} aria-label={t("map.redispatchHour")} aria-valuetext={hourLabel} />

          </div>
          <div className={styles.hourPicker}>
            <select aria-label={t("map.redispatchHour")} value={hour} disabled={loading || slotCount === 0} onChange={e => pickHour(Number(e.target.value))}>
              {intervalLabels.map((label, i) => <option key={i} value={i}>{label}</option>)}
            </select>
          </div>
        </div>
        <button type="button" className={styles.resetBtn} disabled={loading || slotCount === 0} onClick={resetView} aria-label={t("map.flowsResetView")} title={t("map.flowsResetView")}><span aria-hidden>↺</span></button>
      </div>
      {rangeError ? <div className={styles.rangeError} role="alert">{t("map.redispatchInvalidPeriod")}</div> : null}
      <div className={styles.body}>
        <div className={styles.mapWrap}>
          <RedispatchMap aggregates={aggregates} layout="fill" className="h-full rounded-none border-0" fitBounds={fitMapBounds}
            hoveredPlant={hoveredPlant} selectedPlant={selectedPlant} onHoverPlant={setHoveredPlant} onSelectPlant={setSelectedPlant} onOpenInGrid={openInGrid} />
          <div className={styles.legend} aria-hidden>
            <span><Triangle direction="increase" /> {t("map.redispatchDirectionIncrease")}</span>
            <span><Triangle direction="decrease" /> {t("map.redispatchDirectionDecrease")}</span>
            <span className={styles.legendMuted}>{t("map.redispatchLegendSize")}</span>
            <span className={styles.legendMuted}><i className={styles.gridLine} /> ≥ 220 kV</span>
          </div>
          {loading ? <div className={styles.loading} role="status"><span className={styles.spinner} />{t("map.redispatchLoadingMeta")}</div> : null}
          {error ? <div className={styles.error} role="status">{error === "map.redispatchNoData" ? t(error) : error}</div> : null}
        </div>
        <aside className={styles.side}>
          <div className={styles.kpis}>
            <div className={styles.kpi}><span className={styles.kpiLabel}><Triangle direction="increase" /> {t("map.redispatchDirectionIncrease")}</span><strong style={{ color: REDISPATCH_COLORS.increase }}>{!loading && breakdown ? mw(breakdown.total.increaseMw) : "–"}<small> MW</small></strong></div>
            <div className={styles.kpi}><span className={styles.kpiLabel}><Triangle direction="decrease" /> {t("map.redispatchDirectionDecrease")}</span><strong style={{ color: REDISPATCH_COLORS.decrease }}>{!loading && breakdown ? mw(breakdown.total.decreaseMw) : "–"}<small> MW</small></strong></div>
            <div className={styles.kpi}><span className={styles.kpiLabel}>{t("map.redispatchPopupMeasures")}</span><strong>{loading ? "–" : measures}</strong></div>
          </div>
          {profile.length > 0 ? (
            <div className={styles.profileGroup}>
              <span className={styles.profileLabel}>{t("map.redispatchTimeline")}</span>
              <DayProfile slots={profile} current={hour} label={t("map.redispatchTimeline")} labels={intervalLabels} onPick={pickHour} disabled={loading} />
              <div className={styles.timeTicks} aria-hidden><span>{slotLabels[0]}</span><span>{slotLabels[slotCount - 1]}</span></div>
            </div>
          ) : null}
          <ul className={styles.list}>
            {rows.length === 0 && !loading ? <li className={styles.empty}>{t("map.redispatchEmptyHour")}</li> : null}
            {rows.map(row => {
              const direction = rowDirection(row);
              const total = row.increaseMw + row.decreaseMw;
              const active = row.plantName === selectedPlant;
              return (
                <li key={`${row.onMap ? "m" : "o"}:${row.plantName}`}>
                  <button type="button" disabled={!row.onMap}
                    className={`${styles.row} ${active ? styles.rowActive : ""} ${row.plantName === hoveredPlant ? styles.rowHover : ""} ${row.onMap ? "" : styles.rowOff}`}
                    onMouseEnter={() => row.onMap && setHoveredPlant(row.plantName)} onMouseLeave={() => row.onMap && setHoveredPlant(null)}
                    onFocus={() => row.onMap && setHoveredPlant(row.plantName)} onBlur={() => row.onMap && setHoveredPlant(null)}
                    onClick={() => setSelectedPlant(active ? null : row.plantName)}
                    title={row.onMap ? row.plantName : `${row.plantName} · ${t("map.redispatchNotOnMap")}`}>
                    <Triangle direction={direction} /><span className={styles.rowName}>{row.plantName}</span><span className={styles.rowValue}>{mw(total)}</span>
                    <span className={styles.rowBar} aria-hidden><span style={{ width: `${total / maxRowMw * 100}%`, background: REDISPATCH_COLORS[direction] }} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={styles.foot}>
            {latestEventBegin ? <span>{t("map.redispatchLatestEvent", { time: formatDeLocalDateTimeShort(latestEventBegin) })}</span> : null}
            {missingMean > 0 ? <span title={t("map.redispatchMissingMean", { count: missingMean })}>*{missingMean}</span> : null}
            <button type="button" className={styles.linkBtn} disabled={refreshing}
              title={updatedAt ? t("map.redispatchUpdated", { time: formatDeLocalDateTimeShort(updatedAt) }) : undefined}
              onClick={() => { if (windowRange.mode === "rolling") setWindowRange(rollingRedispatchWindow()); setRefreshVersion(v => v + 1); }}>
              {t(refreshing ? "map.redispatchRefreshing" : "map.redispatchRefresh")}
            </button>
            <Link href="/statistics/grid/redispatch-events" className={styles.linkBtn}>{t("map.redispatchTimeseriesLink")}</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
