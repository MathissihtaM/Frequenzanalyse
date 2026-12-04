"use client";

import { useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  className?: string;
  label?: string;
};

export function ThematicMapLoadingOverlay({ className, label }: Props) {
  const t = useTranslations();
  const text = label ?? t("thematicMaps.loading");

  return (
    <div
      className={`flex flex-col items-center justify-center bg-neutral-100/95 backdrop-blur-sm dark:bg-neutral-950/95 ${className ?? ""}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span
        className="size-9 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800 dark:border-neutral-600 dark:border-t-neutral-100"
        aria-hidden
      />
      <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">{text}</p>
    </div>
  );
}
