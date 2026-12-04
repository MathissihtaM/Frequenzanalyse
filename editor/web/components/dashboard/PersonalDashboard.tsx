"use client";
import "@/lib/i18n/ns/dashboard";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import CountrySelector from "@/components/CountrySelector";
import { useZone } from "@/lib/zone/zone-context";
import type { MultiSeriesSyncTimeRange } from "@/components/charts/MultiSeriesLineChart";
import DashboardChart from "@/components/dashboard/DashboardChart";
import {
  OVERVIEW_BLOCK_LABEL,
  OverviewBlock,
  OverviewDataProvider,
  gridSpanClass,
  overviewGridClass,
} from "@/components/dashboard/DashboardOverviewPanels";
import { DEFAULT_OVERVIEW_BLOCKS, OVERVIEW_BLOCKS } from "@/lib/dashboard-overview";
import {
  GRID_WIDTHS,
  OVERVIEW_DEFAULT_WIDTH,
  defaultLayout,
  moveItem,
  overviewIdOf,
  overviewRef,
  resolveLayout,
  widgetIdOf,
  widgetRef,
  WIDGET_DEFAULT_WIDTH,
  type GridWidth,
  type LayoutItem,
} from "@/lib/dashboard-layout";
import DashboardTimeRange from "@/components/dashboard/DashboardTimeRange";
import DeferredGuestChartMount from "@/components/dashboard/DeferredGuestChartMount";
import OpenInAnalyticsButton, { AnalyticsIconLink } from "@/components/OpenInAnalyticsButton";
import Icon from "@/components/ui/Icon";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import {
  dashboardStatPagesForZone,
  dashboardStatisticsHref,
  isDashboardStatAvailableForZone,
  localizedDashboardStatWidget,
  getStatWidgetById,
  getStatWidgetDefByHref,
} from "@/lib/dashboard-widgets";
import {
  getStatisticsPageNavEntry,
  listStatisticsPagesForDashboard,
} from "@/lib/statistics-sidebar-nav";
import type { RangePresetId } from "@/lib/time-range-filter";
import { serializeDashboardTimeRange, useTimeRangeFilter } from "@/lib/time-range-filter";
import {
  saveDashboard,
  subscribeDashboard,
  subscribeExplorations,
  subscribeFavorites,
  type DashboardConfig,
  type DashboardWidget,
  type SavedExploration,
  type UserFavorite,
} from "@/lib/user-data";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { localizedPageTitle } from "@/lib/i18n/translate-nav";
import { zoneLabel } from "@/lib/zone-labels";
import { toBcp47 } from "@/lib/i18n/locales";
import styles from "./DashboardOverview.module.css";

