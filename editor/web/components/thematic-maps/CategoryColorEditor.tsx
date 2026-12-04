"use client";
import "@/lib/i18n/ns/map";

import type { CategoryColorConfig, CategoryColorEntry } from "@/lib/thematic-maps/types";
import { localizeThematicCategoryLabel } from "@/lib/thematic-maps/thematic-config-utils";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  config: CategoryColorConfig;
  onChange: (config: CategoryColorConfig) => void;
};

function updateEntry(
  config: CategoryColorConfig,
  index: number,
  patch: Partial<CategoryColorEntry>,
): CategoryColorConfig {
  return {
    ...config,
    categories: config.categories.map((c, i) => (i === index ? { ...c, ...patch } : c)),
  };
}

export function CategoryColorEditor({ config, onChange }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();

  return (
    <div className="space-y-2 rounded-md border border-neutral-200 p-2 dark:border-neutral-800">
      <p className="text-[10px] text-neutral-500">{t("thematicMaps.categoryColorPerCategory")}</p>
      <ul className="space-y-1.5">
        {config.categories.map((cat, i) => (
          <li
            key={i}
            className="flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50/80 p-1.5 dark:border-neutral-800 dark:bg-neutral-900/50"
          >
            <input
              type="color"
              value={cat.color}
              onChange={(e) => onChange(updateEntry(config, i, { color: e.target.value }))}
              className="h-8 w-9 shrink-0 cursor-pointer rounded border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-600"
              aria-label={`${t("map.colorAriaSuffix")} ${localizeThematicCategoryLabel(cat.label, locale)}`}
            />
            <span className="min-w-0 flex-1 truncate text-xs">{localizeThematicCategoryLabel(cat.label, locale)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 rounded border border-neutral-100 bg-neutral-50/80 p-1.5 dark:border-neutral-800 dark:bg-neutral-900/50">
          <input
            type="color"
            value={config.otherColor}
            onChange={(e) => onChange({ ...config, otherColor: e.target.value })}
            className="h-8 w-9 shrink-0 cursor-pointer rounded border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-600"
            aria-label={t("thematicMaps.otherColorAria")}
          />
          <span className="min-w-0 flex-1 truncate text-xs text-neutral-400">
            {config.otherLabel ? localizeThematicCategoryLabel(config.otherLabel, locale) : t("thematicMaps.other")}
          </span>
        </li>
      </ul>
    </div>
  );
}
