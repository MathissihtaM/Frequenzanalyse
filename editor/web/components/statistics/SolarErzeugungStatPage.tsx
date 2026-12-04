"use client";

import StatPageHeader from "@/components/StatPageHeader";
import SolarGenerationChart from "@/components/solar/SolarGenerationChart";
import { localizedStatPage } from "@/lib/i18n/statistics-i18n";
import { useLocale } from "@/lib/i18n/locale-context";
import { useZone } from "@/lib/zone/zone-context";
import { useStatChartExportBridge } from "@/lib/use-stat-chart-export-bridge";

const PAGE_HREF = "/statistics/generation/solar";

export default function SolarErzeugungStatPage() {
  const { locale } = useLocale();
  const { zone } = useZone();
  const { exportHandle, onExportHandleChange } = useStatChartExportBridge();
  const page = localizedStatPage(PAGE_HREF, locale, zone);

  return (
    <StatPageHeader title={page.title} href={PAGE_HREF} description={page.description} exportHandle={exportHandle}>
      <SolarGenerationChart onExportHandleChange={onExportHandleChange} />
    </StatPageHeader>
  );
}
