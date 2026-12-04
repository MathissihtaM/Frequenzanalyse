"use client";

import { useOperations } from "@/lib/i18n/use-operations";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { PowerGridMapLoader } from "@/app/map/PowerGridMapLoader";

export default function DashboardMiniMap() {
  const ops = useOperations();
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative flex h-[400px] min-h-[400px] flex-col overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700"
    >
      <Link
        href="/map"
        className="absolute right-2 top-2 z-10 rounded-md border border-neutral-200/90 bg-white/90 px-2 py-1 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-neutral-600 dark:bg-neutral-900/90 dark:text-neutral-200 dark:hover:bg-neutral-900"
      >{ops("copy_31e91fca67a5")}</Link>
      {visible ? (
        <PowerGridMapLoader className="h-full min-h-0 w-full" />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center bg-neutral-100 text-sm text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
          aria-hidden
        >{ops("copy_b45c7130805b")}</div>
      )}
    </div>
  );
}
