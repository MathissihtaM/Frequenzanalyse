"use client";
import "@/lib/i18n/ns/explorer";

import { useCallback, useState } from "react";

import OpenInAnalyticsButton from "@/components/OpenInAnalyticsButton";
import IconButton from "@/components/ui/IconButton";
import SvgExportButton from "@/components/charts/SvgExportButton";
import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import type { StatChartExportHandle } from "@/lib/stat-chart-export";
import { useTranslations } from "@/lib/i18n/locale-context";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

type Props = {
  statHref: string;
  chartSeries?: readonly MultiSeriesConfig[];
  exportHandle?: StatChartExportHandle | null;
  showAnalyticsAction?: boolean;
};

export default function StatPageExportActions({ statHref, chartSeries, exportHandle, showAnalyticsAction = true }: Props) {
  const t = useTranslations();
  const { zone } = useZone();
  const [shareCopyState, setShareCopyState] = useState<"idle" | "copied" | "error">("idle");

  const handleCopyShareLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (zone && zone !== DEFAULT_ZONE) {
        url.searchParams.set("zone", zone);
      }
      await navigator.clipboard.writeText(url.toString());
      setShareCopyState("copied");
    } catch {
      setShareCopyState("error");
    } finally {
      setTimeout(() => setShareCopyState("idle"), 2000);
    }
  }, [zone]);

  const shareLabel =
    shareCopyState === "copied"
      ? t("explorer.linkCopied")
      : shareCopyState === "error"
        ? t("explorer.linkCopyFailed")
        : t("explorer.copyLink");

  return (
    <div className="flex items-center gap-1.5">
      <IconButton size="lg" icon="link" label={shareLabel} onClick={() => void handleCopyShareLink()} />
      {exportHandle ? (
        <>
          <IconButton
            size="lg"
            icon="table"
            label={t("explorer.exportCsv")}
            onClick={exportHandle.exportCsv}
            disabled={!exportHandle.canExport}
          />
          <IconButton
            size="lg"
            icon="image"
            label={
              exportHandle.pngExporting ? t("explorer.exportingPng") : t("explorer.exportPng")
            }
            onClick={() => void exportHandle.exportPng()}
            disabled={!exportHandle.canExport || exportHandle.pngExporting}
          />
          {exportHandle.exportSvg ? <SvgExportButton onClick={() => void exportHandle.exportSvg?.()} disabled={!exportHandle.canExport || exportHandle.svgExporting} /> : null}
        </>
      ) : null}
      {showAnalyticsAction ? <OpenInAnalyticsButton statHref={statHref} chartSeries={chartSeries} variant="header" /> : null}
    </div>
  );
}
