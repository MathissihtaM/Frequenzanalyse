"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import type MultiSeriesLineChart from "@/components/charts/MultiSeriesLineChart";
import { useTranslations } from "@/lib/i18n/locale-context";

const Chart = dynamic(() => import("@/components/charts/MultiSeriesLineChart"), {
  ssr: false,
  loading: () => <ChartLoading />,
});

function ChartLoading() {
  const t = useTranslations();
  return <p className="p-4 text-sm text-[var(--fg-muted)]" role="status">{t("charts.loadingSeries")}</p>;
}

/** Load the chart engine separately from the dashboard controls and KPI cards. */
export default function DashboardChart(props: ComponentProps<typeof MultiSeriesLineChart>) {
  return <div style={{ minHeight: props.heightPx ?? 260 }}><Chart preferConfigLabels {...props} timeResolution="quarter-hour" /></div>;
}
