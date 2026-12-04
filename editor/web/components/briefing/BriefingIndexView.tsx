"use client";
import { operationText } from "@/lib/i18n/operations";
import { localizeBriefingSummary } from "@/lib/i18n/localize-operational-data";
import { useOperations } from "@/lib/i18n/use-operations";

import Link from "next/link";
import type { loadBriefingList } from "@/lib/briefing/load-briefings";

function dataSourceHint(source: string, dataDir: string): string {
  return operationText(source === "pipeline" ? "dataPipelineBriefings" : "dataFixturesMissing", { path: dataDir });
}

export default function BriefingIndexView(props: ReturnType<typeof loadBriefingList>) {
  const ops = useOperations();
  const { entries, source, dataDir } = props;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_03acc39851ee")}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_1e27e91175be")}</p>
        <p className="mt-3">
          <Link
            href="/morgen"
            className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          >{ops("copy_63aba4b391d1")}</Link>
        </p>
        <p className="mt-1 text-xs text-neutral-500">{dataSourceHint(source, dataDir)}</p>
      </header>

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_f7bfe60f4e92")}{" "}
          <code className="text-xs">evaluation/runs/EXP-CELL-BESTOF/briefings/YYYY-MM-DD.json</code>{" "}{ops("copy_44a075829e5d")}<code className="text-xs">web/fixtures/briefings/</code>.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-50 text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
              <tr>
                <th className="px-3 py-2 font-medium">{ops("copy_9135882d323c")}</th>
                <th className="px-3 py-2 font-medium">{ops("copy_85abd7fdb6fb")}</th>
                <th className="px-3 py-2 font-medium">{ops("copy_de6f1c1dbf95")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {entries.map((row) => (
                <tr
                  key={row.date}
                  className="bg-white hover:bg-neutral-50 dark:bg-neutral-950 dark:hover:bg-neutral-900"
                >
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Link
                      href={`/briefings/${row.date}`}
                      prefetch={false}
                      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {row.date}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-lg" aria-hidden>
                    {row.trafficLight ?? "⚪"}
                  </td>
                  <td className="px-3 py-2 text-neutral-700 dark:text-neutral-300">
                    {localizeBriefingSummary(row.ampelLine)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
