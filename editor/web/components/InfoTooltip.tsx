"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { DataSourceInfo } from "@/lib/data-source-info";
import { useTranslations } from "@/lib/i18n/locale-context";

type Placement = "below-end" | "above-end";

type Props = {
  info: DataSourceInfo;
  className?: string;
  ariaLabel?: string;
  /** Zusatz unter der Beschreibung (z. B. Datenstand). */
  note?: string;
  /** Kompakteres Popover (z. B. im Variablen-Editor). */
  size?: "default" | "compact";
  placement?: Placement;
  popoverClassName?: string;
};

function placementCoords(
  placement: Placement,
  anchor: DOMRect,
  popover: { width: number; height: number },
): { top: number; left: number; transform: string } {
  const gap = 6;
  const margin = 8;
  const preferredTop = placement === "above-end" ? anchor.top - gap - popover.height : anchor.bottom + gap;
  return {
    top: Math.max(margin, Math.min(preferredTop, window.innerHeight - popover.height - margin)),
    left: Math.max(margin, Math.min(anchor.right - popover.width, window.innerWidth - popover.width - margin)),
    transform: "none",
  };
}

/**
 * Kleines Info-Icon: Hover zeigt Popover; Klick toggelt (Touch).
 */
export default function InfoTooltip({
  info,
  note,
  className = "",
  ariaLabel,
  size = "default",
  placement = "below-end",
  popoverClassName = "",
}: Props) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [portalContainer, setPortalContainer] = useState<Element | null>(null);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    transform: string;
  } | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLSpanElement>(null);
  const popoverId = useId();
  const compact = size === "compact";
  const usePortal = compact;

  const close = useCallback(() => { setPinned(false); setOpen(false); }, []);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setOpen(true);
  }, []);

  const scheduleClose = useCallback(() => {
    if (pinned) return;
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      setOpen(false);
    }, 80);
  }, [pinned]);

  useEffect(
    () => () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    },
    [],
  );

  const updatePopoverPos = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    setPortalContainer(btn.closest('[role="dialog"]') ?? document.body);
    const anchor = btn.getBoundingClientRect();
    const popover = popoverRef.current;
    const popoverSize = popover
      ? { width: popover.offsetWidth, height: popover.offsetHeight }
      : { width: compact ? 176 : 256, height: 72 };
    setPopoverPos(placementCoords(placement, anchor, popoverSize));
  }, [compact, placement]);

  useLayoutEffect(() => {
    if (!open || !usePortal) return;
    updatePopoverPos();
    const popover = popoverRef.current;
    if (!popover) return;
    const observer = new ResizeObserver(() => updatePopoverPos());
    observer.observe(popover);
    const onLayout = () => updatePopoverPos();
    window.addEventListener("resize", onLayout);
    window.addEventListener("scroll", onLayout, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onLayout);
      window.removeEventListener("scroll", onLayout, true);
    };
  }, [open, usePortal, updatePopoverPos, portalContainer]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, close]);

  const popoverClasses = [
    "text-left shadow-lg",
    compact
      ? "w-44 max-w-[min(11rem,calc(100vw-2rem))] rounded-md border border-neutral-200 bg-white p-2 dark:border-neutral-700 dark:bg-neutral-900"
      : "w-56 rounded-lg border border-neutral-200 bg-white p-2.5 dark:border-neutral-700 dark:bg-neutral-900 sm:w-64",
    usePortal ? "z-[60]" : "z-50",
    !usePortal && placement === "above-end" ? "absolute bottom-full right-0 mb-1.5" : "",
    !usePortal && placement === "below-end" ? "absolute right-0 top-full mt-1" : "",
    popoverClassName,
  ]
    .filter(Boolean)
    .join(" ");

  const popoverNode = open ? (
    <span
      ref={popoverRef}
      id={popoverId}
      role="tooltip"
      className={popoverClasses}
      style={
        usePortal && popoverPos
          ? {
              position: "fixed",
              top: popoverPos.top,
              left: popoverPos.left,
              transform: popoverPos.transform,
            }
          : undefined
      }
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
      onClick={(e) => e.stopPropagation()}
    >
      <p
        className={
          compact
            ? "text-[10px] leading-snug text-neutral-700 dark:text-neutral-200"
            : "text-[11px] leading-snug text-neutral-700 dark:text-neutral-200"
        }
      >
        {info.description}
      </p>
      {note ? (
        <p
          className={
            compact
              ? "mt-1 text-[10px] leading-snug text-neutral-600 dark:text-neutral-300"
              : "mt-1.5 text-[11px] leading-snug text-neutral-600 dark:text-neutral-300"
          }
        >
          {note}
        </p>
      ) : null}
      <p
        className={
          compact
            ? "mt-1 text-[9px] text-neutral-500 dark:text-neutral-400"
            : "mt-1.5 text-[10px] text-neutral-500 dark:text-neutral-400"
        }
      >
        {t("misc.sourcePrefix")}{" "}
        {info.sourceUrl ? (
          <a
            href={info.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-neutral-800 dark:hover:text-neutral-200"
          >
            {info.source}
          </a>
        ) : (
          info.source
        )}
      </p>
    </span>
  ) : null;

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex shrink-0 ${className}`}
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={ariaLabel ?? t("misc.dataSourceExplain")}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pinned) close();
          else { setPinned(true); show(); }
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-neutral-300 bg-neutral-50 text-[11px] font-semibold leading-none text-neutral-600 hover:border-neutral-400 hover:bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
      >
        i
      </button>
      {usePortal && typeof document !== "undefined"
        ? portalContainer ? createPortal(popoverNode, portalContainer) : null
        : popoverNode}
    </span>
  );
}
