"use client";
import "@/lib/i18n/ns/map";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";

import PowerMonitorMark from "@/components/brand/PowerMonitorMark";
import { usePathname } from "next/navigation";

import LocaleSwitcher from "@/components/LocaleSwitcher";
import LegalFooterLinks from "@/components/legal/LegalFooterLinks";
import Icon from "@/components/ui/Icon";
import { StatisticsSectionIcon } from "@/components/statistics/overview/SectionIcons";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useMobileNav } from "@/lib/mobile-nav-context";
import { useSidebarPreferences, clampSidebarWidthPx, DEFAULT_SIDEBAR_WIDTH_PX, MIN_SIDEBAR_WIDTH_PX, MAX_SIDEBAR_WIDTH_PX } from "@/lib/use-sidebar-preferences";
import { useModalFocus } from "@/lib/use-modal-focus";
import { useStatisticsCommandPaletteShortcut } from "@/components/statistics/use-command-palette-shortcut";
import { SIDEBAR_MAP_MODES, sidebarRouteContext, sidebarStatisticsExpanded, type SidebarDisclosure } from "@/lib/sidebar-navigation";
import {
  flattenStatisticsSections,
  sectionHubHref,
  sectionLabel,
  statisticsNavRoot,
  statisticsSectionFromPathname,
  type StatisticsDashboardSection,
} from "@/lib/statistics-sidebar-nav";
import { filterStatisticsNavByHiddenHrefs } from "@/lib/filter-statistics-nav";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { useStatisticsCombinedHiddenHrefs } from "@/lib/use-statistics-combined-hidden";

const AuthModal = dynamic(() => import("@/components/auth/AuthModal"), { ssr: false });
const FeedbackModal = dynamic(() => import("@/components/feedback/FeedbackModal"), { ssr: false });

// Search index, saved maps and plant search load when the palette first opens.
const StatisticsCommandPalette = dynamic(() => import("@/components/statistics/StatisticsCommandPalette"), { ssr: false });

const iconWrapClass = "pm-nav-icon";
const PER_PLANT_HREF = "/statistics/generation/per-plant";

function railModesFor(pathname: string, t: ReturnType<typeof useTranslations>) {
  const { mapMode } = sidebarRouteContext(pathname);
  return SIDEBAR_MAP_MODES.map((mode) => ({ ...mode, label: t(mode.labelKey), short: t(mode.shortKey), active: mapMode === mode.id }));
}

/** Direct destinations; only the statistics catalogue has a second level. */
function MainNav({ pathname }: { pathname: string }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { hidden, loaded } = useStatisticsCombinedHiddenHrefs();
  const context = sidebarRouteContext(pathname);
  const [disclosure, setDisclosure] = useState<SidebarDisclosure>({ pathname: "" });
  const dataOpen = sidebarStatisticsExpanded(pathname, disclosure);
  const toggleStatistics = () => setDisclosure({ pathname, data: !dataOpen });
  const hubSection = statisticsSectionFromPathname(pathname);
  const isPlants = pathname === PER_PLANT_HREF;
  const sections = useMemo(
    () => flattenStatisticsSections(loaded ? filterStatisticsNavByHiddenHrefs(statisticsNavRoot, hidden) : statisticsNavRoot),
    [hidden, loaded],
  );
  const item = (active: boolean) => `pm-mn-item${active ? " is-active" : ""}`;
  const mapModes = railModesFor(pathname, t);
  return (
    <nav className="pm-sidebar-nav pm-mainnav" aria-label={t("common.mainNav")}>
      <div className="pm-mn-browse">
      <Link href="/dashboard" prefetch={false} className={item(context.dashboard)} aria-current={context.dashboard ? "page" : undefined}>
        <span className={iconWrapClass}><Icon name="dashboard" /></span><span>{t("common.dashboard")}</span>
      </Link>
      {mapModes.map((m) => <Link key={m.href} href={m.href} prefetch={false} className={item(m.active)} aria-current={m.active ? (pathname === m.href ? "page" : "location") : undefined}>
        <span className={iconWrapClass}><Icon name={m.icon} /></span><span className="pm-mn-destination">{m.label}</span>
        {m.de ? <span className="pm-mn-de">{t("common.coverageDe")}</span> : null}
      </Link>)}
      <section className="pm-mn-group" aria-label={t("common.statistics")}>
        <div className={`pm-mn-group-head${context.data ? " is-section-active" : ""}`}>
          <Link href="/statistics" prefetch={false} className={item(pathname === "/statistics")} aria-current={pathname === "/statistics" ? "page" : undefined}>
            <span className={iconWrapClass}><Icon name="chartBars" /></span>
            <span>{t("common.statistics")}</span>
          </Link>
          <button type="button" className="pm-mn-toggle" aria-label={t("common.statistics")} aria-expanded={dataOpen} aria-controls="pm-mainnav-data" onClick={toggleStatistics}>
            <Icon name="chevron" size={16} className={dataOpen ? "pm-mn-chevron is-open" : "pm-mn-chevron"} />
          </button>
        </div>
        <div id="pm-mainnav-data" className="pm-mn-sub" hidden={!dataOpen}>
          {sections.map((sec) => {
            const id = sec.id as Exclude<StatisticsDashboardSection, "overview">;
            const href = sectionHubHref(id);
            const active = hubSection === sec.id && !isPlants;
            return <Fragment key={sec.id}>
              <Link href={href} prefetch={false} aria-current={active ? (pathname === href ? "page" : "location") : undefined} className={`pm-mn-subitem${active ? " is-active" : ""}`}>
                <span className="pm-mn-label"><span className={iconWrapClass}><StatisticsSectionIcon section={id} /></span>{localizedSectionLabel(id, sectionLabel(id), locale)}</span>
              </Link>
              {sec.id === "erzeugung" ? <Link href={PER_PLANT_HREF} prefetch={false} aria-current={isPlants ? "page" : undefined} className={`pm-mn-subitem${isPlants ? " is-active" : ""}`}>
                <span className="pm-mn-label"><span className={iconWrapClass}><Icon name="powerPlant" /></span>{t("common.navPowerPlants")}</span>
                <span className="pm-mn-de">{t("common.coverageDe")}</span>
              </Link> : null}
            </Fragment>;
          })}
        </div>
      </section>
      <Link href="/analytics" prefetch={false} aria-current={pathname.startsWith("/analytics") ? "page" : undefined} className={item(pathname.startsWith("/analytics"))}>
        <span className={iconWrapClass}><Icon name="lineChart" /></span><span>{t("common.navOwnChart")}</span>
      </Link>
      </div>
    </nav>
  );
}

