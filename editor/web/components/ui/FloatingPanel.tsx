"use client";

import { useState, type ReactNode } from "react";

import Icon from "@/components/ui/Icon";
import IconButton from "@/components/ui/IconButton";
import type { IconName } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/locale-context";

export type FloatingPanelCorner = "top-right" | "top-left" | "bottom-right" | "bottom-left";

export type FloatingPanelButton = {
  icon: IconName;
  label: string;
  onClick?: () => void;
  active?: boolean;
};

type Props = {
  variant?: "panel" | "controls";
  corner?: FloatingPanelCorner;
  title?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  width?: number | string;
  buttons?: FloatingPanelButton[];
  children?: ReactNode;
  className?: string;
};

const CORNER_CLASS: Record<FloatingPanelCorner, string> = {
  "top-right": "top-3 right-3",
  "top-left": "top-3 left-3",
  "bottom-right": "bottom-3 right-3",
  "bottom-left": "bottom-3 left-3",
};

/**
 * Floating card on map/canvas surfaces — controls cluster, legend, or detail panel.
 */
export default function FloatingPanel({
  variant = "panel",
  corner = "top-right",
  title,
  collapsible = false,
  defaultOpen = true,
  width,
  buttons = [],
  children,
  className = "",
}: Props) {
  const t = useTranslations();
  const [open, setOpen] = useState(defaultOpen);
  const posClass = CORNER_CLASS[corner];

  if (variant === "controls") {
    return (
      <div
        className={`absolute flex flex-col gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] ${posClass} ${className}`}
      >
        {buttons.map((b, i) => (
          <div key={i} className={i > 0 ? "border-t border-[var(--border-default)]" : ""}>
            <IconButton icon={b.icon} label={b.label} onClick={b.onClick} active={b.active} />
          </div>
        ))}
      </div>
    );
  }

  if (collapsible && !open) {
    return (
      <div className={`absolute ${posClass} ${className}`}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] text-[var(--fg-muted)] shadow-[var(--shadow-sm)] hover:bg-[var(--bg-hover)]"
        >
          {title || t("misc.showPanel")}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`absolute overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] font-[family-name:var(--font-sans)] shadow-[var(--shadow-sm)] ${posClass} ${className}`}
      style={width !== undefined ? { width } : undefined}
    >
      {title ? (
        <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--fg-subtle)]">
          {title}
          {collapsible ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("misc.hidePanel")}
              className="border-0 bg-transparent p-0 leading-none text-[var(--fg-faint)] hover:text-[var(--fg-muted)]"
            >
              <Icon name="chevron" size={11} className="rotate-90" />
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={title ? "px-2.5 pb-2 text-[13px]" : "p-2.5 text-[13px]"}>{children}</div>
    </div>
  );
}
