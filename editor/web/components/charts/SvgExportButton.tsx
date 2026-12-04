"use client";
import { useLocale } from "@/lib/i18n/locale-context";
import { chartExportLabels } from "@/lib/chart-export-labels";

export default function SvgExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const { locale } = useLocale();
  const label = chartExportLabels(locale).svg;
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-9 min-w-9 shrink-0 place-items-center rounded-[var(--radius-md)] px-1.5 text-[10px] font-semibold text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)] disabled:cursor-not-allowed disabled:opacity-40">SVG</button>;
}
