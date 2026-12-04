"use client";
import { operationText } from "@/lib/i18n/operations";
import { useOperations } from "@/lib/i18n/use-operations";

import Link from "next/link";
import MorningPackageView from "@/components/morning/MorningPackageView";
import type { loadMorningIndex } from "@/lib/morning/load-morning-packages";

function dataSourceHint(source: string, dataDir: string): string {
  return operationText(source === "pipeline" ? "dataPipeline" : "dataFixturesMissing", { path: dataDir });
}

export default function MorningIndexView(props: ReturnType<typeof loadMorningIndex>) {
  const ops = useOperations();
  const { latest, archive, source, dataDir } = props;
  const dataSourceLabel =
    ops(source === "pipeline" ? "pipelineSource" : "fixtureSource", { path: dataDir });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 p-4 md:p-8">
      <header className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_19d3d880a722")}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{ops("copy_41be4c8f1a13")}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href="/coverage"
            className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          >{ops("copy_d12ca1fc3cb1")}</Link>
          <Link
            prefetch={false}
            href="/forecast/intraday"
            className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
          >{ops("copy_603315afd556")}</Link>
        </p>
        <p className="mt-1 text-xs text-neutral-500">{dataSourceHint(source, dataDir)}</p>
      </header>

      {!latest ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">{ops("copy_8ded991d5544")}{" "}
          <code className="text-xs">data/ops_internal/USER_MORNING_YYYY-MM-DD.md</code>{ops("copy_7d7bd2f4e9a3")}<code className="text-xs">web/fixtures/morning/</code>.
        </p>
      ) : (
        <MorningPackageView pkg={latest} dataSourceLabel={dataSourceLabel} showBackLink={false} />
      )}

      {archive.length > 0 ? (
        <section className="flex flex-col gap-3 border-t border-neutral-200 pt-6 dark:border-neutral-800">
          <h2 className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_5c629f3b01b9")}{archive.length}{ops("copy_148c914bb123")}</h2>
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {archive.map((row) => (
              <li
                key={row.date}
                className="flex flex-col gap-0.5 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:bg-neutral-950"
              >
                <Link
                  href={`/morgen/${row.date}`}
                  prefetch={false}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {row.date}
                </Link>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {row.stand ? ops("updatedAt", { date: row.stand }) : ops("morningTitle", { date: row.date })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
