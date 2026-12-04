"use client";
import "@/lib/i18n/ns/statistics";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import BiddingZonePicker from "@/components/statistics/BiddingZonePicker";
import { useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  timeLabel?: string;
  timeContent?: ReactNode;
};

export default function StatisticsFilterRow({ timeLabel, timeContent }: Props) {
  const t = useTranslations();

  return (
    <div className="explorer-control-card-row explorer-control-card-row--controls stats-stat-filter-row">
      <div className="explorer-control-field stats-stat-filter-field stats-stat-filter-field--zone">
        <span className="explorer-field-label">{t("statistics.biddingZone")}</span>
        <BiddingZonePicker fitToWidestZone />
      </div>
      {timeContent ? (
        <div className="explorer-control-field stats-stat-filter-field stats-stat-filter-field--time">
          {timeLabel ? <span className="explorer-field-label">{timeLabel}</span> : null}
          {timeContent}
        </div>
      ) : null}
    </div>
  );
}
