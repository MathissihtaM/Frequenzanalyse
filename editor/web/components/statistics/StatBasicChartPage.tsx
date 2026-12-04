"use client";
import "@/lib/i18n/ns/statistics";

import { useCallback, useMemo, useState, type ReactNode } from "react";

import StatPageHeader from "@/components/StatPageHeader";
import { StatDayTable, StatKpis, StatKpisPlaceholder, type SummaryRow } from "@/components/statistics/StatSeriesSummary";
import { withCanonicalGenerationColors } from "@/lib/generation-source-colors";
import MultiSeriesLineChart, {
  type MultiSeriesConfig,
} from "@/components/charts/MultiSeriesLineChart";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { statChartExportFilenameBase } from "@/lib/stat-chart-export";
import { useStatChartExportBridge } from "@/lib/use-stat-chart-export-bridge";
import type { RangePresetId } from "@/lib/time-range-filter";
import { useZone } from "@/lib/zone/zone-context";
import { formatZoneCode } from "@/lib/zone-labels";
import { sourceDefaultRange } from "@/lib/source-default-range";

type Props = {
  title?: string;
  href: string;
  /** Optional — sonst Lookup in i18n / `data-source-info`. */
  description?: string;
  series: MultiSeriesConfig[];
  leftAxisLabel?: string;
  rightAxisLabel?: string;
  heightPx?: number;
  defaultPresetId?: RangePresetId;
  chartControls?: ReactNode;
};

export default function StatBasicChartPage({
  title,
  href,
  description,
  series: seriesProp,
  leftAxisLabel,
  rightAxisLabel,
  heightPx = 380,
  defaultPresetId,
  chartControls,
}: Props) {
  const { locale } = useLocale();
  // Generation series always use the canonical PSR colours (docs/GENERATION_SOURCE_COLORS.md).
  const series = useMemo(() => withCanonicalGenerationColors(seriesProp), [seriesProp]);
  const { zone } = useZone();
  const t = useTranslations();
  const page = useMemo(() => localizedStatPage(href, locale, zone), [href, locale, zone]);
  const pageTitle = title ?? page.title;
  const left = leftAxisLabel ?? t("units.mw");
  const right = rightAxisLabel ?? left;
  const { exportHandle, onExportHandleChange } = useStatChartExportBridge();
  const exportFilenameBase = statChartExportFilenameBase(href, pageTitle);
  const pageDescription = description ?? page.description;
  const [visible, setVisible] = useState<{ rows: SummaryRow[]; startMs: number; endMs: number; nowMs: number } | null>(null);
  const onVisibleRows = useCallback((rows: SummaryRow[], startMs: number, endMs: number) => {
    setVisible({ rows, startMs, endMs, nowMs: Date.now() });
  }, []);

  return (
    <StatPageHeader
      title={pageTitle}
      href={href}
      description={pageDescription}
      analyticsSeries={series}
      exportHandle={exportHandle}
      subtitle={`${formatZoneCode(zone, locale)} · ${series.length === 1 || left === right ? left : `${left} / ${right}`}`}
      bottomMain={visible && visible.rows.length > 0 ? (
        <StatDayTable
          rows={visible.rows}
          startMs={visible.startMs}
          endMs={visible.endMs}
          series={series}
          leftUnit={left}
          rightUnit={right}
          nowMs={visible.nowMs}
        />
      ) : <div aria-hidden style={{ minHeight: 200 }} />}
    >
      {visible && visible.rows.length > 0
        ? <StatKpis rows={visible.rows} series={series} leftUnit={left} rightUnit={right} nowMs={visible.nowMs} />
        : <StatKpisPlaceholder series={series} />}
      <section className="pm-card pm-detail-chart" aria-label={t("statistics.chartHistory")}>
        <h2>{t("statistics.chartHistory")}</h2>
        {chartControls}
        <MultiSeriesLineChart
        embedded
        series={series}
        leftAxisLabel={left}
        rightAxisLabel={right}
        heightPx={heightPx}
        defaultPresetId={defaultPresetId ?? sourceDefaultRange(series.map((s) => s.path))}
        exportFilenameBase={exportFilenameBase}
        onExportHandleChange={onExportHandleChange}
        onVisibleRows={onVisibleRows}
      />
      </section>
    </StatPageHeader>
  );
}
