"use client";

import { formatNumber } from "@/lib/i18n/format";
import { useState } from "react";
import type { DataGapReport } from "@/lib/detect-data-gaps";
import { formatLocalDateTimeMediumShort } from "@/lib/i18n/format";
import { useTranslations } from "@/lib/i18n/locale-context";
import Icon from "@/components/ui/Icon";

type Props = {
  report: DataGapReport;
};

function formatTimestamp(ms: number): string {
  return formatLocalDateTimeMediumShort(ms);
}

export default function DataGapBanner({ report }: Props) {
  const t = useTranslations();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !report.hasAnomalies) return null;

  const spikes = report.clusters.filter((c) => c.kind === "spike");
  const gaps = report.clusters.filter((c) => c.kind === "gap");

  const worstSpike = spikes.reduce<(typeof spikes)[0] | null>(
    (worst, c) => (worst === null || c.severity < worst.severity ? c : worst),
    null,
  );
  const worstGap = gaps.reduce<(typeof gaps)[0] | null>(
    (worst, c) => (worst === null || c.severity > worst.severity ? c : worst),
    null,
  );

  const parts: string[] = [];
  if (spikes.length > 0 && worstSpike) {
    const pct = Math.round((1 - worstSpike.severity) * 100);
    parts.push(
      `${spikes.length === 1 ? t("dataGap.spikeOne") : t("dataGap.spikeMany", { count: spikes.length })} ` +
        t("dataGap.spikeDetail", {
          pct,
          time: formatTimestamp(worstSpike.fromMs),
        }),
    );
  }
  if (gaps.length > 0 && worstGap) {
    const h = formatNumber(worstGap.severity, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    parts.push(
      `${gaps.length === 1 ? t("dataGap.gapOne") : t("dataGap.gapMany", { count: gaps.length })} ` +
        t("dataGap.gapDetail", {
          hours: h,
          time: formatTimestamp(worstGap.fromMs),
        }),
    );
  }

  return (
    <div className="mb-3 flex items-start gap-2 rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
      <Icon name="warning" size={14} className="mt-0.5 shrink-0 text-amber-500" />

      <p className="flex-1 leading-snug">
        <strong className="font-semibold">{t("dataGap.title")}</strong>
        {" — "}
        {parts.join(t("dataGap.joinAnd"))}. {t("dataGap.footer")}
      </p>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t("dataGap.closeAria")}
        className="ml-1 shrink-0 rounded p-0.5 text-amber-600 transition hover:bg-amber-100 hover:text-amber-800 dark:text-amber-400 dark:hover:bg-amber-900/40"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
