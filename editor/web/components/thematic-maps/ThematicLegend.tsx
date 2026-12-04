"use client";

import Link from "next/link";

import Icon from "@/components/ui/Icon";

import type { ThematicMapConfig } from "@/lib/thematic-maps/types";
import { fieldDefFor } from "@/lib/thematic-maps/field-registry";
import { effectiveHexbinScale } from "@/lib/thematic-maps/hexbin-aggregate";
import {
  buildColorStops,
  buildHexbinColorStops,
  buildSizeLegendItems,
  formatLegendValue,
  formatPowerDensityKwKm2,
  scaleHint,
} from "@/lib/thematic-maps/legend-utils";
import { normalizeDisplayMode } from "@/lib/thematic-maps/feature-metric";
import { energyTypeSelectOptions, localizeThematicCategoryLabel } from "@/lib/thematic-maps/thematic-config-utils";
import { normalizeHexbinDensityConfig } from "@/lib/thematic-maps/hexbin-density";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  id: string;
  config: ThematicMapConfig;
  open: boolean;
  onToggle: () => void;
  customizeHref?: string;
};

export function ThematicLegend({ id, config, open, onToggle, customizeHref }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const effectiveConfig = normalizeHexbinDensityConfig(config);
  const isHexbin = normalizeDisplayMode(effectiveConfig.displayMode) === "hexbin";
  const hasCategoryColor = Boolean(effectiveConfig.categoryColor?.categories?.length);
  const colorField = effectiveConfig.color
    ? fieldDefFor(effectiveConfig.energyType, effectiveConfig.color.field, locale)
    : undefined;
  const sizeField = effectiveConfig.size
    ? fieldDefFor(effectiveConfig.energyType, effectiveConfig.size.field, locale)
    : undefined;
  const colorStops = isHexbin && effectiveConfig.color
    ? buildHexbinColorStops(effectiveConfig)
    : effectiveConfig.color
      ? buildColorStops(effectiveConfig.color, effectiveConfig.energyType)
      : [];
  const hexAggregate = effectiveConfig.hexbinAggregate ?? "sum";
  const hexScaleHint = effectiveConfig.color && isHexbin
    ? scaleHint(effectiveHexbinScale(effectiveConfig.color, hexAggregate), locale)
    : "";
  const sizeItems = effectiveConfig.size
    ? buildSizeLegendItems(effectiveConfig.size, effectiveConfig.energyType)
    : [];

  return (
    <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        {customizeHref ? (
          <Link
            href={customizeHref}
            className="rounded-md bg-white/90 px-2.5 py-1 text-xs font-medium shadow-sm hover:bg-white dark:bg-neutral-900/90 dark:hover:bg-neutral-900"
          >
            {t("thematicMaps.customize")}
          </Link>
        ) : null}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2.5 py-1 text-xs font-medium shadow-sm dark:bg-neutral-900/90"
        >
          <Icon name="chevron" size={12} className={open ? "rotate-90" : ""} />
          {t("thematicMaps.legend")}
        </button>
      </div>
      {open ? (
        <div
          id={id}
          className="w-64 rounded-lg border border-neutral-200 bg-white/95 p-3 text-xs shadow-sm dark:border-neutral-700 dark:bg-neutral-900/95"
        >
          <p className="mb-2 font-medium">
            {energyTypeSelectOptions(locale).find((option) => option.value === effectiveConfig.energyType)?.label}
          </p>
          {effectiveConfig.filterGroups.flatMap((g) => g.constraints).some((c) =>
            ["betreiberName", "netzbetreiberName", "regelzone"].includes(c.field) &&
            String(c.value ?? "").trim(),
          ) ? (
            <ul className="mb-2 space-y-0.5 text-xs text-neutral-500">
              {effectiveConfig.filterGroups.flatMap((g) => g.constraints)
                .filter((c) => ["betreiberName", "netzbetreiberName", "regelzone"].includes(c.field) && String(c.value ?? "").trim())
                .map((c, i) => {
                  const label =
                    c.field === "betreiberName"
                      ? t("thematicMaps.operator")
                      : c.field === "netzbetreiberName"
                        ? t("thematicMaps.gridOperator")
                        : t("thematicMaps.controlZone");
                  return (
                    <li key={`${c.field}-${i}`}>
                      {label}:{" "}
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {String(c.value)}
                      </span>
                    </li>
                  );
                })}
            </ul>
          ) : null}
          {hasCategoryColor && effectiveConfig.categoryColor ? (
            <div className="mb-3">
              <ul className="space-y-1">
                {effectiveConfig.categoryColor.categories.map((cat) => (
                  <li key={cat.label} className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-sm border border-black/10"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden
                    />
                    <span className="truncate">{localizeThematicCategoryLabel(cat.label, locale)}</span>
                  </li>
                ))}
                <li className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 shrink-0 rounded-sm border border-black/10"
                      style={{ backgroundColor: effectiveConfig.categoryColor.otherColor }}
                    aria-hidden
                  />
                  <span className="truncate text-neutral-400">
                    {effectiveConfig.categoryColor.otherLabel ? localizeThematicCategoryLabel(effectiveConfig.categoryColor.otherLabel, locale) : t("thematicMaps.other")}
                  </span>
                </li>
              </ul>
            </div>
          ) : null}
          {isHexbin && colorField && effectiveConfig.color ? (
            <div className="mb-3">
              <p className="mb-1.5 text-neutral-600 dark:text-neutral-400">
                {t("thematicMaps.hexbinDensity")}
                {hexScaleHint}
              </p>
              <ul className="space-y-1">
                {colorStops.map((stop) => (
                  <li key={`${stop.color}-${stop.value}`} className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-sm border border-black/10"
                      style={{ backgroundColor: stop.color }}
                      aria-hidden
                    />
                    <span className="tabular-nums">{formatPowerDensityKwKm2(stop.value)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[10px] text-neutral-500">
                {t("thematicMaps.colorEqualsDensity")}
              </p>
            </div>
          ) : null}
          {!isHexbin && colorField && effectiveConfig.color ? (
            <div className="mb-3">
              <p className="mb-1.5 text-neutral-600 dark:text-neutral-400">
                {t("thematicMaps.colorLabel", { label: colorField.label })}
                {scaleHint(effectiveConfig.color.scale, locale)}
              </p>
              <ul className="space-y-1">
                {colorStops.map((stop) => (
                  <li key={`${stop.color}-${stop.value}`} className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-sm border border-black/10"
                      style={{ backgroundColor: stop.color }}
                      aria-hidden
                    />
                    <span className="tabular-nums">{formatLegendValue(effectiveConfig.color!.field, stop.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!isHexbin && sizeField && effectiveConfig.size ? (
            <div>
              <p className="mb-1.5 text-neutral-600 dark:text-neutral-400">
                {t("thematicMaps.sizeLabel", { label: sizeField.label })}
                {scaleHint(effectiveConfig.size.scale, locale)}
              </p>
              <div className="flex items-end justify-between gap-2">
                {sizeItems.map((item) => (
                  <div key={item.value} className="flex flex-col items-center gap-1">
                    <span
                      className="inline-block shrink-0 rounded-full bg-neutral-700 dark:bg-neutral-400"
                      style={{ width: item.diameterPx, height: item.diameterPx }}
                      aria-hidden
                    />
                    <span className="max-w-[5.5rem] text-center text-[10px] leading-tight tabular-nums text-neutral-600 dark:text-neutral-400">
                      {formatLegendValue(effectiveConfig.size!.field, item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {!hasCategoryColor && !colorField && !sizeField && !isHexbin ? (
            <p className="text-neutral-500">{t("thematicMaps.noDimension")}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
