"use client";

import { useEffect, useState } from "react";

import Icon from "@/components/ui/Icon";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import {
  ENERGY_TYPE_FILTER_OPTIONS,
  LAYER_GROUP_LINES,
  readMapLegendOpenPref,
  writeMapLegendOpenPref,
  type ResolvedVisualStyles,
} from "./power-grid-config";
import {
  getEnergyTypeLabel,
  getLayerGroupTitle,
  getLayerLabel,
} from "@/lib/i18n/map-labels-localize";
import { PGM_MAP_UI, type PgmMapUiTheme } from "./map-ui-theme";
import { gridEntityLabel } from "@/lib/grid-data";

const LINE_ITEM_IDS: { id: string; dashed?: boolean }[] = [
  { id: "lines_hv_plus" },
  { id: "lines_hv" },
  { id: "lines_hvdc", dashed: true },
  { id: "lines_voltage_class" },
  { id: "lines_mv_high" },
  { id: "lines_mv" },
  { id: "lines_distribution_mv" },
  { id: "lines_lv" },
];

const SECTION_LABEL =
  "text-[10px] font-medium uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]";

function LineSwatch({
  color,
  width,
  dashed,
}: {
  color: string;
  width: number;
  dashed?: boolean;
}) {
  const w = Math.min(3, Math.max(1.2, width));
  return (
    <svg width="20" height="10" aria-hidden className="shrink-0">
      <line
        x1="0"
        y1="5"
        x2="20"
        y2="5"
        stroke={color}
        strokeWidth={w}
        strokeDasharray={dashed ? "3 2" : undefined}
        strokeLinecap="round"
      />
    </svg>
  );
}

function PointSwatch({ fill }: { fill: string }) {
  return (
    <span
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: fill }}
      aria-hidden
    />
  );
}

export function MapLegend({
  visualStyles,
  theme,
}: {
  visualStyles: ResolvedVisualStyles;
  theme: PgmMapUiTheme;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [open, setOpen] = useState(true);
  const ui = PGM_MAP_UI[theme];

  useEffect(() => {
    // Phones start collapsed (the legend would cover most of the map); a saved choice wins.
    setOpen(readMapLegendOpenPref(window.innerWidth >= 640));
  }, []);

  function toggle(next: boolean) {
    setOpen(next);
    writeMapLegendOpenPref(next);
  }

  if (!open) {
    return (
      <div className={`pointer-events-auto absolute bottom-2.5 right-2.5 z-20 ${ui.scheme}`}>
        <button
          type="button"
          className={ui.legendBtn}
          onClick={() => toggle(true)}
          aria-label={t("map.legendShow")}
        >
          <Icon name="chevron" size={12} />
          {t("map.legend")}
        </button>
      </div>
    );
  }

  return (
    <div className={`pointer-events-auto absolute bottom-2.5 right-2.5 z-20 flex w-[11.5rem] max-h-[calc(100%-6.5rem)] flex-col ${ui.scheme}`}>
      <div className={`flex min-h-0 flex-col overflow-hidden font-[family-name:var(--font-sans)] ${ui.legendPanel}`}>
        <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--fg-subtle)]">
          <span>{t("map.legend")}</span>
          <button
            type="button"
            className="border-0 bg-transparent p-0 leading-none text-[var(--fg-faint)] hover:text-[var(--fg-muted)]"
            onClick={() => toggle(false)}
            aria-label={t("map.legendHide")}
          >
            <Icon name="chevron" size={11} className="rotate-90" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-2.5 pb-2.5 text-xs text-[var(--fg-default)]">
          <p className={`mb-1.5 ${SECTION_LABEL}`}>{getLayerGroupTitle(LAYER_GROUP_LINES, locale)}</p>
          <ul className="mb-3 space-y-1">
            {LINE_ITEM_IDS.map(({ id, dashed }) => {
              const line = visualStyles.lines[id];
              if (!line) return null;
              return (
                <li key={id} className="flex items-center gap-2">
                  <LineSwatch color={line.color} width={line.width} dashed={dashed} />
                  <span className="min-w-0 truncate">{getLayerLabel(id, locale)}</span>
                </li>
              );
            })}
          </ul>

          <p className={`mb-1.5 ${SECTION_LABEL}`}>{getLayerGroupTitle("generators", locale)}</p>
          <ul className="space-y-1">
            {ENERGY_TYPE_FILTER_OPTIONS.map((opt) => (
              <li key={opt.key} className="flex min-w-0 items-center gap-2">
                <PointSwatch fill={visualStyles.energyTypes[opt.key]} />
                <span className="truncate">{getEnergyTypeLabel(opt.key, locale)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-2.5 flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 shrink-0"
              style={{ backgroundColor: visualStyles.infrastructure.substations?.color }} aria-hidden />
            <span>{getLayerLabel("substations", locale)}</span>
          </div>
          <div className="mt-1 flex items-center gap-2" title={t("map.legendCabinetHint")}>
            <span className="inline-block h-2 w-2 shrink-0"
              style={{ backgroundColor: visualStyles.infrastructure.cabinets?.color }} aria-hidden />
            <span className="cursor-help underline decoration-dotted decoration-[var(--fg-faint)] underline-offset-2">
              {gridEntityLabel("cabinet", locale)}
            </span>
          </div>

          <div
            className={`mt-2.5 flex flex-col gap-1 border-t border-neutral-200 pt-2 text-[10px] leading-snug text-neutral-500 pgm-dark:border-[var(--border-default)] pgm-dark:text-[var(--fg-subtle)]`}
          >
            <span className="inline-flex items-center gap-1.5 cursor-help" title={t("map.legendOperatingOnlyHint")}>
              <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
              {t("map.legendOperatingOnly")}
            </span>
            <span>{t("map.legendCircleSizeHint")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
