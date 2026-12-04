"use client";

import { localizeOperationalSourceLabel } from "@/lib/i18n/localize-operational-data";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import DualSkillMetric from "@/components/scorecard/DualSkillMetric";
import IntradayCompareSection from "@/components/scorecard/IntradayCompareSection";
import ScorecardRollingChart from "@/components/scorecard/ScorecardRollingChart";
import {
  actualsStatusLabel,
  actualsStatusTone,
  formatMw,
  formatPctPlain,
  formatSkillPct,
  techLabel,
  trafficLightFallback,
} from "@/lib/scorecard/format";
import type { IntradaySeries } from "@/lib/scorecard/load-intraday-series";
import type { DailyScorecard } from "@/lib/scorecard/types";

type Props = {
  card: DailyScorecard;
  rollingSeries: { date: string; zonalAsOfPct: number | null }[];
  intradayNational: IntradaySeries;
  intradayByCell: Record<string, IntradaySeries>;
  dataSourceLabel: string;
};

export default function ScorecardDetailView({
  card,
  rollingSeries,
  intradayNational,
  intradayByCell,
  dataSourceLabel,
}: Props) {
  const ops = useOperations();
  const light = card.trafficLight ?? trafficLightFallback(card.zonalAsOfPct, card.actualsStatus);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/scorecard"
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >{ops("copy_fd24b796b879")}</Link>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{localizeOperationalSourceLabel(dataSourceLabel)}</span>
        </div>
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_86c5f23f82c2")}{card.targetDate}
          </h1>
          <span className="text-2xl" aria-hidden>
            {light}
          </span>
        </div>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_4be69e9fe945")}{" "}
          <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">zonal_asof_pct</code>
          {card.zonalMeanSkillPct !== null ? (
            <>
              {" "}
              +{" "}
              <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">
                zonal_mean_skill_pct
              </code>
            </>
          ) : null}
          {card.forecastSource ? ops("sourceSuffix", { source: card.forecastSource }) : null}
        </p>
        <p className={`text-sm font-medium ${actualsStatusTone(card.actualsStatus)}`}>
          {actualsStatusLabel(card.actualsStatus)}
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <DualSkillMetric
          zonalAsOfPct={card.zonalAsOfPct}
          zonalMeanSkillPct={card.zonalMeanSkillPct}
        />
        <StatCard label={ops("copy_6ae3b50982e7")} value={formatMw(card.national.maeModelMw)} />
        <StatCard label={ops("copy_ff4adcf83c3b")} value={formatMw(card.national.maeDaMw)} />
        <StatCard label={ops("copy_18f6cb4350ef")} value={formatSkillPct(card.national.skillPct)} />
      </section>

      <IntradayCompareSection national={intradayNational} byCell={intradayByCell} />

      {card.rolling7d ? (
        <section className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="mb-2 text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_e058e1e7cdd4")}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-neutral-500">{ops("copy_5947073bcdbb")}</dt>
              <dd className="font-medium tabular-nums">
                {formatSkillPct(card.rolling7d.nationalZonalAsOfPct)}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">{ops("copy_9e88339fe869")}</dt>
              <dd className="font-medium tabular-nums">
                {card.rolling7d.nDaysAvailable ?? "—"} / {card.rolling7d.windowDays ?? 7}
              </dd>
            </div>
            {card.rolling7d.weakestCellKey ? (
              <div className="sm:col-span-2">
                <dt className="text-neutral-500">{ops("copy_f748e5d91349")}</dt>
                <dd className="font-medium">
                  {card.rolling7d.weakestCellKey}{" "}
                  <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
                    ({formatSkillPct(card.rolling7d.weakestCellMeanSkillPct)})
                  </span>
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      ) : null}

      <ScorecardRollingChart series={rollingSeries} />

      <section className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2 font-medium">{ops("copy_7b3497a09659")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_d0da7ab8bc92")}</th>
              <th className="px-3 py-2 font-medium">{ops("copy_6ca2201ae106")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_d9cf8b745e5c")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_6a885ea3a468")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_b6d03cdc4b7b")}</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_6df1bb18a59a")}</th>
              <th className="px-3 py-2 font-medium text-right">P10–P90</th>
              <th className="px-3 py-2 font-medium text-right">{ops("copy_1b16b1df538b")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {card.cells.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-neutral-500">{ops("copy_6df42a0c688b")}</td>
              </tr>
            ) : (
              card.cells.map((cell) => (
                <tr key={cell.cellKey} className="bg-white dark:bg-neutral-950">
                  <td className="px-3 py-2 font-mono text-xs">{cell.cellKey}</td>
                  <td className="px-3 py-2">{techLabel(cell.tech)}</td>
                  <td className="px-3 py-2">{cell.tso}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPctPlain(cell.capWeightPct)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMw(cell.mae)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMw(cell.maeDa)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {cell.skillPct === null ? (
                      <span className="text-neutral-400">{ops("copy_62a2fed3d6e0")}</span>
                    ) : (
                      formatSkillPct(cell.skillPct)
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPctPlain(cell.p10P90CoveragePct)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{cell.n ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {card.generatedAtUtc ? (
        <p className="text-xs text-neutral-500">{ops("copy_b205d1dd0a72")}{card.generatedAtUtc}
          {card.schemaVersion ? ops("briefingSchema", { version: card.schemaVersion }) : null}
        </p>
      ) : null}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <dt className="text-xs text-neutral-500 dark:text-neutral-400">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
        {value}
      </dd>
    </div>
  );
}
