"use client";
import "@/lib/i18n/ns/map";

import { useEffect } from "react";

import Icon from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/locale-context";

import type { BorderFlowsSettingsDraft } from "@/figures/useBorderFlowsSettingsDraft";

import BorderFlowsSettingsDisplayTab from "./BorderFlowsSettingsDisplayTab";
import BorderFlowsSettingsMetricTab from "./BorderFlowsSettingsMetricTab";

type Props = {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  draft: BorderFlowsSettingsDraft;
};

export default function BorderFlowsSettingsPanel({
  open,
  onClose,
  onSave,
  draft,
}: Props) {
  const t = useTranslations();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  function handleSave() {
    draft.save();
    onSave();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-transparent"
        aria-label={t("map.closeSettings")}
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="bfm-settings-title"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-neutral-950"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <h2
            id="bfm-settings-title"
            className="text-base font-semibold text-neutral-900 dark:text-neutral-100"
          >
            {t("map.bfmSettingsTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            aria-label={t("common.close")}
          >
            <Icon name="close" size={16} strokeWidth={1.75} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <BorderFlowsSettingsDisplayTab draft={draft} />
          <BorderFlowsSettingsMetricTab draft={draft} />
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-400 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {t("common.save")}
          </button>
        </footer>
      </aside>
    </div>
  );
}
