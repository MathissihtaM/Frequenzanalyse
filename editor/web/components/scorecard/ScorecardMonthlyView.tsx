"use client";

import { localizeOperationalSourceLabel } from "@/lib/i18n/localize-operational-data";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import DualSkillMetric from "@/components/scorecard/DualSkillMetric";
import { formatScorecardMonthLabel } from "@/lib/scorecard/group-by-month";
import { formatSkillPct } from "@/lib/scorecard/format";
import { gateCTooltip } from "@/lib/scorecard/normalize-monthly";
import type { MonthlySummary, MonthlySummaryEntry } from "@/lib/scorecard/monthly-types";

type Props = {
  summary: MonthlySummary;
  dataSourceLabel: string;
};

function GateCBadge({ entry }: { entry: MonthlySummaryEntry }) {
  const ops = useOperations();
  const tooltip = gateCTooltip(entry);
  if (entry.gateCPass) {
    return (
      <span
        className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
        title={tooltip}
      >{ops("copy_2f9acb02faa1")}</span>
    );
  }
  return (
    <span
      className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800 dark:bg-red-950 dark:text-red-300"
      title={tooltip}
    >{ops("copy_425305e25df9")}</span>
  );
}

function DayLink({ day }: { day: MonthlySummaryEntry["bestDay"] }) {
  if (!day.date) return <span className="text-neutral-400">—</span>;
  return (
    <Link
      href={`/scorecard/${day.date}`}
      prefetch={false}
      className="text-blue-600 hover:underline dark:text-blue-400"
      title={day.zonalAsOfPct !== null ? formatSkillPct(day.zonalAsOfPct) : undefined}
    >
      {day.date}
    </Link>
  );
}

export default function ScorecardMonthlyView({ summary, dataSourceLabel }: Props) {
  const ops = useOperations();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/scorecard"
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >{ops("copy_cd6d61a01b0e")}</Link>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{localizeOperationalSourceLabel(dataSourceLabel)}</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_e222bbe13e5e")}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_7df25a4f0f7a")}</p>
        {summary.dateRange.min && summary.dateRange.max ? (
          <p className="mt-1 text-xs text-neutral-500">{ops("copy_41f308a613b3")}{summary.dateRange.min} … {summary.dateRange.max}
            {summary.totalScorecards !== null ? ops("dailyScorecardCount", { count: summary.totalScorecards }) : null}
          </p>
        ) : null}
      </header>

      <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2 font-medium">{ops("copy_2933070469a2")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_6770c319ff7b")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_f38fcf4cf377")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_0745922c86b9")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_755422b5d375")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_b8e800cb95f4")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_c986aa550859")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {summary.months.map((row) => {
              const rowTone = !row.gateCPass
                ? "bg-red-50/60 dark:bg-red-950/20"
                : row.isIncomplete
                  ? "bg-amber-50/40 dark:bg-amber-950/10"
                  : "bg-white dark:bg-neutral-950";

              return (
                <tr
                  key={row.month}
                  className={`${rowTone} hover:bg-neutral-50 dark:hover:bg-neutral-900`}
                >
                  <td className="px-3 py-2">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-neutral-900 dark:text-neutral-100">
                        {formatScorecardMonthLabel(row.month)}
                      </span>
                      <span className="text-xs text-neutral-500">{row.month}</span>
                      <div className="flex flex-wrap gap-1">
                        {row.isIncomplete ? (
                          <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800 dark:bg-amber-950 dark:text-amber-300">{ops("copy_ab9a27f8307d")}</span>
                        ) : null}
                        {row.isHistoricalReplay ? (
                          <span
                            className="inline-flex rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                            title={ops("copy_9de1fbf7044b")}
                          >
                            historical_replay
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.nScored}
                    {row.isIncomplete ? (
                      <span className="text-xs text-neutral-500"> / {row.nDays}</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatSkillPct(row.meanNationalSkillPct)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <DualSkillMetric
                      zonalAsOfPct={row.meanZonalAsOfPct}
                      zonalMeanSkillPct={row.meanZonalMeanPct}
                      variant="compact"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <DayLink day={row.bestDay} />
                  </td>
                  <td className="px-3 py-2">
                    <DayLink day={row.worstDay} />
                  </td>
                  <td className="px-3 py-2">
                    <GateCBadge entry={row} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <footer className="text-xs text-neutral-500 dark:text-neutral-400">
        <p>{ops("copy_6904b175e903")}{" "}
          <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">historical_replay</code>{ops("copy_b4289b21f6b4")}</p>
      </footer>
    </div>
  );
}
