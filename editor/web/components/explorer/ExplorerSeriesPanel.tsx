"use client";
import "@/lib/i18n/ns/explorer";

import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import { catalogEntryById } from "@/lib/catalog-zone";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import type { ExplorerSeriesConfig } from "@/lib/explorer-types";
import { EXPLORER_MAX_SERIES } from "@/lib/explorer-types";
import Icon from "@/components/ui/Icon";
import { localizeCatalogEntry } from "@/lib/i18n/catalog-labels";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { explorerSeriesDisplayName } from "@/lib/explorer-series-name";

type Props = {
  series: ExplorerSeriesConfig[];
  displayLabelByCatalogId?: Record<string, string>;
  onAddClick: () => void;
  onEdit: (config: ExplorerSeriesConfig) => void;
  onRemove: (variableName: string) => void;
  disabled?: boolean;
  /** Kompakte Chip-Leiste für Toolbar V4B */
  variant?: "panel" | "toolbar";
  /** Variablennamen, die im Diagramm aktuell ausgeblendet sind (Klick auf Farb-Swatch schaltet um). */
  hiddenSeriesNames?: Set<string>;
  onToggleVisibility?: (variableName: string) => void;
};

export default function ExplorerSeriesPanel({
  series,
  displayLabelByCatalogId,
  onAddClick,
  onEdit,
  onRemove,
  disabled,
  variant = "panel",
  hiddenSeriesNames,
  onToggleVisibility,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const rows = series.filter(
    (s) =>
      s.sources.length > 0 &&
      s.sources.every((x) => catalogEntryById(ENTSOE_CATALOG, x.catalogId, x.zone)),
  );

  const canAddMore = rows.length < EXPLORER_MAX_SERIES;

  if (variant === "toolbar") {
    return (
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {rows.map((row) => {
          const first = row.sources[0]!;
          const label =
            explorerSeriesDisplayName(row, locale) ||
            displayLabelByCatalogId?.[explorerSourceKey(first.catalogId, first.zone)] ||
            row.variableName;
          const hidden = hiddenSeriesNames?.has(row.variableName) ?? false;
          return (
            <div
              key={row.variableName}
              className={`inline-flex max-w-full items-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-muted)] text-xs font-medium transition-opacity ${
                hidden ? "opacity-45" : "text-[var(--fg-default)]"
              }`}
            >
              {onToggleVisibility ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleVisibility(row.variableName)}
                  title={
                    hidden
                      ? t("explorer.showInChart", { label })
                      : t("explorer.hideInChart", { label })
                  }
                  aria-pressed={!hidden}
                  className="flex shrink-0 items-center justify-center py-1.5 pl-2.5"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: hidden ? "transparent" : row.color, borderColor: row.color, borderWidth: hidden ? 1.5 : 0 }}
                    aria-hidden
                  />
                </button>
              ) : null}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onEdit(row)}
                title={t("explorer.editSeries", { label })}
                className={`inline-flex min-w-0 max-w-[220px] items-center gap-1.5 py-1.5 pr-1 text-left hover:opacity-90 ${
                  onToggleVisibility ? "pl-1.5" : "pl-3"
                }`}
              >
                {onToggleVisibility ? null : (
                  <span
                    className="h-2 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: row.color }}
                    aria-hidden
                  />
                )}
                <span
                  className={`truncate text-xs font-medium ${hidden ? "line-through" : "text-[var(--fg-strong)]"}`}
                >
                  {label}
                </span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(row.variableName)}
                title={t("explorer.remove")}
                aria-label={t("explorer.remove")}
                className="rounded-full px-2 py-1.5 text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-default)]"
              >
                <Icon name="close" size={12} strokeWidth={2} />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          disabled={disabled || !canAddMore}
          onClick={onAddClick}
          title={canAddMore ? t("explorer.addVariable") : t("explorer.maxSeriesReached")}
          className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-default)] disabled:opacity-40"
        >
          <Icon name="plus" size={12} strokeWidth={2} />
          {t("explorer.variable")}
        </button>
        {rows.length === 0 ? (
          <span className="text-xs text-[var(--fg-subtle)]">{t("explorer.noSeriesYet")}</span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900/80">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3 dark:border-neutral-800">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            {t("explorer.dataSection")}
          </h3>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-500">
            {t("explorer.dataSectionHint", { max: EXPLORER_MAX_SERIES })}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || !canAddMore}
          onClick={onAddClick}
          title={canAddMore ? t("explorer.addVariable") : t("explorer.maxSeriesReached")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
        >
          <Icon name="plus" size={16} strokeWidth={2} />
        </button>
      </div>

      <div className="p-4">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-200 bg-neutral-50/50 py-10 text-center dark:border-neutral-700 dark:bg-neutral-950/40">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("explorer.noVariableYet")}</p>
            <button
              type="button"
              disabled={disabled || !canAddMore}
              onClick={onAddClick}
              className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
            >
              {t("explorer.addVariable")}
            </button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => {
              const nSrc = row.sources.length;
              const first = row.sources[0]!;
              const entry = catalogEntryById(ENTSOE_CATALOG, first.catalogId, first.zone);
              const extra =
                nSrc > 1
                  ? row.sourceFormula.trim()
                    ? t("explorer.sourcesWithFormula", { count: nSrc })
                    : t("explorer.sourcesSum", { count: nSrc })
                  : "";
              return (
                <li key={row.variableName}>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50/50 p-3 dark:border-neutral-800 dark:bg-neutral-950/40">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onEdit(row)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    >
                      <span
                        className="mt-1 h-8 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: row.color }}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {explorerSeriesDisplayName(row, locale)}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          <code className="rounded bg-neutral-200 px-1 font-mono text-[10px] dark:bg-neutral-800">
                            {row.variableName}
                          </code>
                          {entry ? (
                            <>
                              {" "}
                              ·{" "}
                              {displayLabelByCatalogId?.[explorerSourceKey(first.catalogId, first.zone)] ??
                                localizeCatalogEntry(entry, locale).shortLabel}
                              {extra}
                            </>
                          ) : (
                            extra
                          )}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onEdit(row)}
                        className="rounded border border-neutral-200 px-2 py-1 text-[11px] text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      >
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemove(row.variableName)}
                        className="rounded border border-neutral-200 px-2 py-1 text-[11px] text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      >
                        {t("explorer.remove")}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
