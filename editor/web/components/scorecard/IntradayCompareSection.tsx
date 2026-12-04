"use client";
import { useOperations } from "@/lib/i18n/use-operations";

import { useMemo, useState } from "react";

import IntradayCompareChart from "@/components/scorecard/IntradayCompareChart";
import type { IntradaySeries } from "@/lib/scorecard/load-intraday-series";

type Props = {
  national: IntradaySeries;
  byCell: Record<string, IntradaySeries>;
};

export default function IntradayCompareSection({ national, byCell }: Props) {
  const ops = useOperations();
  const [cellKey, setCellKey] = useState<string>("");

  const series = useMemo(() => {
    if (!cellKey) return national;
    return byCell[cellKey] ?? national;
  }, [cellKey, national, byCell]);

  const title = cellKey ? ops("intradayCellTitle", { cell: cellKey }) : ops("intradayNationalTitle");

  return (
    <section className="flex flex-col gap-3">
      {national.cellOptions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="intraday-cell" className="text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_7b3497a09659")}</label>
          <select
            id="intraday-cell"
            value={cellKey}
            onChange={(e) => setCellKey(e.target.value)}
            className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-950"
          >
            <option value="">{ops("copy_1705efd3ad9e")}</option>
            {national.cellOptions.map((opt) => (
              <option key={opt.cellKey} value={opt.cellKey}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <IntradayCompareChart series={series} title={title} />
    </section>
  );
}
