"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "@/lib/i18n/locale-context";

/** PR-CWV-5 (P0-3): defer below-the-fold chart mount until near viewport. */
export const CWV_GUEST_CHART_DEFER = true;

type Props = {
  children: ReactNode;
  /** Fixed height placeholder to prevent CLS (match chart card height). */
  heightPx: number;
  placeholderLabel?: string;
  rootMargin?: string;
  className?: string;
};

export default function DeferredGuestChartMount({
  children,
  heightPx,
  placeholderLabel,
  rootMargin = "200px",
  className = "",
}: Props) {
  const t = useTranslations();
  const resolvedLabel = placeholderLabel ?? t("charts.loadingSeries");
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!CWV_GUEST_CHART_DEFER);

  useEffect(() => {
    if (!CWV_GUEST_CHART_DEFER) return;
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      const timeout = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timeout);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <div ref={containerRef} className={`h-full ${className}`} style={{ minHeight: heightPx }}>
      {visible ? (
        children
      ) : (
        <div
          className="flex h-full flex-col rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
          aria-busy="true"
          aria-label={resolvedLabel}
          style={{ minHeight: heightPx }}
        >
          <p className="text-sm text-neutral-500 dark:text-neutral-400">{resolvedLabel}</p>
          <div
            className="mt-3 flex-1 animate-pulse rounded-md bg-neutral-100 motion-reduce:animate-none dark:bg-neutral-800"
            style={{ minHeight: Math.max(48, heightPx - 48) }}
          />
        </div>
      )}
    </div>
  );
}