function SidebarAccountLinks({ user, loading, onSignUp, onFeedback }: {
  user: ReturnType<typeof useAuth>["user"];
  loading: boolean;
  onSignUp: () => void;
  onFeedback: () => void;
}) {
  const t = useTranslations();
  return <div className="pm-sidebar-account-links">
    <button type="button" className="pm-sidebar-account-link pm-sidebar-feedback" onClick={onFeedback}>
      <Icon name="feedback" size={17} /><span>{t("feedback.navLabel")}</span>
    </button>
    {loading ? <p role="status">{t("common.loading")}</p> : user ? <Link href="/account" className="pm-sidebar-account-link" title={user.displayName || undefined}>
      <UserAvatar user={user} /><span>{t("account.myAccount")}</span>
    </Link> : <button type="button" className="pm-sidebar-account-link" onClick={onSignUp}>
      <Icon name="user" size={17} /><span>{t("account.createAccountShort")}</span>
    </button>}
    <Link href="/account" className="pm-sidebar-account-link"><Icon name="folder" size={17} /><span>{t("statistics.dataEntrySaved")}</span></Link>
    <LocaleSwitcher className="pm-sidebar-account-language" />
    <LegalFooterLinks variant="sidebar" className="pm-sidebar-account-legal" />
  </div>;
}

