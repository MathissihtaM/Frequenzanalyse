"use client";
import "@/lib/i18n/ns/explorer";

import { useEffect, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/locale-context";
import { loadLocalExploration, saveLocalExploration } from "@/lib/local-explorations";
import type { SavedExplorationConfig } from "@/lib/user-data";
import { toolbarButtonClassName } from "./toolbar-button";
import { useModalFocus } from "@/lib/use-modal-focus";

type Props = {
  config: SavedExplorationConfig;
  /** Wenn vorhanden, wird das gleichnamige Dokument überschrieben (Update). */
  existingId?: string;
  /** Initialname (nur sinnvoll, wenn Auswertung schon einen Namen hat). */
  initialName?: string;
  /** Disabled, wenn nichts ausgewählt ist. */
  disabled?: boolean;
  /** Callback nach erfolgreichem Speichern (z. B. Toast/Refresh). */
  onSaved?: (id: string, name: string) => void;
};

/**
 * Speichern-Button für Analytics-Auswertungen (`/analytics`). Öffnet ein kleines Popover
 * mit Namensfeld.
 */
export default function SaveExplorationButton({
  config,
  existingId,
  initialName,
  disabled,
  onSaved,
}: Props) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (!savedNote) return;
    const timer = setTimeout(() => setSavedNote(null), 2200);
    return () => clearTimeout(timer);
  }, [savedNote]);

  return (
    <div className="relative inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        title="Auswertung im lokalen Projekt speichern"
        className={toolbarButtonClassName}
      >
        <SaveIcon className="h-4 w-4" />
        {t("common.save")}
      </button>

      {savedNote && (
        <span className="text-xs text-emerald-700 dark:text-emerald-300">{savedNote}</span>
      )}

      {open && (
        <SavePopover
          key={`${initialName ?? ""}|${existingId ?? ""}`}
          initialName={initialName}
          existingId={existingId}
          initialFolder={existingId ? loadLocalExploration(existingId)?.folder : undefined}
          onClose={() => setOpen(false)}
          onSubmit={async (trimmed, folder) => {
            const saved = await saveLocalExploration(trimmed, config, existingId, folder);
            onSaved?.(saved.id, trimmed);
            setOpen(false);
            setSavedNote(t("explorer.saved"));
          }}
        />
      )}

    </div>
  );
}

function SavePopover({
  initialName,
  initialFolder,
  existingId,
  onClose,
  onSubmit,
}: {
  initialName?: string;
  existingId?: string;
  onClose: () => void;
  initialFolder?: string;
  onSubmit: (name: string, folder: string) => Promise<void>;
}) {
  const t = useTranslations();
  const [name, setName] = useState(initialName ?? "");
  const [folder, setFolder] = useState(initialFolder ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  useModalFocus(popoverRef, true, onClose);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("explorer.nameRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(trimmed, folder);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("explorer.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className="absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-neutral-200 bg-white p-3 shadow-xl dark:border-neutral-800 dark:bg-neutral-900"
      role="dialog"
      aria-modal="true"
      aria-label={t("explorer.saveEvaluation")}
    >
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-neutral-600 dark:text-neutral-400">{t("explorer.evaluationNameLabel")}</span>
          <input
            type="text"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            data-modal-autofocus
            placeholder={t("explorer.evaluationNamePlaceholder")}
            className="rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          />
          <p className="text-neutral-500 dark:text-neutral-400">Wird lokal in diesem Browser gespeichert.</p>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          Ordner (optional)
          <input value={folder} onChange={(e) => setFolder(e.target.value)}
            maxLength={120} placeholder="z. B. Frequenz / Mainz"
            className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1.5 text-sm" />
        </label>
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-8 rounded-md px-3 py-1 text-[13px] text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-8 rounded-md bg-neutral-900 px-3 py-1 text-[13px] font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
          >
            {busy ? "…" : existingId ? t("explorer.update") : t("common.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

function SaveIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M4 4h9l3 3v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
      <path d="M6 4v4h7V4" />
      <path d="M7 13h6v4H7z" />
    </svg>
  );
}
