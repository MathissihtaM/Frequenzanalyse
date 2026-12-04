"use client";
import "@/lib/i18n/ns/statisticsPages";
import "@/lib/i18n/ns/statistics";

import { useMemo, useState } from "react";
import StatBasicChartPage from "@/components/statistics/StatBasicChartPage";
import type { MultiSeriesConfig } from "@/components/charts/MultiSeriesLineChart";
import { useTranslations } from "@/lib/i18n/locale-context";

export default function DayAheadPricePage({ initialUnit = "€/MWh" }: { initialUnit?: "€/MWh" | "ct/kWh" }) {
  const t = useTranslations();
  const [unit, setUnit] = useState(initialUnit);
  const series = useMemo<MultiSeriesConfig[]>(() => [{
    path: "market/prices/day_ahead.json", dataKey: "price",
    label: t("statisticsPages.marketDayAheadPrice.series.dayAhead"), color: "#dc2626", yAxisId: "left",
  }], [t]);

  return <StatBasicChartPage
    key={unit}
    title={t("statisticsPages.marketDayAheadPrice.title")}
    href="/statistics/market/day-ahead-price"
    series={series}
    leftAxisLabel={unit}
    chartControls={<fieldset className="pm-price-units">
      <legend>{t("statistics.priceUnit")}</legend>
      {(["€/MWh", "ct/kWh"] as const).map((value) => <label key={value}>
        <input type="radio" name="spot-price-unit" value={value} checked={unit === value} onChange={() => setUnit(value)} />
        <span>{value}</span>
      </label>)}
    </fieldset>}
  />;
}
