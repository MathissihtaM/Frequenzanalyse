"use client";

import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import CoverageChart from "@/components/coverage/CoverageChart";
import {
  cellCoverageAlertLevel,
  coverageAlertLevel,
  coverageTrafficLight,
} from "@/lib/coverage/alert";
import { BACKTEST_REFERENCE_PCT, COVERAGE_ROLL_DAYS } from "@/lib/coverage/constants";
import {
  cellKeyLabel,
  coverageAlertLabel,
  coverageAlertTone,
  coverageRuleLabel,
  formatCoveragePct,
} from "@/lib/coverage/format";
import type { CoverageDashboardData, CoverageDataSource } from "@/lib/coverage/types";

type Props = {
  dashboard: CoverageDashboardData;
  source: CoverageDataSource;
  dataPath: string;
};

function dataSourceHint(source: string, dataPath: string): string {
  return operationText(source === "pipeline" ? "dataPipeline" : "dataFixturesMissing", { path: dataPath });
}

export default function CoverageDashboardView({ dashboard, source, dataPath }: Props) {
  const ops = useOperations();
  const { latest, pooledRoll3d, cellRoll3d, latestAlert, alertHistory, cellKeys, records } =
    dashboard;

  const latestPoolLevel = coverageAlertLevel(pooledRoll3d?.coveragePct ?? null);
  const warmup = (pooledRoll3d?.nDaysAvailable ?? 0) < COVERAGE_ROLL_DAYS;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 p-4 md:p-8">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/scorecard"
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >{ops("copy_67c3a1c197da")}</Link>
          <Link
            href="/morgen"
            className="text-sm text-neutral-600 hover:underline dark:text-neutral-400"
          >{ops("copy_19d3d880a722")}</Link>
        </div>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_111250b533f2")}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_7061e5432a59")}</p>
        <p className="mt-1 text-xs text-neutral-500">{dataSourceHint(source, dataPath)}</p>
      </header>

      {!latest ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_ea9100a347ee")}{" "}
          <code className="text-xs">…/live_e2e/coverage_daily.jsonl</code>{ops("copy_7605c86a58c1")}{" "}
          <code className="text-xs">web/fixtures/coverage/</code>.
        </p>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label={ops("dailyCoverage", { date: latest.deliveryDate })}
              value={formatCoveragePct(latest.coveragePct)}
              sub={ops("scorableHours", { count: `${latest.nInside}/${latest.nScorable}` })}
            />
            <MetricCard
              label={ops("copy_c9e3eb2cb582")}
              value={
                warmup
                  ? ops("warmup")
                  : formatCoveragePct(pooledRoll3d?.coveragePct ?? null)
              }
              sub={
                warmup
                  ? ops("lessThanDays", { count: COVERAGE_ROLL_DAYS })
                  : pooledRoll3d
                    ? `${pooledRoll3d.nInside}/${pooledRoll3d.nScorable} · ${pooledRoll3d.deliveryDates.join(", ")}`
                    : "—"
              }
              light={warmup ? "⚪" : coverageTrafficLight(latestPoolLevel)}
            />
            <MetricCard
              label={ops("copy_e96bfbd58d48")}
              value={warmup ? "—" : coverageAlertLabel(latestPoolLevel)}
              valueClass={warmup ? undefined : coverageAlertTone(latestPoolLevel)}
              sub={
                latestAlert
                  ? coverageRuleLabel(latestAlert.rule)
                  : warmup
                    ? ops("alertNotEvaluated")
                    : ops("noAlert")
              }
              light={warmup ? "⚪" : coverageTrafficLight(latestAlert?.level ?? latestPoolLevel)}
            />
            <MetricCard
              label={ops("copy_666e41719beb")}
              value={formatCoveragePct(BACKTEST_REFERENCE_PCT)}
              sub={ops("copy_9240564ab23b")}
              badge
            />
          </section>

          <CoverageChart records={records} />

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_f37c922b3ef5")}{cellKeys.length}) — {latest.deliveryDate}
            </h2>
            <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-neutral-50/80 text-neutral-600 dark:bg-neutral-900/80 dark:text-neutral-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">{ops("copy_7b3497a09659")}</th>
                    <th className="px-3 py-2 font-medium">{ops("copy_85abd7fdb6fb")}</th>
                    <th className="px-3 py-2 font-medium text-right">{ops("copy_1503916a2ab2")}</th>
                    <th className="px-3 py-2 font-medium text-right">{ops("copy_4ddcbd6da5e4")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {cellKeys.map((cellKey) => {
                    const day = latest.cells?.[cellKey];
                    const roll = cellRoll3d[cellKey];
                    const dayPct = day?.coveragePct ?? null;
                    const rollPct = roll?.roll3dCoveragePct ?? null;
                    const level = warmup ? null : cellCoverageAlertLevel(rollPct);
                    return (
                      <tr
                        key={cellKey}
                        className="bg-white hover:bg-neutral-50 dark:bg-neutral-950 dark:hover:bg-neutral-900"
                      >
                        <td className="px-3 py-2 font-medium text-neutral-900 dark:text-neutral-100">
                          {cellKeyLabel(cellKey)}
                        </td>
                        <td className="px-3 py-2 text-lg" aria-hidden>
                          {warmup ? "⚪" : coverageTrafficLight(level)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatCoveragePct(dayPct)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {warmup ? "—" : formatCoveragePct(rollPct)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{ops("copy_f45e5c7e12c6")}</p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_78e80b3e32b5")}</h2>
            {alertHistory.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-300 p-4 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_add8736251b5")}{COVERAGE_ROLL_DAYS}{ops("copy_1683f8efb0fc")}</p>
            ) : (
              <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                {alertHistory.map((alert) => (
                  <li
                    key={alert.asofDate}
                    className="flex flex-col gap-1 bg-white px-3 py-2.5 sm:flex-row sm:items-start sm:justify-between dark:bg-neutral-950"
                  >
                    <div className="flex items-center gap-2">
                      <span aria-hidden>{coverageTrafficLight(alert.level)}</span>
                      <span className="font-medium tabular-nums text-neutral-900 dark:text-neutral-100">
                        {alert.asofDate}
                      </span>
                      <span className={`text-sm ${coverageAlertTone(alert.level)}`}>
                        {coverageAlertLabel(alert.level)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 text-xs text-neutral-600 sm:text-right dark:text-neutral-400">
                      <span>{ops("copy_eca222333969")}{formatCoveragePct(alert.roll3dCoveragePct)} ·{" "}
                        {coverageRuleLabel(alert.rule)}
                      </span>
                      {alert.cellBreaches.length > 0 ? (
                        <span>{ops("copy_534525e588bc")}{" "}
                          {alert.cellBreaches
                            .slice(0, 4)
                            .map((b) => `${cellKeyLabel(b.cell)} ${formatCoveragePct(b.roll3dPct)}`)
                            .join(" · ")}
                          {alert.cellBreaches.length > 4
                            ? ` (+${alert.cellBreaches.length - 4})`
                            : ""}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  light,
  valueClass,
  badge,
}: {
  label: string;
  value: string;
  sub?: string;
  light?: string;
  valueClass?: string;
  badge?: boolean;
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <div className="mt-1 flex items-center gap-2">
        {light ? <span className="text-xl" aria-hidden>{light}</span> : null}
        <p
          className={`text-xl font-semibold tabular-nums ${
            valueClass ?? "text-neutral-900 dark:text-neutral-100"
          } ${badge ? "inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : ""}`}
        >
          {value}
        </p>
      </div>
      {sub ? (
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{sub}</p>
      ) : null}
    </div>
  );
}
