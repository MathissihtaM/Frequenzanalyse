"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import Icon from "@/components/ui/Icon";
import { sidebarRouteContext } from "@/lib/sidebar-navigation";
import { useMobileNav } from "@/lib/mobile-nav-context";
import { useTranslations } from "@/lib/i18n/locale-context";

export default function MobileBottomNav() {
  const pathname = usePathname();
  const { openSidebar, sidebarOpen } = useMobileNav();
  const t = useTranslations();

  if (pathname === "/copypaste") return null;

  const context = sidebarRouteContext(pathname);
  const isMapActive = context.maps;
  const isStatsActive = context.data;
  const isWorkspaceActive = pathname.startsWith("/analytics") || pathname.startsWith("/account");
  const isDashActive = context.dashboard;

  return (
    <nav
      className="pm-mobile-bottom-nav md:hidden"
      aria-label={t("common.mobileNav")}
    >
      <Link
        href="/dashboard"
        prefetch={false}
        className={`pm-mobile-tab ${isDashActive ? "pm-mobile-tab--active" : ""}`}
        aria-label={t("common.dashboard")}
        aria-current={isDashActive ? "page" : undefined}
      >
        <Icon name="dashboard" />
        <span>{t("common.dashboard")}</span>
      </Link>

      <Link
        href="/map"
        prefetch={false}
        className={`pm-mobile-tab ${isMapActive ? "pm-mobile-tab--active" : ""}`}
        aria-label={t("common.navMaps")}
        aria-current={isMapActive ? (pathname === "/map" ? "page" : "location") : undefined}
      >
        <Icon name="mapAtlas" />
        <span>{t("common.navMaps")}</span>
      </Link>

      <Link
        href="/statistics"
        prefetch={false}
        className={`pm-mobile-tab ${isStatsActive ? "pm-mobile-tab--active" : ""}`}
        aria-label={t("common.statistics")}
        aria-current={isStatsActive ? (pathname === "/statistics" ? "page" : "location") : undefined}
      >
        <Icon name="chartBars" />
        <span>{t("common.statistics")}</span>
      </Link>

      <button
        type="button"
        onClick={openSidebar}
        className={`pm-mobile-tab ${isWorkspaceActive ? "pm-mobile-tab--active" : ""}`}
        aria-current={isWorkspaceActive ? "location" : undefined}
        aria-label={t("common.openMenu")}
        aria-expanded={sidebarOpen}
        aria-controls="pm-mobile-sidebar"
      >
        <Icon name="menu" size={16} strokeWidth={1.75} />
        <span>{t("common.more")}</span>
      </button>
    </nav>
  );
}
