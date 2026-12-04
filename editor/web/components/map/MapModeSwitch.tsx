"use client";

import Link from "next/link";

import { useTranslations } from "@/lib/i18n/locale-context";

export type MapMode = "grid" | "flows" | "plants";

/** Switch between the three map kinds; each states its coverage where it is limited. */
export default function MapModeSwitch({ active, className = "" }: { active: MapMode; className?: string }) {
  const t = useTranslations();
  const modes: { id: MapMode; href: string; label: string; badge?: string }[] = [
    { id: "grid", href: "/map", label: t("common.navGrid") },
    { id: "flows", href: "/europe-flows", label: t("common.navFlows") },
    { id: "plants", href: "/maps/templates", label: t("common.navPlants"), badge: t("common.coverageDe") },
  ];
  return (
    <nav
      aria-label={t("common.navMaps")}
      className={`flex gap-0.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)]/95 p-[3px] shadow-[0_6px_18px_rgba(0,0,0,0.25)] backdrop-blur ${className}`}
    >
      {modes.map((m) => {
        const isActive = m.id === active;
        return (
          <Link
            key={m.id}
            href={m.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex min-h-9 flex-1 items-center justify-center gap-1 rounded-[7px] px-2.5 text-[13px] whitespace-nowrap ${
              isActive
                ? "bg-[var(--fg-strong)] font-semibold text-[var(--bg-surface)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg-strong)]"
            }`}
          >
            {m.label}
            {m.badge ? <span className={`text-[10px] font-semibold ${isActive ? "" : "text-amber-500"}`}>{m.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
