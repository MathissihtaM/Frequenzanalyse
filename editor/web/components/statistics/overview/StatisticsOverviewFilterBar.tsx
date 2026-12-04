"use client";
import "@/lib/i18n/ns/statistics";

import type { ReactNode } from "react";

import StatisticsFilterRow from "@/components/statistics/StatisticsFilterRow";
import StatisticsTimePointPicker from "@/components/statistics/StatisticsTimePointPicker";
import type { StatisticsOverviewAtMs } from "@/lib/statistics-overview-time";
import { useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  title: string;
  atMs: StatisticsOverviewAtMs;
  onAtMsChange: (atMs: StatisticsOverviewAtMs) => void;
  displayedAtMs?: number;
  /** Sektions-Icon (Section-Hub). */
  icon?: ReactNode;
  /** Jump-Pills nur auf der Hauptübersicht. */
  pills?: ReactNode;
};

export default function StatisticsOverviewFilterBar({
  title,
  atMs,
  onAtMsChange,
  displayedAtMs,
  icon,
  pills,
}: Props) {
  const t = useTranslations();

  return (
    <div className="stats-ov-sticky">
      <div className="stats-ov-overview-head">
        <div className={`stats-ov-title-row${icon ? " stats-ov-title-row--section" : ""}`}>
          {icon ? <div className="stats-ov-title-icon">{icon}</div> : null}
          <div className="stats-ov-title-block">
            <div className="stats-ov-title-line">
              <h1 className="stats-ov-title">{title}</h1>
            </div>
          </div>
        </div>
      </div>

      <div className="explorer-control-card stats-ov-control-card">
        <StatisticsFilterRow
          timeLabel={t("statistics.timePoint")}
          timeContent={
            <StatisticsTimePointPicker
              atMs={atMs}
              onChange={onAtMsChange}
              displayedAtMs={displayedAtMs}
            />
          }
        />
      </div>

      {pills ? <div className="stats-ov-pills">{pills}</div> : null}
    </div>
  );
}
