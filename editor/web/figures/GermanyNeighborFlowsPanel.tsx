"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import TimeRangeToolbar from "@/components/charts/TimeRangeToolbar";
import ModeTabs from "@/components/ui/ModeTabs";
import {
  type MapStatMode,
  type MapTimeMode,
  fetchGermanyNeighborPhysicalFlows,
} from "@/lib/de-physical-flows";
import {
  allPhysicalFlowBlobPaths,
  neighborToUrlSegment,
} from "@/lib/physical-flows-aggregate";
import { useMaxLookaheadMs } from "@/lib/entsoe-lookahead";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { isoRangeForEntsoeBlob, useTimeRangeFilter } from "@/lib/time-range-filter";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { useTranslations } from "@/lib/i18n/locale-context";

import type { GermanyNeighborFlow, NeighborIso3 } from "./types";
import { GermanyNeighborFlowsMap } from "./GermanyNeighborFlowsMap";

function useStatOptions() {
  const t = useTranslations();
  return useMemo(
    (): { id: MapStatMode; label: string; hint: string }[] => [
      { id: "mean", label: t("map.flowsStatMean"), hint: t("map.flowsStatMeanHint") },
      { id: "median", label: t("map.flowsStatMedian"), hint: t("map.flowsStatMedianHint") },
      {
        id: "max_export",
        label: t("map.flowsStatMaxExport"),
        hint: t("map.flowsStatMaxExportHint"),
      },
      {
        id: "max_import",
        label: t("map.flowsStatMaxImport"),
        hint: t("map.flowsStatMaxImportHint"),
      },
      {
        id: "max_export_gesamt",
        label: t("map.flowsStatMaxExportTotal"),
        hint: t("map.flowsStatMaxExportTotalHint"),
      },
      {
        id: "max_import_gesamt",
        label: t("map.flowsStatMaxImportTotal"),
        hint: t("map.flowsStatMaxImportTotalHint"),
      },
    ],
    [t],
  );
}

