"use client";

import { localizeBriefingSummary, localizeMorningMarkdown, localizeOperationalSourceLabel } from "@/lib/i18n/localize-operational-data";
import { useOperations } from "@/lib/i18n/use-operations";
import Link from "next/link";

import DualSkillMetric from "@/components/scorecard/DualSkillMetric";
import {
  briefingStatusLabel,
  briefingStatusTone,
  formatCellExtreme,
  formatGwh,
  formatHourUtc,
  formatMw,
  formatSkillPct,
} from "@/lib/briefing/format";
import type { MorningBriefing } from "@/lib/briefing/types";

type Props = {
  briefing: MorningBriefing;
  dataSourceLabel: string;
};

export default function BriefingDetailView({ briefing, dataSourceLabel }: Props) {
  const ops = useOperations();
  const { gestern, heute, ampel } = briefing;
  const light = ampel.trafficLight ?? "⚪";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/briefings"
            className="text-sm text-blue-600 hover:underline dark:text-blue-400"
          >{ops("copy_20c36f429a2b")}</Link>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{localizeOperationalSourceLabel(dataSourceLabel)}</span>
        </div>
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">{ops("copy_268f40af62e0")}{briefing.targetDate}
          </h1>
          <span className="text-2xl" aria-hidden>
            {light}
          </span>
        </div>
        {ampel.line ? (
          <p className="text-base font-medium text-neutral-800 dark:text-neutral-200">{localizeBriefingSummary(ampel.line)}</p>
        ) : null}
      </header>

      <section className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="mb-3 text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_caa9da780fd6")}</h2>
        {!gestern.available ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            <strong>{gestern.date}</strong>{ops("copy_f1824fdc42d6")}{gestern.message ? ` (${localizeMorningMarkdown(gestern.message)})` : null}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline gap-2 text-sm">
              <span className="font-medium">{gestern.date}</span>
              <span className={briefingStatusTone(gestern.status)}>
                {briefingStatusLabel(gestern.status)}
              </span>
              {gestern.trafficLight ? (
                <span className="text-lg" aria-hidden>
                  {gestern.trafficLight}
                </span>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <DualSkillMetric
                zonalAsOfPct={gestern.zonalAsOfPct ?? null}
                zonalMeanSkillPct={gestern.zonalMeanSkillPct ?? null}
              />
              {gestern.national ? (
                <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-950">
                  <dt className="text-xs text-neutral-500">{ops("copy_96533ab91dfa")}</dt>
                  <dd className="mt-1 text-sm tabular-nums">
                    {formatMw(gestern.national.maeModelMw)}{ops("copy_a54009bc5003")}{" "}
                    {formatMw(gestern.national.maeDaMw)}{ops("copy_ccdae97a8cc7")}</dd>
                  {gestern.national.skillPct !== null ? (
                    <dd className="mt-1 text-sm tabular-nums">{ops("copy_604d42599e60")}{formatSkillPct(gestern.national.skillPct)}
                      {gestern.national.nHours !== null
                        ? ops("evaluatedHours", { count: gestern.national.nHours })
                        : null}
                    </dd>
                  ) : null}
                </div>
              ) : null}
            </div>

            {(gestern.topCells.length > 0 || gestern.flopCells.length > 0) && (
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                {gestern.topCells.length > 0 ? (
                  <div>
                    <dt className="text-neutral-500">{ops("copy_d5cdfcf7ff75")}</dt>
                    <dd className="font-medium">
                      {gestern.topCells
                        .map((c) => formatCellExtreme(c.cellKey, c.skillPct))
                        .join(", ")}
                    </dd>
                  </div>
                ) : null}
                {gestern.flopCells.length > 0 ? (
                  <div>
                    <dt className="text-neutral-500">{ops("copy_256aebde125d")}</dt>
                    <dd className="font-medium">
                      {gestern.flopCells
                        .map((c) => formatCellExtreme(c.cellKey, c.skillPct))
                        .join(", ")}
                    </dd>
                  </div>
                ) : null}
              </dl>
            )}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="mb-3 text-sm font-medium text-neutral-800 dark:text-neutral-200">{ops("copy_46ea2fff7a5b")}</h2>
        {!heute.available ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            <strong>{heute.date}</strong>{ops("copy_f1824fdc42d6")}{heute.message ? ` (${localizeMorningMarkdown(heute.message)})` : null}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              <span className="font-medium">{heute.date}</span>{ops("copy_2b610fac60e9")}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {heute.p50Gwh !== null && heute.p50Gwh !== undefined ? (
                <div>
                  <dt className="text-neutral-500">P50 Σ</dt>
                  <dd className="font-semibold tabular-nums">{formatGwh(heute.p50Gwh)}</dd>
                </div>
              ) : null}
              {heute.peakP50Mw !== null && heute.peakHourUtc !== null ? (
                <div>
                  <dt className="text-neutral-500">{ops("copy_a57feec7a920")}</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatMw(heute.peakP50Mw)} ({formatHourUtc(heute.peakHourUtc)})
                  </dd>
                  {heute.peakP10Mw !== null && heute.peakP90Mw !== null ? (
                    <dd className="text-xs tabular-nums text-neutral-600 dark:text-neutral-400">{ops("copy_0d20dfd7c12b")}{formatMw(heute.peakP10Mw)}–{formatMw(heute.peakP90Mw)}
                      {heute.peakBandMw !== null ? ` (Δ ${formatMw(heute.peakBandMw)})` : null}
                    </dd>
                  ) : null}
                </div>
              ) : null}
              {heute.deltaVsDaPct !== null && heute.deltaVsDaPct !== undefined ? (
                <div>
                  <dt className="text-neutral-500">{ops("copy_5134776039af")}</dt>
                  <dd className="font-semibold tabular-nums">{formatSkillPct(heute.deltaVsDaPct)}</dd>
                </div>
              ) : heute.daGwh === null || heute.daGwh === undefined ? (
                <div>
                  <dt className="text-neutral-500">{ops("copy_5134776039af")}</dt>
                  <dd className="text-neutral-500">{ops("copy_ebe7027eb3d3")}</dd>
                </div>
              ) : null}
              {heute.causalOk !== null && heute.causalOk !== undefined ? (
                <div>
                  <dt className="text-neutral-500">{ops("copy_f7cd4ebf9fc5")}</dt>
                  <dd className={heute.causalOk ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
                    {heute.causalOk ? "ok" : ops("copy_425305e25df9")}
                  </dd>
                </div>
              ) : null}
              {heute.sanityFires !== null && heute.sanityFires !== undefined ? (
                <div>
                  <dt className="text-neutral-500">{ops("copy_35570b18547c")}</dt>
                  <dd className="tabular-nums">{heute.sanityFires}</dd>
                </div>
              ) : null}
            </dl>
            {heute.receipt?.action ? (
              <p className="text-xs text-neutral-500">{ops("copy_99bb078d2e27")}{heute.receipt.action}
                {heute.receipt.daFallbackHours
                  ? ` (${heute.receipt.daFallbackHours} h DA-Fallback)`
                  : null}
              </p>
            ) : null}
          </div>
        )}
      </section>

      {briefing.generatedAtUtc ? (
        <p className="text-xs text-neutral-500">{ops("copy_b205d1dd0a72")}{briefing.generatedAtUtc}
          {briefing.schemaVersion ? ops("briefingSchema", { version: briefing.schemaVersion }) : null}
        </p>
      ) : null}
    </div>
  );
}
