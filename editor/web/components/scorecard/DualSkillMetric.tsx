"use client";

import { useOperations } from "@/lib/i18n/use-operations";
import { formatSkillPct } from "@/lib/scorecard/format";


type Props = {
  zonalAsOfPct: number | null;
  zonalMeanSkillPct: number | null;
  /** compact = list row; detail = stat card header */
  variant?: "compact" | "detail";
};

export default function DualSkillMetric({
  zonalAsOfPct,
  zonalMeanSkillPct,
  variant = "detail",
}: Props) {
  const ops = useOperations();
  const METRIC_LEGEND = ops("copy_6fdd2b89156a");
  const showMean = zonalMeanSkillPct !== null;

  if (variant === "compact") {
    return (
      <div className="flex flex-col items-end gap-0.5" title={showMean ? METRIC_LEGEND : undefined}>
        <span className="tabular-nums font-medium">
          {zonalAsOfPct === null ? (
            <span className="font-normal text-neutral-400">{ops("copy_62a2fed3d6e0")}</span>
          ) : (
            formatSkillPct(zonalAsOfPct)
          )}
        </span>
        {showMean ? (
          <span className="text-xs tabular-nums text-neutral-500 dark:text-neutral-400">{ops("copy_c0c852778a73")}{formatSkillPct(zonalMeanSkillPct)}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <dt className="text-xs text-neutral-500 dark:text-neutral-400">{ops("copy_85a482cfd016")}</dt>
        {showMean ? (
          <dt
            className="text-xs text-neutral-400 dark:text-neutral-500"
            title={METRIC_LEGEND}
          >{ops("copy_298dcf100fcc")}</dt>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <dd className="text-lg font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
          {formatSkillPct(zonalAsOfPct)}
        </dd>
        {showMean ? (
          <dd
            className="text-sm tabular-nums text-neutral-600 dark:text-neutral-400"
            title={METRIC_LEGEND}
          >
            {formatSkillPct(zonalMeanSkillPct)}
          </dd>
        ) : null}
      </div>
      {showMean ? (
        <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400" title={METRIC_LEGEND}>
          {METRIC_LEGEND}
        </p>
      ) : null}
    </div>
  );
}

