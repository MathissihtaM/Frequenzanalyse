"use client";
import "@/lib/i18n/ns/explorer";

import ModeTabs from "@/components/ui/ModeTabs";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

export type ExplorerChartType = "line" | "area" | "stack" | "bar";

type Props = {
  value: ExplorerChartType;
  onChange: (v: ExplorerChartType) => void;
  /** Stacked only without formula. */
  formulaEmpty: boolean;
  disabled?: boolean;
  /** Nur Pill-Leiste (z. B. Explorer-Toolbar V4B). */
  compact?: boolean;
};

const CHART_TYPE_KEYS: Record<ExplorerChartType, TranslationKey> = {
  line: "explorer.chartTypeLine",
  area: "explorer.chartTypeArea",
  stack: "explorer.chartTypeStack",
  bar: "explorer.chartTypeBar",
};

export default function ChartTypeSelector({
  value,
  onChange,
  formulaEmpty,
  disabled,
  compact,
}: Props) {
  const t = useTranslations();

  const pills = (
    <ModeTabs
      role="group"
      ariaLabel={t("explorer.chartTypeAria")}
      size={compact ? "sm" : "md"}
      options={(
        Object.entries(CHART_TYPE_KEYS) as [ExplorerChartType, TranslationKey][]
      ).map(([id, key]) => {
        const isStack = id === "stack";
        const blocked = isStack && !formulaEmpty;
        return {
          id,
          label: t(key),
          disabled: disabled || blocked,
          title: blocked ? t("explorer.stackBlockedTitle") : undefined,
        };
      })}
      value={value}
      onChange={onChange}
    />
  );

  if (compact) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        {pills}
        {value === "stack" && !formulaEmpty ? (
          <p className="text-[10px] text-amber-700 dark:text-amber-300/90">
            {t("explorer.stackBlockedCompact")}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[var(--fg-muted)]">{t("explorer.chartTypeAria")}</span>
      {pills}
      {value === "stack" && !formulaEmpty ? (
        <p className="text-[11px] text-amber-700 dark:text-amber-300/90">
          {t("explorer.stackBlockedFull")}
        </p>
      ) : null}
    </div>
  );
}
