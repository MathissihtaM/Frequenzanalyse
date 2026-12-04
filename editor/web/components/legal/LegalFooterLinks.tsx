"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { openAnalyticsSettings } from "@/lib/analytics-consent";
import { useTranslations } from "@/lib/i18n/locale-context";

type LegalFooterLinksProps = {
  className?: string;
  /** Kompakte Darstellung in der Sidebar unter dem Account. */
  variant?: "sidebar" | "default";
};

export default function LegalFooterLinks({
  className = "",
  variant = "default",
}: LegalFooterLinksProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const isSidebar = variant === "sidebar";

  const linkClass = (href: string) => {
    const active = pathname === href;
    if (isSidebar) {
      return `text-[11px] transition-colors hover:text-[var(--fg-default)]${
        active ? " font-medium text-[var(--fg-strong)]" : " text-[var(--fg-subtle)]"
      }`;
    }
    return `text-[var(--fg-muted)] underline-offset-2 hover:text-[var(--fg-strong)] hover:underline${
      active ? " font-medium text-[var(--fg-strong)]" : ""
    }`;
  };

  return (
    <nav
      aria-label={t("legal.navAriaLabel")}
      className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 ${className}`}
    >
      <Link href="/impressum" prefetch={false} className={linkClass("/impressum")}>
        {t("legal.impressum")}
      </Link>
      <Link href="/privacy" prefetch={false} className={linkClass("/privacy")}>
        {t("legal.privacy")}
      </Link>
      <button
        type="button"
        onClick={openAnalyticsSettings}
        className={linkClass("")}
      >
        {t("consent.settings")}
      </button>
    </nav>
  );
}