export function GermanyNeighborFlowsPanel({
  layout = "default",
}: {
  /** `fullscreen`: Steuerung kompakt oben, Karte nutzt restliche Hauptfläche. */
  layout?: "default" | "fullscreen";
}) {
  const full = layout === "fullscreen";
  const router = useRouter();
  const t = useTranslations();
  const statOptions = useStatOptions();
  const [timeMode, setTimeMode] = useState<MapTimeMode>("current");
  const [stat, setStat] = useState<MapStatMode>("mean");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [valueAt, setValueAt] = useState<string | undefined>();
  const [valueAtEnd, setValueAtEnd] = useState<string | undefined>();
  const [warnings, setWarnings] = useState<string[]>([]);

  const [exportFlows, setExportFlows] = useState<GermanyNeighborFlow[]>([]);
  const [importFlows, setImportFlows] = useState<GermanyNeighborFlow[]>([]);

  const flowBlobPaths = useMemo(() => allPhysicalFlowBlobPaths(), []);
  const lookaheadMs = useMaxLookaheadMs(flowBlobPaths);

  const {
    presetId,
    applyPreset,
    customStartStr,
    setCustomStartStr,
    customEndStr,
    setCustomEndStr,
    rangeLabel,
  } = useTimeRangeFilter([], "24h", lookaheadMs);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        let res: Awaited<ReturnType<typeof fetchGermanyNeighborPhysicalFlows>>;
        if (timeMode === "current") {
          res = await fetchGermanyNeighborPhysicalFlows({ timeMode: "current" });
        } else {
          const { from, to } = isoRangeForEntsoeBlob({
            presetId,
            customStartStr,
            customEndStr,
            lookaheadMs,
          });
          res = await fetchGermanyNeighborPhysicalFlows({
            timeMode: "range",
            from: from === undefined ? undefined : from,
            to: to === undefined ? undefined : to,
            stat,
          });
        }
        if (cancelled) return;
        setExportFlows(res.exportFlows);
        setImportFlows(res.importFlows);
        setUpdatedAt(res.updatedAt);
        setValueAt(res.valueAt);
        setValueAtEnd(res.valueAtEnd);
        setWarnings(res.warnings);
        if (res.exportFlows.length === 0 && res.importFlows.length === 0 && res.warnings.length === 0) {
          setError(t("map.flowsNoData"));
        } else {
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : t("charts.loadFailed"));
          setExportFlows([]);
          setImportFlows([]);
          setValueAt(undefined);
          setValueAtEnd(undefined);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    const run = () => {
      void load();
    };

    if (timeMode === "range" && presetId === "custom") {
      const t = setTimeout(run, 450);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [timeMode, stat, presetId, customStartStr, customEndStr, lookaheadMs]);

  const showMapErrorInPlace =
    Boolean(error) && !loading && exportFlows.length === 0 && importFlows.length === 0;

  const fmt = updatedAt ? formatDeLocalDateTimeShort(updatedAt) : undefined;

  return (
    <div
      className={
        full
          ? "flex h-full min-h-0 flex-col gap-2 overflow-hidden"
          : "space-y-4"
      }
    >
      <div
        className={
          full
            ? "shrink-0 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900/40"
            : "flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/40"
        }
      >
        <div>
          <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">{t("map.flowsTimeReference")}</span>
          <ModeTabs
            className="mt-2"
            ariaLabel={t("map.flowsCurrentOrRange")}
            size="md"
            options={[
              { id: "current", label: t("map.flowsCurrent") },
              { id: "range", label: t("map.flowsRange") },
            ]}
            value={timeMode}
            onChange={setTimeMode}
          />
        </div>

        {timeMode === "range" && (
          <>
            <TimeRangeToolbar
              presetId={presetId}
              applyPreset={applyPreset}
              customStartStr={customStartStr}
              setCustomStartStr={setCustomStartStr}
              customEndStr={customEndStr}
              setCustomEndStr={setCustomEndStr}
              rangeLabel={rangeLabel}
            />
            <div>
              <span
                className="text-xs font-medium text-neutral-600 dark:text-neutral-300"
                id="karte-kennzahl"
              >
                {t("map.flowsMetric")}
              </span>
              <div
                className="mt-2 flex flex-col gap-2"
                role="listbox"
                aria-labelledby="karte-kennzahl"
              >
                {statOptions.map(({ id, label, hint }) => {
                  const active = stat === id;
                  return (
                    <label
                      key={id}
                      className="flex cursor-pointer items-start gap-2 rounded-md border border-transparent p-1 hover:border-neutral-200 dark:hover:border-neutral-700"
                    >
                      <input
                        type="radio"
                        name="map-stat"
                        className="mt-1"
                        checked={active}
                        onChange={() => setStat(id)}
                      />
                      <span>
                        <span className="text-sm text-neutral-800 dark:text-neutral-200">{label}</span>
                        <span className="ml-1 block text-xs text-neutral-500">{hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      <div
        className={
          full
            ? "relative min-h-0 flex-1 overflow-hidden rounded-md border border-neutral-200/80 bg-neutral-100/30 dark:border-neutral-800/80 dark:bg-neutral-950/30"
            : "relative min-h-[min(240px,50vw)] w-full overflow-hidden rounded-md border border-neutral-200/80 bg-neutral-100/30 dark:border-neutral-800/80 dark:bg-neutral-950/30"
        }
        aria-busy={loading}
        aria-label={t("map.flowsMapAria")}
      >
        {showMapErrorInPlace ? (
          <div
            className={`flex flex-col justify-center p-6 text-sm text-red-800 dark:text-red-200 ${
              full ? "min-h-0 flex-1" : "min-h-[min(240px,50vw)]"
            }`}
          >
            <p className="font-medium">{dataLoadFailedMessage(error)}</p>
          </div>
        ) : (
          <>
            <GermanyNeighborFlowsMap
              layout={full ? "fill" : "default"}
              className="relative z-0 h-full min-h-0 border-0 bg-transparent dark:bg-transparent"
              exportFlows={exportFlows}
              importFlows={importFlows}
              onNeighborClick={(iso: NeighborIso3) => {
                router.push(
                  `/statistics/international/flows/${neighborToUrlSegment(iso)}`,
                );
              }}
              onCenterSumClick={() => {
                router.push("/statistics/international/flows/total");
              }}
            />
            {loading && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/80 px-4 text-center backdrop-blur-sm dark:bg-neutral-950/75"
                role="status"
                aria-live="polite"
              >
                <span
                  className="size-7 shrink-0 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800 dark:border-neutral-600 dark:border-t-neutral-100"
                  aria-hidden
                />
                <p className="max-w-sm text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  {t("map.flowsLoading")}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <div
        className={
          full
            ? "shrink-0 border-t border-neutral-200 bg-white/80 px-2 py-1.5 text-xs text-neutral-600 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-950/80 dark:text-neutral-400"
            : "flex flex-col gap-1 text-sm text-neutral-600 dark:text-neutral-400"
        }
      >
        {timeMode === "range" && (
          <p className="text-xs text-neutral-500">{t("map.flowsSelectedRange", { label: rangeLabel })}</p>
        )}
        {valueAt && (
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            {timeMode === "current" ? (
              <>
                {t("map.flowsMeasurementTime")}{" "}
                <time dateTime={valueAt}>{formatDeLocalDateTimeShort(valueAt)}</time>
                <span className="text-neutral-500">{t("map.flowsMeasurementTimeHint")}</span>
              </>
            ) : valueAtEnd ? (
              <>
                <span className="text-neutral-500">{t("map.flowsMaxAbsTimepoints")}</span>{" "}
                <time dateTime={valueAt}>{formatDeLocalDateTimeShort(valueAt)}</time>
                <span> – </span>
                <time dateTime={valueAtEnd}>{formatDeLocalDateTimeShort(valueAtEnd)}</time>
              </>
            ) : (
              <>
                {stat === "max_export" ||
                stat === "max_import" ||
                stat === "max_export_gesamt" ||
                stat === "max_import_gesamt" ? (
                  <span className="text-neutral-500">{t("map.flowsExtremeTime")}</span>
                ) : null}
                <time dateTime={valueAt}>{formatDeLocalDateTimeShort(valueAt)}</time>
              </>
            )}
          </p>
        )}
        {fmt && (
          <p className="text-xs text-neutral-500">
            {t("map.flowsStorageUpdatedAt", { time: fmt })}
          </p>
        )}
        {warnings.length > 0 && (
          <details className="text-xs text-amber-800 dark:text-amber-200/90">
            <summary className="cursor-pointer select-none">{t("map.flowsWarnings", { count: warnings.length })}</summary>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
