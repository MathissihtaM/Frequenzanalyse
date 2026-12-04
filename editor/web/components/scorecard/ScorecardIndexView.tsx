"use client";

import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import DualSkillMetric from "@/components/scorecard/DualSkillMetric";
import {
  actualsStatusLabel,
  actualsStatusTone,
  formatSkillPct,
  trafficLightFallback,
} from "@/lib/scorecard/format";
import {
  formatScorecardMonthLabel,
  groupScorecardEntriesByMonth,
  type ScorecardMonthGroup,
} from "@/lib/scorecard/group-by-month";
import type { MonthlySummaryEntry } from "@/lib/scorecard/monthly-types";
import type { ScorecardDataSource, ScorecardListEntry } from "@/lib/scorecard/types";

type Props = {
  entries: ScorecardListEntry[];
  monthlyByMonth: Map<string, MonthlySummaryEntry>;
  source: ScorecardDataSource;
  dataDir: string;
};

function dataSourceHint(source: string, dataDir: string): string {
  return operationText(source === "pipeline" ? "dataPipelineScorecards" : "dataFixturesMissing", { path: dataDir });
}

function MonthSummaryHint({ row }: { row: MonthlySummaryEntry | undefined }) {
  const ops = useOperations();
  if (!row) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
      <span>{ops("copy_b89a7931e397")}{formatSkillPct(row.meanNationalSkillPct)}</span>
      <span>{ops("copy_9e0cd689f0c1")}{formatSkillPct(row.meanZonalAsOfPct)}</span>
      {row.meanZonalMeanPct !== null ? (
        <span className="text-neutral-500">{ops("copy_c0c852778a73")}{formatSkillPct(row.meanZonalMeanPct)}</span>
      ) : null}
    </span>
  );
}

function ScorecardRow({ row }: { row: ScorecardListEntry }) {
  const light =
    row.trafficLight ?? trafficLightFallback(row.zonalAsOfPct, row.actualsStatus);

  return (
    <tr className="bg-white hover:bg-neutral-50 dark:bg-neutral-950 dark:hover:bg-neutral-900">
      <td className="px-3 py-2">
        <Link
          href={`/scorecard/${row.date}`}
          prefetch={false}
          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          {row.date}
        </Link>
      </td>
      <td className="px-3 py-2 text-lg" aria-hidden>
        {light}
      </td>
      <td className="px-3 py-2 text-right">
        <DualSkillMetric
          zonalAsOfPct={row.zonalAsOfPct}
          zonalMeanSkillPct={row.zonalMeanSkillPct}
          variant="compact"
        />
      </td>
      <td className={`px-3 py-2 ${actualsStatusTone(row.actualsStatus)}`}>
        {actualsStatusLabel(row.actualsStatus)}
      </td>
      <td className="px-3 py-2 text-neutral-600 dark:text-neutral-400">
        {row.forecastSource ?? "—"}
      </td>
    </tr>
  );
}

function MonthGroupSection({
  group,
  monthlyRow,
  defaultOpen,
}: {
  group: ScorecardMonthGroup;
  monthlyRow: MonthlySummaryEntry | undefined;
  defaultOpen: boolean;
}) {
  const ops = useOperations();
  return (
    <details
      open={defaultOpen}
      className="group/month rounded-lg border border-neutral-200 dark:border-neutral-800"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 bg-neutral-50 px-3 py-2.5 text-sm marker:content-none dark:bg-neutral-900 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <span className="font-medium text-neutral-900 dark:text-neutral-100">
            {formatScorecardMonthLabel(group.month)}
          </span>
          <span className="text-xs text-neutral-500 tabular-nums">
            {group.entries.length}{ops("copy_deb5d9673dfd")}{group.month}
          </span>
        </div>
        <div className="hidden sm:block">
          <MonthSummaryHint row={monthlyRow} />
        </div>
        <span
          className="ml-auto text-xs text-neutral-500 transition-transform group-open/month:rotate-180"
          aria-hidden
        >
          ▾
        </span>
      </summary>
      <div className="sm:hidden border-t border-neutral-100 px-3 py-2 dark:border-neutral-800">
        <MonthSummaryHint row={monthlyRow} />
      </div>
      <div className="overflow-x-auto border-t border-neutral-100 dark:border-neutral-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-neutral-50/80 text-neutral-600 dark:bg-neutral-900/80 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2 font-medium">{ops("copy_9135882d323c")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_85abd7fdb6fb")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_f0e4660b1fe7")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_8a8c52494d5c")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_0378894a522e")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {group.entries.map((row) => (
              <ScorecardRow key={row.date} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function ScorecardIndexView({
  entries,
  monthlyByMonth,
  source,
  dataDir,
}: Props) {
  const ops = useOperations();
  const groups = groupScorecardEntriesByMonth(entries);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_d5153bcacebc")}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_521aab959001")}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href="/scorecard/monate"
            className="inline-flex items-center rounded-md border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-sm font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >{ops("copy_c923e816d354")}</Link>
          <Link
            href="/morgen"
            className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          >{ops("copy_63aba4b391d1")}</Link>
          <Link
            href="/coverage"
            className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          >{ops("copy_d12ca1fc3cb1")}</Link>
        </p>
        <p className="mt-2 text-xs text-neutral-500">{dataSourceHint(source, dataDir)}</p>
        {entries.length > 0 ? (
          <p className="mt-1 text-xs text-neutral-500">
            {entries.length}{ops("copy_c85ffdc96933")}{groups.length}{ops("copy_7e5ae92a5a35")}</p>
        ) : null}
      </header>

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_2d2294454d0d")}{" "}
          <code className="text-xs">evaluation/runs/EXP-CELL-BESTOF/scorecards/YYYY-MM-DD.json</code>{" "}{ops("copy_44a075829e5d")}<code className="text-xs">web/fixtures/scorecards/</code>.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((group, index) => (
            <MonthGroupSection
              key={group.month}
              group={group}
              monthlyRow={monthlyByMonth.get(group.month)}
              defaultOpen={index === 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}
