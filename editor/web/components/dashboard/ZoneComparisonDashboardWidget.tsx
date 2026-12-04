"use client";
import "@/lib/i18n/ns/dashboard";
import "@/lib/i18n/ns/map";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import type { BorderFlowsMetricConfig } from "@/figures/BorderFlowsMap";
import { borderFlowsMetricById } from "@/lib/border-flows-map-metrics";
import { fetchBorderPhysicalFlows } from "@/lib/de-physical-flows";
import { dashboardNeighborMapScope } from "@/lib/dashboard-neighbor-map";
import { EUROPE_FLOWS_HREF, europeFlowsZoneHref } from "@/lib/europe-flows-routes";
import { fetchEuropeZoneMetric, subsetZoneMetricValues } from "@/lib/fetch-europe-zone-metric";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { formatDecimal, formatMw } from "@/lib/i18n/format";
import { useFormatLocale, useTranslations } from "@/lib/i18n/locale-context";
import type {
  EuropeBorderPair,
  EuropePhysicalFlowsResult,
  EuropeZoneTotals,
} from "@/lib/physical-flows-aggregate";
import {
  zoneTotalsFromDisplayedEuropeBorders,
} from "@/lib/physical-flows-aggregate";
import { formatZoneCode, type SyncZoneCode } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

const PREVIEW_METRIC_ID = "market.priceDa";
const PREVIEW_PALETTE = "ylorrd" as const;

const BorderFlowsMap = dynamic(
  () => import("@/figures/BorderFlowsMap").then((m) => m.BorderFlowsMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full min-h-[240px] items-center justify-center text-xs text-neutral-500 dark:text-neutral-400"
        aria-hidden
      />
    ),
  },
);

function KpiChip({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </div>
      <div
        className={
          muted
            ? "text-xs text-neutral-500 dark:text-neutral-400"
            : "text-sm font-semibold tabular-nums text-neutral-900 dark:text-neutral-100"
        }
      >
        {value}
      </div>
    </div>
  );
}

