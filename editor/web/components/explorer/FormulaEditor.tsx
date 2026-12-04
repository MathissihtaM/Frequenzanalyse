"use client";
import "@/lib/i18n/ns/explorer";

import { useMemo, useState } from "react";

import type { CatalogEntry } from "@/lib/entsoe-catalog";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { validateFormula, variablesInFormula } from "@/lib/series-formula";

type Props = {
  value: string;
  onChange: (v: string) => void;
  /** Configured series; variable names are used in mathjs. */
  series: { entry: CatalogEntry; variableName: string; color: string; displayLabel?: string }[];
  disabled?: boolean;
};

export default function FormulaEditor({ value, onChange, series, disabled }: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [touched, setTouched] = useState(false);
  const showErr = touched || value.trim().length > 0;

  const availableVariables = useMemo(() => series.map((s) => s.variableName), [series]);

  const err = useMemo(() => {
    if (!value.trim()) return null;
    return validateFormula(value, availableVariables, locale);
  }, [value, availableVariables, locale]);

  const availSet = useMemo(() => new Set(availableVariables), [availableVariables]);

  const usedInFormula = useMemo(() => {
    if (!value.trim()) return [] as string[];
    return variablesInFormula(value).filter((n) => availSet.has(n));
  }, [value, availSet]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
          {t("explorer.formulaEditorLabel")}
        </span>
        {err && showErr ? (
          <span className="text-xs text-amber-700 dark:text-amber-300/90" role="status">
            {err}
          </span>
        ) : null}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
        disabled={disabled}
        rows={2}
        placeholder={t("explorer.formulaEditorPlaceholder")}
        className="min-h-[2.5rem] w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 font-mono text-sm text-neutral-900 shadow-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 disabled:opacity-50"
        spellCheck={false}
        aria-label={t("explorer.formulaEditorAria")}
      />
      {series.length > 0 ? (
        <ul className="text-[11px] text-neutral-500 dark:text-neutral-400">
          {series.map((s) => {
            const active = usedInFormula.includes(s.variableName);
            return (
              <li
                key={s.variableName}
                className={`flex items-center gap-1.5 ${active ? "text-neutral-800 dark:text-neutral-200" : ""}`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full border border-neutral-300 dark:border-neutral-600"
                  style={{ backgroundColor: s.color }}
                  aria-hidden
                />
                <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">{s.variableName}</code>
                <span>
                  = {(s.displayLabel ?? s.entry.label).trim()} · {s.entry.unit}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{t("explorer.formulaEditorHint")}</p>
    </div>
  );
}
