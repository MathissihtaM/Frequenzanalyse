"use client";

import ModeTabs from "@/components/ui/ModeTabs";
import type { RangePresetId } from "@/lib/time-range-filter";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { useTranslations } from "@/lib/i18n/locale-context";
import styles from "./TimeRangeToolbar.module.css";

type CustomDateProps = {
  customStartStr: string;
  setCustomStartStr: (v: string) => void;
  customEndStr: string;
  setCustomEndStr: (v: string) => void;
  compact?: boolean;
};

type Props = CustomDateProps & {
  presetId: RangePresetId;
  applyPreset: (id: RangePresetId) => void;
  rangeLabel: string;
  /** Kompakte Einbindung in Explorer-Toolbar (ohne eigene Überschrift/Rand). */
  embedded?: boolean;
  /** Kleinere Tabs und Datumsfelder (Analytics-Control-Card). */
  compact?: boolean;
  /** Nur Preset-Tabs — Datumsfelder separat rendern (z. B. eigene Card-Zeile). */
  presetsOnly?: boolean;
  className?: string;
};

const PRESET_KEYS: Record<Exclude<RangePresetId, "custom" | "all">, TranslationKey> = {
  "24h": "timeRange.last24h",
  "7d": "timeRange.last7d",
  "30d": "timeRange.last30d",
  "90d": "timeRange.last90d",
};

export function TimeRangeCustomDateInputs({
  customStartStr,
  setCustomStartStr,
  customEndStr,
  setCustomEndStr,
  compact,
}: CustomDateProps) {
  const t = useTranslations();

  return (
    <div className="flex flex-nowrap items-end gap-3 stats-time-range-custom">
      <div className={`explorer-datetime-wrap${compact ? " explorer-datetime-wrap-sm" : ""}`}>
        <span className="explorer-datetime-label">{t("timeRange.from")}</span>
        <div className={`mode-tabs${compact ? " mode-tabs-sm" : ""} explorer-datetime-pill`}>
          <input
            type="datetime-local"
            value={customStartStr}
            onChange={(e) => setCustomStartStr(e.target.value)}
            className="explorer-datetime-input"
            aria-label={t("timeRange.from")}
          />
        </div>
      </div>
      <div className={`explorer-datetime-wrap${compact ? " explorer-datetime-wrap-sm" : ""}`}>
        <span className="explorer-datetime-label">{t("timeRange.to")}</span>
        <div className={`mode-tabs${compact ? " mode-tabs-sm" : ""} explorer-datetime-pill`}>
          <input
            type="datetime-local"
            value={customEndStr}
            onChange={(e) => setCustomEndStr(e.target.value)}
            className="explorer-datetime-input"
            aria-label={t("timeRange.to")}
          />
        </div>
      </div>
    </div>
  );
}

export default function TimeRangeToolbar({
  presetId,
  applyPreset,
  customStartStr,
  setCustomStartStr,
  customEndStr,
  setCustomEndStr,
  rangeLabel,
  embedded,
  compact,
  presetsOnly,
  className = "",
}: Props) {
  const t = useTranslations();

  const presetsRow = (
    <ModeTabs
      ariaLabel={t("timeRange.custom")}
      size={compact ? "sm" : "md"}
      options={[
        ...(Object.keys(PRESET_KEYS) as Exclude<RangePresetId, "custom" | "all">[]).map((id) => ({
          id,
          label: t(PRESET_KEYS[id]),
        })),
        { id: "all" as const, label: t("timeRange.allData") },
        { id: "custom" as const, label: t("timeRange.custom") },
      ]}
      value={presetId}
      onChange={applyPreset}
    />
  );

  return (
    <div
      className={
        embedded
          ? `${styles.toolbar} stats-time-range-toolbar flex min-w-0 flex-col gap-2${className ? ` ${className}` : ""}`
          : `${styles.toolbar} mb-4 flex flex-col gap-3 border-b border-[var(--border-default)] pb-4${className ? ` ${className}` : ""}`
      }
    >
      {embedded ? (
        presetsRow
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* rangeLabel hängt von Date.now() ab → Build- und Client-Zeit weichen zwangsläufig ab */}
          <div className="text-xs font-medium text-[var(--fg-muted)]" suppressHydrationWarning>
            {rangeLabel}
          </div>
          {presetsRow}
        </div>
      )}

      {!presetsOnly && presetId === "custom" ? (
        <TimeRangeCustomDateInputs
          customStartStr={customStartStr}
          setCustomStartStr={setCustomStartStr}
          customEndStr={customEndStr}
          setCustomEndStr={setCustomEndStr}
          compact={compact}
        />
      ) : null}
    </div>
  );
}