export default function Sidebar() {
  const pathname = usePathname();
  const { collapsed, setCollapsed, width: expandedWidthPx, setWidth: setExpandedWidthPx } = useSidebarPreferences();
  const [resizing, setResizing] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdUsed, setCmdUsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  // The full-screen grid map keeps only a narrow icon rail unless the user opens the sidebar.
  const [railOpen, setRailOpen] = useState(false);
  const railActive = (pathname === "/map" || pathname.startsWith("/map/")) && !isMobile && !railOpen;
  const isMobileRef = useRef(false);
  const { user, loading } = useAuth();
  const { sidebarOpen, closeSidebar } = useMobileNav();
  const t = useTranslations();
  const sidebarRef = useRef<HTMLElement>(null);
  useModalFocus(sidebarRef, isMobile && sidebarOpen, closeSidebar);

  const openCommandPalette = useCallback(() => {
    setCmdUsed(true);
    setCmdOpen(true);
  }, []);
  useStatisticsCommandPaletteShortcut(openCommandPalette);

  // Mobile-Viewport-Erkennung
  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 768;
      isMobileRef.current = mobile;
      setIsMobile(mobile);
    };
    check();
    const mql = window.matchMedia("(max-width: 767px)");
    const handler = (e: MediaQueryListEvent) => {
      isMobileRef.current = e.matches;
      setIsMobile(e.matches);
      if (!e.matches) closeSidebar();
    };
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [closeSidebar]);

  // Close mobile drawer whenever the route changes
  useEffect(() => {
    if (isMobileRef.current) closeSidebar();
  }, [pathname, closeSidebar]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--pm-sidebar-toggle-inset",
      collapsed && !isMobile && !railActive
        ? "calc(0.5rem + var(--pm-map-search-height, 2.375rem) + 0.5rem)"
        : "0px",
    );
  }, [collapsed, isMobile, railActive]);

  useEffect(() => {
    if (!resizing) return;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
    };
  }, [resizing]);

  const onResizeHandlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (collapsed) return;
      e.preventDefault();
      setResizing(true);
      const startX = e.clientX;
      const startW = expandedWidthPx;

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        setExpandedWidthPx(clampSidebarWidthPx(startW + delta));
      };

      const onUp = () => {
        setResizing(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [collapsed, expandedWidthPx, setExpandedWidthPx],
  );

  if (pathname === "/copypaste") {
    return null;
  }

  const modals = (
    <>
      {authOpen && <AuthModal open onClose={() => setAuthOpen(false)} initialMode="signup" />}
      {feedbackOpen && <FeedbackModal open onClose={() => setFeedbackOpen(false)} />}
      {cmdUsed ? <StatisticsCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} /> : null}
    </>
  );

  // Sidebar-Inhalt (identisch für Desktop und Mobile-Overlay)
  const sidebarBody = (
    <>
      {/* Header */}
      <div className="pm-sidebar-head">
        <Link
          href="/dashboard"
          prefetch={false}
          className="flex min-w-0 flex-1 items-center overflow-hidden rounded-md py-0.5 pr-1 transition-opacity hover:opacity-90"
          aria-label={t("shell.brandDashboard")}
        >
          <span className="pm-sidebar-brand-light flex min-w-0 flex-1 items-center overflow-hidden">
            <Image src="/branding/powermonitor-wordmark-light-scheme.png" alt="PowerMonitor" width={571} height={83} className="h-7 w-auto max-w-full object-contain object-left" priority />
          </span>
          <span className="pm-sidebar-brand-dark flex min-w-0 flex-1 items-center overflow-hidden">
            <Image src="/branding/powermonitor-wordmark-dark-scheme.png" alt="PowerMonitor" width={569} height={83} className="h-7 w-auto max-w-full object-contain object-left" priority />
          </span>
        </Link>
        <button type="button" className="pm-sidebar-search-compact" aria-label={t("account.searchTitle")} title={t("account.searchTitle")}
          onClick={() => { openCommandPalette(); if (sidebarOpen) closeSidebar(); }}>
          <Icon name="search" size={16} />
        </button>
        <button
          type="button"
          onClick={sidebarOpen ? closeSidebar : () => setCollapsed(true)}
          className="pm-sidebar-collapse-btn"
          aria-label={sidebarOpen ? t("account.closeMenu") : t("account.hideSidebar")}
          title={sidebarOpen ? t("account.closeMenu") : t("account.hideSidebar")}
        >
          {sidebarOpen ? <Icon name="close" size={16} strokeWidth={1.75} className="h-4 w-4" /> : <Icon name="menu" size={16} strokeWidth={1.75} className="h-4 w-4" />}
        </button>
      </div>

      <MainNav pathname={pathname} />

      <div className="pm-sidebar-foot">
        <SidebarAccountLinks user={user} loading={loading} onSignUp={() => { closeSidebar(); setAuthOpen(true); }} onFeedback={() => { closeSidebar(); setFeedbackOpen(true); }} />
      </div>
    </>
  );

  if (railActive) {
    const railItems = [
      { href: "/dashboard", icon: "dashboard" as const, label: t("common.dashboard"), active: false, de: false },
      ...railModesFor(pathname, t).map((mode) => ({ ...mode, label: mode.short })),
      { href: "/statistics", icon: "chartBars" as const, label: t("common.statistics"), active: false, de: false },
      { href: "/analytics", icon: "lineChart" as const, label: t("common.navOwnChart"), active: false, de: false },
    ];
    return <>
      <aside className="pm-rail" aria-label={t("common.mainNav")}>
        <Link href="/dashboard" prefetch={false} className="pm-rail-brand" aria-label={t("shell.brandDashboard")}><PowerMonitorMark size={26} /></Link>
        <nav>
          {railItems.map((item) => <Link key={item.href} href={item.href} prefetch={false} className="pm-rail-item" title={item.label} aria-current={item.active ? "page" : undefined}>
            <Icon name={item.icon} size={18} /><span>{item.label}</span>{item.de ? <i className="pm-rail-de">{t("common.coverageDe")}</i> : null}
          </Link>)}
        </nav>
        <button type="button" className="pm-rail-item" onClick={() => setFeedbackOpen(true)} aria-label={t("feedback.navLabel")} title={t("feedback.navLabel")}>
          <Icon name="feedback" size={18} /><span>{t("feedback.navLabel")}</span>
        </button>
        <button type="button" className="pm-rail-item pm-rail-more" onClick={() => setRailOpen(true)} aria-label={t("shell.showSidebar")} title={t("shell.showNavigation")}>
          <Icon name="menu" size={18} />
        </button>
      </aside>
      {modals}
    </>;
  }

  // Desktop: collapsed → floating button + kein Sidebar
  // Mobile: immer via CSS versteckt; floating button via CSS ausgeblendet
  if (collapsed) {
    return (
      <>
        {/* Mobile backdrop wenn Drawer offen (obwohl desktop-collapsed) */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            onClick={closeSidebar}
            aria-hidden
          />
        )}
        {/* Desktop: floating open button — mobile via CSS ausgeblendet */}
        <button
          type="button"
          className="pm-sidebar-open-btn pm-sidebar-open-btn--floating"
          onClick={() => setCollapsed(false)}
          aria-label={t("shell.showSidebar")}
          title={t("shell.showNavigation")}
        >
          <Icon name="menu" size={16} strokeWidth={1.75} className="h-4 w-4" />
        </button>
        {sidebarOpen && (
          <aside
            ref={sidebarRef}
            id="pm-mobile-sidebar"
            className="pm-sidebar pm-sidebar--mobile-overlay pm-sidebar--mobile-open"
            role="dialog"
            aria-modal="true"
            aria-label={t("common.mobileNav")}
            tabIndex={-1}
          >
            {sidebarBody}
          </aside>
        )}
        {modals}
      </>
    );
  }

  // Desktop expanded / Mobile overlay (via CSS)
  return (
    <>
      {/* Backdrop für Mobile-Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={closeSidebar}
          aria-hidden
        />
      )}
      <aside
        ref={sidebarRef}
        id="pm-mobile-sidebar"
        role={isMobile && sidebarOpen ? "dialog" : undefined}
        aria-modal={isMobile && sidebarOpen ? "true" : undefined}
        aria-label={isMobile && sidebarOpen ? t("common.mobileNav") : undefined}
        tabIndex={isMobile && sidebarOpen ? -1 : undefined}
        className={`pm-sidebar ${sidebarOpen ? "pm-sidebar--mobile-open" : ""} ${resizing ? "" : "transition-[width] duration-300 ease-in-out"}`}
        style={{ width: expandedWidthPx }}
      >
        {sidebarBody}
        <button
          type="button"
          role="separator"
          aria-orientation="vertical"
          aria-valuemin={MIN_SIDEBAR_WIDTH_PX}
          aria-valuemax={MAX_SIDEBAR_WIDTH_PX}
          aria-valuenow={expandedWidthPx}
          aria-label={t("shell.resizeSidebar")}
          title={t("shell.resizeSidebarHint")}
          onPointerDown={onResizeHandlePointerDown}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home") return;
            e.preventDefault();
            setExpandedWidthPx((width) => e.key === "Home"
              ? DEFAULT_SIDEBAR_WIDTH_PX
              : clampSidebarWidthPx(width + (e.key === "ArrowRight" ? 10 : -10)));
          }}
          onDoubleClick={(e) => {
            e.preventDefault();
            setExpandedWidthPx(DEFAULT_SIDEBAR_WIDTH_PX);
          }}
          className="pm-sidebar-resize"
        >
          <span className="pm-sidebar-resize-line" />
        </button>
      </aside>
      {modals}
    </>
  );
}

function UserAvatar({ user }: { user: { displayName: string | null; email: string | null; photoURL: string | null } }) {
  const initial =
    (user.displayName?.trim()?.[0] ?? user.email?.trim()?.[0] ?? "?").toUpperCase();
  if (user.photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.photoURL}
        alt=""
        referrerPolicy="no-referrer"
        className="pm-sidebar-avatar"
      />
    );
  }
  return (
    <span className="pm-sidebar-avatar">
      {initial}
    </span>
  );
}
