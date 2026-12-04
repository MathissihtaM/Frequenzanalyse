"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";

import { useTranslations } from "@/lib/i18n/locale-context";
import { borderFlowsMetricById } from "@/lib/border-flows-map-metrics";
import { fetchEuropeZoneMetric } from "@/lib/fetch-europe-zone-metric";
import { neighborsForZone } from "@/lib/physical-flows-aggregate";
import { isSyncZone } from "@/lib/zone-labels";
import { readBorderFlowsSettings } from "./border-flows-config";
import { BorderFlowsPanel, type BorderFlowsSnapshot } from "./BorderFlowsPanel";

function BorderFlowsPanelLoading({ full }: { full: boolean }) {
  const t = useTranslations();
  return (
    <div
      className={
        full
          ? "flex min-h-0 flex-1 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400"
          : "flex min-h-[min(240px,50vw)] w-full items-center justify-center text-sm text-neutral-500 dark:text-neutral-400"
      }
      aria-hidden
    >
      {t("map.flowsLoading")}
    </div>
  );
}

const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function BorderFlowsMapLoader({
  layout = "default",
  onSnapshot,
}: {
  layout?: "default" | "fullscreen" | "embedded";
  onSnapshot?: (snapshot: BorderFlowsSnapshot) => void;
}) {
  // Include the map in the route's initial scripts, avoiding a second chunk
  // discovery after hydration. Local preferences still render only on the client.
  const hydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const params = useSearchParams();
  const zoneParam = params.get("zone")?.trim();
  useEffect(() => {
    const metric = borderFlowsMetricById(readBorderFlowsSettings().metricId);
    if (metric.kind !== "blob") return;
    const zone = zoneParam && isSyncZone(zoneParam) ? zoneParam : undefined;
    // Start before the hydration gate opens the map. The panel joins this same
    // promise, including during Strict Mode's development remount.
    void fetchEuropeZoneMetric({
      blobPath: metric.blobPath,
      unit: metric.unit,
      zones: zone ? [zone, ...neighborsForZone(zone)] : undefined,
      stat: "latest",
    }).catch(() => { /* The panel handles errors and allows the next retry. */ });
  }, [zoneParam]);

  if (!hydrated) return <BorderFlowsPanelLoading full={layout !== "default"} />;
  return <BorderFlowsPanel layout={layout} onSnapshot={onSnapshot} />;
}
