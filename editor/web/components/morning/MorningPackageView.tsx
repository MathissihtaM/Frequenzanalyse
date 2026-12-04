"use client";

import { localizeMorningMarkdown, localizeOperationalSourceLabel } from "@/lib/i18n/localize-operational-data";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import MarkdownBody from "@/components/morning/MarkdownBody";
import { stripMorningHeader } from "@/lib/morning/parse";
import type { MorningPackage } from "@/lib/morning/types";

type Props = {
  pkg: MorningPackage;
  dataSourceLabel: string;
  showBackLink?: boolean;
};

export default function MorningPackageView({
  pkg,
  dataSourceLabel,
  showBackLink = true,
}: Props) {
  const ops = useOperations();
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        {showBackLink ? (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/morgen"
              className="text-sm text-blue-600 hover:underline dark:text-blue-400"
            >{ops("copy_98481394fa80")}</Link>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">{localizeOperationalSourceLabel(dataSourceLabel)}</span>
          </div>
        ) : (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">{localizeOperationalSourceLabel(dataSourceLabel)}</p>
        )}
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
          {ops("morningTitle", { date: pkg.date })}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          <span className="font-medium">{ops("copy_279cd2d4d91b")}</span> {pkg.date}
          {pkg.stand ? (
            <>
              {" "}
              · <span className="font-medium">{ops("copy_1b839c2a2e52")}</span> {pkg.stand}
            </>
          ) : null}
        </p>
      </header>

      <article className="rounded-lg border border-neutral-200 bg-white p-4 md:p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <MarkdownBody markdown={localizeMorningMarkdown(stripMorningHeader(pkg.markdown))} />
      </article>
    </div>
  );
}