export default function ZoneComparisonDashboardWidget() {
  const { zone: focusZone } = useZone();
  const t = useTranslations();
  const locale = useFormatLocale();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [europeBorders, setEuropeBorders] = useState<EuropeBorderPair[]>([]);
  const [zoneTotals, setZoneTotals] = useState<
    Partial<Record<SyncZoneCode, EuropeZoneTotals>>
  >({});
  const [zoneMetricValues, setZoneMetricValues] = useState<
    Partial<Record<SyncZoneCode, number>>
  >({});
  const [metricValueAt, setMetricValueAt] = useState<string | undefined>();
  const [valueAt, setValueAt] = useState<string | undefined>();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const metric = borderFlowsMetricById(PREVIEW_METRIC_ID);
        if (metric.kind !== "blob") {
          throw new Error("preview metric misconfigured");
        }

        await Promise.allSettled([
          // Keep the Europe-wide latest reference for the existing price KPI;
          // only the map geometry, palette and legend are scoped below.
          fetchEuropeZoneMetric({
            blobPath: metric.blobPath, unit: metric.unit, stat: "latest",
          }).then((metricResult) => {
            if (cancelled) return;
            setZoneMetricValues(metricResult.values);
            setMetricValueAt(metricResult.valueAt);
          }),
          fetchBorderPhysicalFlows({scope: "europe", timeMode: "current"})
            .then((result) => {
              if (cancelled) return;
              const flows = result as EuropePhysicalFlowsResult;
              setEuropeBorders(flows.borders);
              setZoneTotals(flows.zoneTotals ?? zoneTotalsFromDisplayedEuropeBorders(flows.borders));
              setValueAt(flows.valueAt);
              if (!flows.borders.length) setError(t("dashboard.borderFlowsNoData"));
            })
            .catch(() => { if (!cancelled) setError(t("dashboard.borderFlowsLoadFailed")); })
            .finally(() => { if (!cancelled) setLoading(false); }),
        ]);
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : t("dashboard.borderFlowsLoadFailed"),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    return () => {
      clearInterval(timer);
      cancelled = true;
    };
  }, [visible, t]);

  const metricConfig = useMemo((): BorderFlowsMetricConfig | null => {
    const metric = borderFlowsMetricById(PREVIEW_METRIC_ID);
    if (metric.kind !== "blob") return null;
    return {
      id: metric.id,
      label: t(metric.labelKey as Parameters<typeof t>[0]),
      unit: metric.unit,
      palette: PREVIEW_PALETTE,
    };
  }, [t]);

  const focusTotals = zoneTotals[focusZone];
  const focusPrice = zoneMetricValues[focusZone];
  const mapScope = useMemo(
    () => dashboardNeighborMapScope(focusZone, europeBorders),
    [focusZone, europeBorders],
  );
  const mapMetricValues = useMemo(
    () => subsetZoneMetricValues(zoneMetricValues, mapScope.zones),
    [zoneMetricValues, mapScope.zones],
  );
  const referenceTime = valueAt;
  const referenceLabel = referenceTime
    ? formatDeLocalDateTimeShort(referenceTime, locale)
    : null;

  const exportLabel = t("map.bfmMetricFlowExport");
  const importLabel = t("map.bfmMetricFlowImport");
  const netLabel = t("map.bfmMetricFlowNet");
  const priceLabel = t("map.bfmMetricPriceDa");

  return (
    <div ref={containerRef} className="flex min-h-[320px] flex-col">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <KpiChip
            label={`${formatZoneCode(focusZone)} · ${exportLabel}`}
            value={
              focusTotals
                ? formatMw(focusTotals.exportTotal, locale)
                : t("dashboard.borderFlowsNoData")
            }
            muted={!focusTotals}
          />
          <KpiChip
            label={`${formatZoneCode(focusZone)} · ${importLabel}`}
            value={
              focusTotals
                ? formatMw(focusTotals.importTotal, locale)
                : t("dashboard.borderFlowsNoData")
            }
            muted={!focusTotals}
          />
          <KpiChip
            label={`${formatZoneCode(focusZone)} · ${netLabel}`}
            value={
              focusTotals
                ? formatMw(
                    focusTotals.exportTotal - focusTotals.importTotal,
                    locale,
                  )
                : t("dashboard.borderFlowsNoData")
            }
            muted={!focusTotals}
          />
          <KpiChip
            label={`${formatZoneCode(focusZone)} · ${priceLabel}`}
            value={
              focusPrice != null && Number.isFinite(focusPrice)
                ? `${formatDecimal(focusPrice, 2, locale)} EUR/MWh`
                : t("dashboard.borderFlowsNoData")
            }
            muted={focusPrice == null || !Number.isFinite(focusPrice)}
          />
        </div>
        {referenceLabel ? (
          <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
            {t("map.flowsMeasurements", { time: referenceLabel })}
            {metricValueAt ? <><br />{t("map.flowsMetricTime", {time: formatDeLocalDateTimeShort(metricValueAt, locale)})}</> : null}
            {mapScope.borders.some((b) => b.isStale) ? <><br />{t("map.flowsDelayedBorders", {count: mapScope.borders.filter((b) => b.isStale).length})}</> : null}
          </p>
        ) : null}
      </div>

      <div
        className="relative flex min-h-[340px] flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700"
      >
        <Link
          href={EUROPE_FLOWS_HREF}
          className="absolute right-2 top-2 z-10 rounded-md border border-neutral-200/90 bg-white/90 px-2 py-1 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-neutral-600 dark:bg-neutral-900/90 dark:text-neutral-200 dark:hover:bg-neutral-900"
        >
          {t("dashboard.borderFlowsLink")}
        </Link>

        {loading && !europeBorders.length ? (
          <div className="flex flex-1 items-center justify-center text-xs text-neutral-500 dark:text-neutral-400">
            {t("dashboard.borderFlowsLoading")}
          </div>
        ) : error && !europeBorders.length ? (
          <div className="flex flex-1 items-center justify-center text-xs text-neutral-500 dark:text-neutral-400">
            {error}
          </div>
        ) : visible ? (
          <BorderFlowsMap
            mode="europe"
            focusZone={focusZone}
            visibleZones={mapScope.zones}
            fitToFocusZone
            colorFlowsByFocusZone
            legendPlacement="below"
            europeBorders={mapScope.borders}
            zoneTotals={zoneTotals}
            zoneMetricValues={mapMetricValues}
            metricConfig={metricConfig}
            layout="fill"
            className="min-h-0 flex-1"
            strokeRangePx={[1.25, 6]}
            showFlows
            showCenterBars={false}
            onZoneClick={(zone) => router.push(europeFlowsZoneHref(zone))}
          />
        ) : (
          <div
            className="flex flex-1 items-center justify-center bg-neutral-100 text-xs text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
            aria-hidden
          >
            {t("dashboard.borderFlowsLoading")}
          </div>
        )}
      </div>
    </div>
  );
}