const DashboardAddWidgetModal = dynamic(() => import("@/components/dashboard/DashboardAddWidgetModal"));

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function PersonalDashboard() {
  const t = useTranslations();
  const { locale } = useLocale();
  const { user } = useAuth();
  const { zone } = useZone();
  const [dashConfig, setDashConfig] = useState<DashboardConfig | null>(null);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [explorations, setExplorations] = useState<SavedExploration[]>([]);
  const [editing, setEditing] = useState(false);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "error">("idle");
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [addWidgetOpen, setAddWidgetOpen] = useState(false);
  const [addWidgetTab, setAddWidgetTab] = useState<"stats" | "explorations">("stats");

  const rangeSnapRef = useRef({
    presetId: "7d" as RangePresetId,
    customStartStr: "",
    customEndStr: "",
  });
  const dashConfigRef = useRef<DashboardConfig | null>(null);
  const rangeHydratedRef = useRef(false);

  useEffect(() => {
    if (!user) {
      return;
    }
    const unsubD = subscribeDashboard(user.uid, setDashConfig, zone);
    const unsubF = subscribeFavorites(user.uid, setFavorites);
    const unsubE = subscribeExplorations(user.uid, setExplorations);
    return () => {
      unsubD();
      unsubF();
      unsubE();
    };
  }, [user, zone]);

  const widgets = dashConfig?.widgets ?? null;

  const dashTimeRange = useTimeRangeFilter([]);
  const { presetId, customStartStr, customEndStr, replaceFromPersisted } = dashTimeRange;
  useEffect(() => {
    rangeSnapRef.current = { presetId, customStartStr, customEndStr };
    dashConfigRef.current = dashConfig;
  }, [presetId, customStartStr, customEndStr, dashConfig]);

  const flushSave = useCallback(
    async (nextWidgets: DashboardWidget[], timeRange = serializeDashboardTimeRange(
      rangeSnapRef.current.presetId,
      rangeSnapRef.current.customStartStr,
      rangeSnapRef.current.customEndStr,
    ), layout: LayoutItem[] | undefined = dashConfigRef.current?.layout) => {
      if (!user) return;
      setSaveErrorMessage(null);
      setSavingState("saving");
      try {
        await saveDashboard(user.uid, nextWidgets, timeRange, layout);
        setSavingState("idle");
      } catch (e) {
        setSavingState("error");
        setSaveErrorMessage(e instanceof Error ? e.message : String(e));
      }
    },
    [user],
  );

  useEffect(() => {
    if (!dashConfig || rangeHydratedRef.current) return;
    rangeHydratedRef.current = true;
    replaceFromPersisted(dashConfig.timeRange);
  }, [dashConfig, replaceFromPersisted]);

  useEffect(() => {
    if (!user || !rangeHydratedRef.current) return;
    const tr = serializeDashboardTimeRange(
      dashTimeRange.presetId,
      dashTimeRange.customStartStr,
      dashTimeRange.customEndStr,
    );
    const id = window.setTimeout(() => {
      const cfg = dashConfigRef.current;
      if (!cfg?.widgets) return;
      void flushSave(cfg.widgets, tr);
    }, 600);
    return () => window.clearTimeout(id);
  }, [
    user,
    dashTimeRange.presetId,
    dashTimeRange.customStartStr,
    dashTimeRange.customEndStr,
    flushSave,
  ]);

  const layout = useMemo(
    () => (dashConfig ? resolveLayout(dashConfig.layout, dashConfig.widgets.map((w) => w.id), dashConfig.overview) : null),
    [dashConfig],
  );

  /** Applies one change to widgets and layout together and saves both. */
  const updateDashboard = useCallback(
    (mut: (cur: { widgets: DashboardWidget[]; layout: LayoutItem[] }) => { widgets: DashboardWidget[]; layout: LayoutItem[] }) => {
      setDashConfig((prev) => {
        if (!prev) return prev;
        const cur = { widgets: prev.widgets, layout: resolveLayout(prev.layout, prev.widgets.map((w) => w.id), prev.overview) };
        const next = mut(cur);
        const tr = serializeDashboardTimeRange(
          rangeSnapRef.current.presetId,
          rangeSnapRef.current.customStartStr,
          rangeSnapRef.current.customEndStr,
        );
        void flushSave(next.widgets, tr, next.layout);
        return { ...prev, widgets: next.widgets, layout: next.layout };
      });
    },
    [flushSave],
  );

  const moveLayoutItem = (from: number, to: number) => updateDashboard((c) => ({ ...c, layout: moveItem(c.layout, from, to) }));
  const resizeLayoutItem = (i: number, w: GridWidth) =>
    updateDashboard((c) => ({ ...c, layout: c.layout.map((it, k) => (k === i ? { ...it, w } : it)) }));
  const removeLayoutItem = (i: number) =>
    updateDashboard((c) => {
      const wid = widgetIdOf(c.layout[i]?.ref ?? "");
      return { widgets: wid ? c.widgets.filter((w) => w.id !== wid) : c.widgets, layout: c.layout.filter((_, k) => k !== i) };
    });
  const addOverviewBlock = (id: (typeof OVERVIEW_BLOCKS)[number]) =>
    updateDashboard((c) => ({ ...c, layout: [...c.layout, { ref: overviewRef(id), w: defaultLayout([], [id])[0]!.w }] }));
  const resetLayout = () => updateDashboard((c) => ({ ...c, layout: defaultLayout(c.widgets.map((w) => w.id)) }));

  const addWidget = (w: DashboardWidget) => {
    updateDashboard((c) => ({ widgets: [...c.widgets, w], layout: [...c.layout, { ref: widgetRef(w.id), w: WIDGET_DEFAULT_WIDTH }] }));
    void trackEvent({
      name: "dashboard_widget_added",
      params: { widget_type: w.type },
    });
  };

  const usedStatHrefs = useMemo(() => {
    const s = new Set<string>();
    for (const w of widgets ?? []) {
      if (w.type === "statPage") s.add(w.href);
      if (w.type === "stat") {
        const def = getStatWidgetById(w.statId);
        if (def) s.add(def.href);
      }
    }
    return s;
  }, [widgets]);

  const availableStatPages = useMemo(() => {
    return dashboardStatPagesForZone(listStatisticsPagesForDashboard(), zone).filter((e) => !usedStatHrefs.has(e.href));
  }, [usedStatHrefs, zone]);

  const availableExplorations = useMemo(() => {
    const used = new Set(
      (widgets ?? [])
        .filter((w) => w.type === "exploration")
        .map((w) => (w as { explorationId: string }).explorationId),
    );
    return explorations.filter((e) => !used.has(e.id));
  }, [widgets, explorations]);

  const hasFavoritesWidget = (widgets ?? []).some((w) => w.type === "favorites");
  const hasMapWidget = (widgets ?? []).some((w) => w.type === "map");

  const syncChartTimeRange: MultiSeriesSyncTimeRange = {
    presetId: dashTimeRange.presetId,
    customStartStr: dashTimeRange.customStartStr,
    customEndStr: dashTimeRange.customEndStr,
  };


  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const hiddenBlocks = OVERVIEW_BLOCKS.filter((id) => !(layout ?? []).some((it) => it.ref === overviewRef(id)));
  const hasChartWidgets = (widgets ?? []).some((w) => w.type === "stat" || w.type === "statPage" || w.type === "exploration");
  const nowLabel = new Date().toLocaleString(toBcp47(locale), { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className="min-w-0">
          <h1 className={styles.title}>{zoneLabel(zone, locale)}</h1>
          <p className="text-sm text-[var(--fg-muted)]" suppressHydrationWarning>{nowLabel}</p>
        </div>
        <div className={styles.actions}>
          <CountrySelector chip allowAutomatic />
          <div className="flex items-center gap-2 text-xs">
            {savingState === "saving" && <span className="text-[var(--fg-muted)]">{t("dashboard.saving")}</span>}
            {savingState === "error" && (
              <span className="max-w-[min(100%,14rem)] break-words text-xs text-red-600 sm:max-w-md dark:text-red-300">
                {t("dashboard.saveError")}
                {saveErrorMessage ? `: ${saveErrorMessage}` : ""}
              </span>
            )}
            {editing ? (
              <button type="button" onClick={resetLayout} className={styles.ghostButton}>{t("dashboard.resetLayout")}</button>
            ) : null}
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              disabled={widgets === null}
              aria-pressed={editing}
              className={editing ? styles.primaryButton : styles.ghostButton}
            >
              {editing ? t("dashboard.finishEdit") : t("dashboard.customize")}
            </button>
          </div>
        </div>
      </header>

      {hasChartWidgets && !editing ? <DashboardTimeRange range={dashTimeRange} /> : null}

      {layout === null ? (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--fg-muted)]">
          {t("dashboard.loadingYours")}
        </div>
      ) : (
        <OverviewDataProvider>
          <div className={overviewGridClass} data-summary-stack={DEFAULT_OVERVIEW_BLOCKS.slice(0, 3).every((id, i) => layout[i]?.ref === overviewRef(id) && layout[i].w === OVERVIEW_DEFAULT_WIDTH[id]) || undefined}>
            {layout.map((item, i) => {
              const ovId = overviewIdOf(item.ref);
              const wid = widgetIdOf(item.ref);
              const widget = wid ? widgets?.find((w) => w.id === wid) : undefined;
              const label = ovId ? t(OVERVIEW_BLOCK_LABEL[ovId]) : widget?.type ?? "";
              return (
                <div
                  key={item.ref}
                  data-block={ovId ?? undefined}
                  className={`${styles.gridCell} ${gridSpanClass(item.w)}${editing ? ` ${styles.gridCellEditing}` : ""}${dragFrom === i ? ` ${styles.gridCellDragging}` : ""}`}
                  draggable={editing}
                  onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; }}
                  onDragOver={(e) => { if (dragFrom != null) e.preventDefault(); }}
                  onDrop={(e) => { e.preventDefault(); if (dragFrom != null) moveLayoutItem(dragFrom, i); setDragFrom(null); }}
                  onDragEnd={() => setDragFrom(null)}
                >
                  {editing ? (
                    <div className={styles.cellTools}>
                      <span className={styles.dragHandle} aria-hidden title={t("dashboard.dragToMove")}>⋮⋮</span>
                      <button type="button" onClick={() => moveLayoutItem(i, i - 1)} disabled={i === 0} aria-label={`${label}: ${t("dashboard.moveUp")}`}>
                        <Icon name="chevronUp" size={14} className="-rotate-90" />
                      </button>
                      <button type="button" onClick={() => moveLayoutItem(i, i + 1)} disabled={i === layout.length - 1} aria-label={`${label}: ${t("dashboard.moveDown")}`}>
                        <Icon name="chevronUp" size={14} className="rotate-90" />
                      </button>
                      <div role="group" aria-label={t("dashboard.width")} className={styles.widthGroup}>
                        {GRID_WIDTHS.map((w) => (
                          <button key={w} type="button" aria-pressed={item.w === w} onClick={() => resizeLayoutItem(i, w)}>
                            {w === 4 ? "⅓" : w === 6 ? "½" : w === 8 ? "⅔" : "1"}
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => removeLayoutItem(i)} aria-label={`${label}: ${t("dashboard.removeWidget")}`}>
                        <Icon name="close" size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : null}
                  {ovId ? (
                    <OverviewBlock id={ovId} />
                  ) : widget ? (
                    <DeferredGuestChartMount heightPx={336} placeholderLabel={t("dashboard.loading")} rootMargin="200px">
                      <WidgetCard
                        widget={widget}
                        index={i}
                        total={layout.length}
                        editing={false}
                        favorites={favorites}
                        explorations={explorations}
                        syncChartTimeRange={syncChartTimeRange}
                        onMove={() => undefined}
                        onRemove={() => undefined}
                      />
                    </DeferredGuestChartMount>
                  ) : null}
                </div>
              );
            })}
            {editing ? (
              <button
                type="button"
                className={`${styles.addTile} ${gridSpanClass(4)}`}
                onClick={() => document.getElementById("dash-add")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                + {t("dashboard.addWidget")}
              </button>
            ) : null}
          </div>
        </OverviewDataProvider>
      )}

      {editing && widgets !== null && (
        <section id="dash-add" className={styles.addPanel} aria-labelledby="dash-add-h">
          <h2 id="dash-add-h">{t("dashboard.addWidget")}</h2>
          <div className={styles.addGroups}>
            <div>
              <h3>{t("dashboard.addOverview")}</h3>
              {hiddenBlocks.length === 0 ? <p>{t("dashboard.addAllPresent")}</p> : (
                <ul>
                  {hiddenBlocks.map((id) => (
                    <li key={id}><span>{t(OVERVIEW_BLOCK_LABEL[id])}</span><button type="button" onClick={() => addOverviewBlock(id)}>{t("dashboard.add")}</button></li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3>{t("dashboard.chartsAndAnalysis")}</h3>
              <ul>
                <li>
                  <span>{t("dashboard.addStatTile")}<small>{t("dashboard.addStatTileSub", { count: String(availableStatPages.length) })}</small></span>
                  <button type="button" onClick={() => { setAddWidgetTab("stats"); setAddWidgetOpen(true); }}>{t("dashboard.choose")}</button>
                </li>
                <li>
                  <span>{t("dashboard.ownAnalysis")}<small>{t("dashboard.addSavedSub", { count: String(availableExplorations.length) })}</small></span>
                  <button type="button" onClick={() => { setAddWidgetTab("explorations"); setAddWidgetOpen(true); }}>{t("dashboard.choose")}</button>
                </li>
                <li>
                  <span>{t("dashboard.myFavorites")}</span>
                  <button type="button" disabled={hasFavoritesWidget} onClick={() => addWidget({ id: makeId("fav"), type: "favorites" })}>{t("dashboard.add")}</button>
                </li>
                <li>
                  <span>{t("dashboard.gridMap")}</span>
                  <button type="button" disabled={hasMapWidget} onClick={() => addWidget({ id: makeId("map"), type: "map" })}>{t("dashboard.add")}</button>
                </li>
              </ul>
            </div>
          </div>
        </section>
      )}

      {addWidgetOpen && <DashboardAddWidgetModal
        open={addWidgetOpen}
        onClose={() => setAddWidgetOpen(false)}
        initialTab={addWidgetTab}
        statPageOptions={availableStatPages}
        explorations={availableExplorations}
        onAddStatPage={(href) =>
          addWidget({ id: makeId("statPage"), type: "statPage", href })
        }
        onAddExploration={(explorationId) =>
          addWidget({ id: makeId("exp"), type: "exploration", explorationId })
        }
      />}
    </div>
  );
}

function WidgetCard({
  widget,
  index,
  total,
  editing,
  favorites,
  explorations,
  syncChartTimeRange,
  onMove,
  onRemove,
}: {
  widget: DashboardWidget;
  index: number;
  total: number;
  editing: boolean;
  favorites: UserFavorite[];
  explorations: SavedExploration[];
  syncChartTimeRange: MultiSeriesSyncTimeRange;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (i: number) => void;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone } = useZone();
  const localizeDef = (def: ReturnType<typeof getStatWidgetById>) => def ? localizedDashboardStatWidget(def, locale, zone) : undefined;
  const statHref = widget.type === "statPage" ? widget.href : widget.type === "stat" ? getStatWidgetById(widget.statId)?.href : undefined;
  const availableForZone = !statHref || isDashboardStatAvailableForZone(statHref, zone);
  const renderBody = () => {
    if (!availableForZone) {
      return <p className="text-sm text-neutral-500 dark:text-neutral-400">{t("dashboard.statUnavailableForCountry", { country: zoneLabel(zone, locale) })}</p>;
    }
    if (widget.type === "favorites") {
      return <FavoritesWidget favorites={favorites} />;
    }
    if (widget.type === "stat") {
      const def = localizeDef(getStatWidgetById(widget.statId));
      if (!def) {
        return (
          <p className="text-xs text-neutral-500">
            {t("dashboard.unknownStatId", { id: widget.statId })}
          </p>
        );
      }
      return (
        <DashboardChart
          embedded
          title={def.title}
          series={def.series}
          leftAxisLabel={def.leftAxisLabel ?? "MW"}
          rightAxisLabel={def.rightAxisLabel ?? "MW"}
          heightPx={260}
          syncTimeRange={syncChartTimeRange}
        />
      );
    }
    if (widget.type === "statPage") {
      const navEntry = getStatisticsPageNavEntry(widget.href);
      const chartDef = localizeDef(getStatWidgetDefByHref(widget.href));
      const title = localizedPageTitle(widget.href, navEntry?.label ?? chartDef?.title ?? widget.href, locale, zone);
      if (chartDef) {
        return (
          <DashboardChart
            embedded
            title={title}
            series={chartDef.series}
            leftAxisLabel={chartDef.leftAxisLabel ?? "MW"}
            rightAxisLabel={chartDef.rightAxisLabel ?? "MW"}
            heightPx={260}
            syncTimeRange={syncChartTimeRange}
          />
        );
      }
      return <StatPageLinkTeaser href={dashboardStatisticsHref(widget.href, zone)} title={title} />;
    }
    if (widget.type === "exploration") {
      const exp = explorations.find((e) => e.id === widget.explorationId);
      return <ExplorationWidget id={widget.explorationId} name={exp?.name ?? t("dashboard.explorationDeleted")} />;
    }
    if (widget.type === "map") {
      return <MapWidget />;
    }
    return null;
  };

  const titleNode = (() => {
    if (widget.type === "favorites") {
      return (
        <Link
          href="/account"
          className="hover:underline"
          title={t("dashboard.accountPage")}
        >
          {t("dashboard.myFavorites")}
        </Link>
      );
    }
    if (widget.type === "stat") {
      const def = localizeDef(getStatWidgetById(widget.statId));
      if (!def) return widget.statId;
      return (
        <Link href={dashboardStatisticsHref(def.href, zone)} className="hover:underline">
          {def.title}
        </Link>
      );
    }
    if (widget.type === "statPage") {
      const navEntry = getStatisticsPageNavEntry(widget.href);
      const chartDef = localizeDef(getStatWidgetDefByHref(widget.href));
      const title = localizedPageTitle(widget.href, navEntry?.label ?? chartDef?.title ?? widget.href, locale, zone);
      return (
        <Link href={dashboardStatisticsHref(widget.href, zone)} className="hover:underline">
          {title}
        </Link>
      );
    }
    if (widget.type === "exploration") {
      const exp = explorations.find((e) => e.id === widget.explorationId);
      return (
        <Link
          href={`/analytics?exp=${encodeURIComponent(widget.explorationId)}`}
          className="hover:underline"
        >
          {exp?.name ?? t("dashboard.exploration")}
        </Link>
      );
    }
    if (widget.type === "map") {
      return (
        <Link href="/map" className="hover:underline">
          {t("dashboard.gridMap")}
        </Link>
      );
    }
    return null;
  })();

  const analyticsAction = (() => {
    if (!availableForZone) return null;
    if (widget.type === "stat") {
      const def = localizeDef(getStatWidgetById(widget.statId));
      if (!def) return null;
      return (
        <OpenInAnalyticsButton
          compact
          statHref={def.href}
          chartSeries={def.series}
        />
      );
    }
    if (widget.type === "statPage") {
      const chartDef = localizeDef(getStatWidgetDefByHref(widget.href));
      return (
        <OpenInAnalyticsButton
          compact
          statHref={widget.href}
          chartSeries={chartDef?.series}
        />
      );
    }
    if (widget.type === "exploration") {
      return (
        <AnalyticsIconLink href={`/analytics?exp=${encodeURIComponent(widget.explorationId)}`} />
      );
    }
    return null;
  })();

  return (
    <div className={`${styles.chartCard} ${styles.chartEmbed} min-h-[12rem]`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          {titleNode}
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {!editing ? analyticsAction : null}
        {editing && (
          <>
            <button
              type="button"
              onClick={() => onMove(index, -1)}
              disabled={index === 0}
              title={t("dashboard.moveUp")}
              className="rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
            >
              <Icon name="chevronUp" size={14} />
            </button>
            <button
              type="button"
              onClick={() => onMove(index, 1)}
              disabled={index === total - 1}
              title={t("dashboard.moveDown")}
              className="rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
            >
              <Icon name="chevronUp" size={14} className="rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(index)}
              title={t("dashboard.removeWidget")}
              className="rounded-md p-1 text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            >
              <Icon name="close" size={14} strokeWidth={1.75} />
            </button>
          </>
        )}
        </div>
      </div>
      {renderBody()}
    </div>
  );
}

function FavoritesWidget({ favorites }: { favorites: UserFavorite[] }) {
  const t = useTranslations();
  if (favorites.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        {t("dashboard.noFavorites")}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {favorites.slice(0, 12).map((f) => (
        <li key={f.id} className="py-1.5">
          <Link
            href={f.href}
            className="block truncate text-sm text-neutral-800 hover:underline dark:text-neutral-200"
          >
            {f.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function StatPageLinkTeaser({ href, title }: { href: string; title: string }) {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t("dashboard.statPageTeaser", { title })}
      </p>
      <Link
        href={href}
        className="inline-flex w-fit items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-800 transition-colors hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        {t("dashboard.openStatistics")}
        <span aria-hidden>→</span>
      </Link>
    </div>
  );
}

function ExplorationWidget({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t("dashboard.ownExploration", { name })}
      </p>
      <Link
        href={`/analytics?exp=${encodeURIComponent(id)}`}
        className="inline-flex w-fit items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-800 transition-colors hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        {t("dashboard.openInAnalytics")}
        <span aria-hidden>→</span>
      </Link>
    </div>
  );
}

function MapWidget() {
  const t = useTranslations();
  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* Stilisiertes Kartenvorschau-Panel */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-800" style={{ minHeight: 140 }}>
        <svg
          viewBox="0 0 240 140"
          className="absolute inset-0 h-full w-full text-neutral-400 opacity-40 dark:text-neutral-500 dark:opacity-30"
          aria-hidden
        >
          <line x1="0" y1="70" x2="240" y2="70" stroke="currentColor" strokeWidth="1" />
          <line x1="60" y1="0" x2="60" y2="140" stroke="currentColor" strokeWidth="1" />
          <line x1="180" y1="0" x2="180" y2="140" stroke="currentColor" strokeWidth="1" />
          <line x1="0" y1="35" x2="240" y2="35" stroke="currentColor" strokeWidth="0.5" />
          <line x1="0" y1="105" x2="240" y2="105" stroke="currentColor" strokeWidth="0.5" />
          <circle cx="60" cy="70" r="4" fill="currentColor" opacity="0.7" />
          <circle cx="120" cy="35" r="3" fill="currentColor" opacity="0.7" />
          <circle cx="180" cy="70" r="4" fill="currentColor" opacity="0.7" />
          <circle cx="120" cy="105" r="3" fill="currentColor" opacity="0.7" />
          <line x1="60" y1="70" x2="120" y2="35" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
          <line x1="120" y1="35" x2="180" y2="70" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
          <line x1="60" y1="70" x2="120" y2="105" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
          <line x1="120" y1="105" x2="180" y2="70" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
        </svg>
        <span className="relative rounded-full border border-neutral-200 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-300">
          {t("dashboard.live")}
        </span>
      </div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        {t("dashboard.mapWidgetDesc")}
      </p>
      <Link
        href="/map"
        className="inline-flex w-fit items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-800 transition-colors hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        {t("dashboard.openGridMap")}
        <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
