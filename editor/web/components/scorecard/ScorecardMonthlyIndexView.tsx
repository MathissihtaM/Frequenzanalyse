"use client";
import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";

import Link from "next/link";
import ScorecardMonthlyView from "@/components/scorecard/ScorecardMonthlyView";
import type { loadMonthlySummary } from "@/lib/scorecard/load-monthly-summary";

function dataSourceHint(source: string, dataDir: string): string {
  return operationText(source === "pipeline" ? "dataPipeline" : "dataFixturesMissing", { path: dataDir });
}

export default function ScorecardMonthlyIndexView({ summary, source, dataDir }: ReturnType<typeof loadMonthlySummary>) {
  const ops = useOperations();

  if (!summary) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-8">
        <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <Link
            href="/scorecard"
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >{ops("copy_cd6d61a01b0e")}</Link>
          <h1 className="mt-2 text-2xl font-semibold">{ops("copy_e222bbe13e5e")}</h1>
        </header>
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_d54fa589f98d")}{" "}
          <code className="text-xs">…/scorecards/MONTHLY_SUMMARY.json</code>{ops("copy_64b89b4f84ff")}{" "}
          <code className="text-xs">web/fixtures/scorecards/MONTHLY_SUMMARY.json</code>.
        </p>
      </div>
    );
  }

  return (
    <ScorecardMonthlyView
      summary={summary}
      dataSourceLabel={dataSourceHint(source, dataDir)}
    />
  );
}
