"use client";
import "@/lib/i18n/ns/dashboard";

import { useEffect, useId, useMemo, useState } from "react";

import type { MultiSeriesSyncTimeRange } from "@/components/charts/MultiSeriesLineChart";
import {
  DASHBOARD_DAY_AHEAD_PATH,
  dashboardPricePointsFromDoc,
  summarizeDashboardPrices,
  type DashboardPricePoint,
} from "@/lib/dashboard-market-stats";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { formatDecimal, formatInt, formatLocalDateTimeMediumShort, formatLocalDateTimeShort } from "@/lib/i18n/format";
import { useFormatLocale, useTranslations } from "@/lib/i18n/locale-context";
import { computeTimeRangeView, isoRangeForEntsoeBlob } from "@/lib/time-range-filter";
import { useZone } from "@/lib/zone/zone-context";
import styles from "./DashboardOverview.module.css";

const PRICE_PATHS = [DASHBOARD_DAY_AHEAD_PATH];
const EMPTY_POINTS: DashboardPricePoint[] = [];

type PriceState = { key: string; points: DashboardPricePoint[]; failed: boolean };

export default function DashboardMarketStats({ syncTimeRange }: { syncTimeRange: MultiSeriesSyncTimeRange }) {
  const t = useTranslations();
  const locale = useFormatLocale();
  const { zone } = useZone();
  const lookaheadMs = useMaxLookaheadMs(PRICE_PATHS);
  const headingId = useId();
  const { presetId, customStartStr, customEndStr } = syncTimeRange;
  const requestKey = JSON.stringify([zone, presetId, customStartStr, customEndStr, lookaheadMs]);
  const [state, setState] = useState<PriceState | null>(null);
  const current = state?.key === requestKey ? state : null;
  const points = current?.points ?? EMPTY_POINTS;

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    async function refresh() {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const { from, to } = isoRangeForEntsoeBlob({ presetId, customStartStr, customEndStr, lookaheadMs });
        const entries = await fetchEntsoeBlobs(PRICE_PATHS, { from, to, zone });
        if (cancelled) return;
        const entry = entries.find((item) => item.path === DASHBOARD_DAY_AHEAD_PATH && item.ok);
        const nextPoints = entry ? dashboardPricePointsFromDoc(entry.json) : [];
        if (nextPoints.length === 0) throw new Error("unavailable_price_data");
        setState({ key: requestKey, points: nextPoints, failed: false });
      } catch {
        if (!cancelled) {
          // Keep the last successful view on a transient refresh failure.
          setState((previous) => ({
            key: requestKey,
            points: previous?.key === requestKey ? previous.points : [],
            failed: true,
          }));
        }
      } finally {
        inFlight = false;
      }
    }

    const initialDelay = presetId === "custom" ? setTimeout(() => void refresh(), 450) : undefined;
    if (!initialDelay) void refresh();
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const rolling = presetId !== "all" && presetId !== "custom";
    const interval = rolling ? setInterval(refreshVisible, 60_000) : undefined;
    if (rolling) document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      cancelled = true;
      clearTimeout(initialDelay);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [zone, presetId, customStartStr, customEndStr, lookaheadMs, requestKey]);

  const { filteredPoints, startMs, endMs } = useMemo(
    () => computeTimeRangeView(points, presetId, customStartStr, customEndStr, lookaheadMs),
    [points, presetId, customStartStr, customEndStr, lookaheadMs],
  );
  const rangeLabel = `${formatLocalDateTimeMediumShort(startMs, locale)} – ${formatLocalDateTimeMediumShort(endMs, locale)}`;
  const summary = useMemo(() => summarizeDashboardPrices(filteredPoints), [filteredPoints]);
  const loading = current == null;
  const unavailable = !loading && !summary;
  const cards = [
    { label: t("dashboard.marketStatsMinimum"), value: summary?.minimum.price, detail: summary ? formatLocalDateTimeShort(summary.minimum.t, locale) : "" },
    { label: t("dashboard.marketStatsMaximum"), value: summary?.maximum.price, detail: summary ? formatLocalDateTimeShort(summary.maximum.t, locale) : "" },
    { label: t("dashboard.marketStatsSpread"), value: summary?.spread, detail: t("dashboard.marketStatsSpreadHint") },
  ];

  return (
    <div>
    <details aria-labelledby={headingId} aria-busy={loading} className={styles.priceStats}>
      <summary className={styles.priceSummary}>
        <span id={headingId} className={styles.priceSummaryTitle}>
          {t("dashboard.marketStatsTitle")}
        </span>
        <span className={styles.priceValues}>
        {cards.map((card) => (
          <span key={card.label}>
            {card.label}{" "}
              <span className={styles.priceValue}>
                {card.value != null ? formatDecimal(card.value, 2, locale) : loading ? "…" : "—"}
              </span>{" "}€/MWh
          </span>
        ))}
        </span>
      </summary>
      <div className={styles.priceDetails}>
        {cards.map((card) => <p key={card.label}>{card.label}: {card.detail || "—"}</p>)}
      </div>
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{rangeLabel}</p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{t("dashboard.marketStatsBasis", { count: summary ? formatInt(summary.observedIntervals, locale) : "…" })}</p>
    </details>
    {unavailable || current?.failed ? <p className="mb-3 text-xs text-amber-700 dark:text-amber-300" role="status">{t(unavailable ? "dashboard.marketStatsUnavailable" : "dashboard.marketStatsRefreshFailed")}</p> : null}
    </div>
  );
}
