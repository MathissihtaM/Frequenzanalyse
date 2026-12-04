"use client";
import "@/lib/i18n/ns/dashboard";

import Link from "next/link";
import CountrySelector from "@/components/CountrySelector";
import { useZone } from "@/lib/zone/zone-context";
import { useStatisticsCombinedHiddenHrefs } from "@/lib/use-statistics-combined-hidden";
import { localizedStatTile } from "@/lib/i18n/statistics-i18n";
import { zoneLabel } from "@/lib/zone-labels";
import { useEffect, useMemo, useRef, useState } from "react";
import { useModalFocus } from "@/lib/use-modal-focus";

import {
  dashboardStatPagesForZone,
  getStatWidgetDefByHref,
  statWidgetPickerSubtitle,
  statWidgetPickerUnitBadge,
} from "@/lib/dashboard-widgets";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import {
  STATISTICS_DASHBOARD_SECTION_LABEL,
  STATISTICS_DASHBOARD_SECTION_ORDER,
  type StatisticsPageNavEntry,
} from "@/lib/statistics-sidebar-nav";
import type { SavedExploration } from "@/lib/user-data";

type Tab = "stats" | "explorations";

type Props = {
  open: boolean;
  onClose: () => void;
  initialTab: Tab;
  statPageOptions: StatisticsPageNavEntry[];
  explorations: SavedExploration[];
  onAddStatPage: (href: string) => void;
  onAddExploration: (explorationId: string) => void;
};

export default function DashboardAddWidgetModal({
  open,
  onClose,
  initialTab,
  statPageOptions,
  explorations,
  onAddStatPage,
  onAddExploration,
}: Props) {
  const t = useTranslations();
  const { zone, ready: zoneReady } = useZone();
  const { hidden } = useStatisticsCombinedHiddenHrefs();
  const { locale } = useLocale();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [statSearch, setStatSearch] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setStatSearch("");
  }, [open, initialTab]);

  const countryStatPages = useMemo(() => dashboardStatPagesForZone(statPageOptions, zone, hidden)
    .map((entry) => ({ ...entry, label: localizedStatTile(entry.href, locale, zone).title })),
  [statPageOptions, zone, hidden, locale]);

  const filteredStatPages = useMemo(() => {
    const q = statSearch.trim().toLocaleLowerCase(locale);
    return countryStatPages.filter((entry) => !q || entry.label.toLocaleLowerCase(locale).includes(q));
  }, [countryStatPages, statSearch, locale]);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-gray-50 dark:bg-gray-950"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-add-widget-title"
    >
      <div className="flex shrink-0 flex-col gap-3 border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2
            id="dashboard-add-widget-title"
            className="text-base font-semibold text-neutral-900 dark:text-neutral-100"
          >
            {t("dashboard.modalTitle")}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {t("dashboard.modalSubtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div
            className="flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-950"
            role="tablist"
            aria-label={t("dashboard.selectionType")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "stats"}
              onClick={() => setTab("stats")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === "stats"
                  ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-100"
                  : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
              }`}
            >
              {t("dashboard.statistics")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "explorations"}
              onClick={() => setTab("explorations")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === "explorations"
                  ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-100"
                  : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
              }`}
            >
              {t("dashboard.explorations")}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
            aria-label={t("common.close")}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-5 w-5"
            >
              <path d="M5 15L15 5M5 5l10 10" />
            </svg>
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-end gap-3 border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 sm:px-6">
        <CountrySelector id="dashboard-widget-country" allowAutomatic className="min-w-[220px]" />
        <p className="max-w-xl pb-1 text-xs text-neutral-500 dark:text-neutral-400">{t("dashboard.countrySelectionHint")}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {tab === "stats" ? (
          !zoneReady ? (
            <p className="p-4 text-sm text-neutral-500" role="status">{t("common.loading")}</p>
          ) : countryStatPages.length === 0 ? (
            <div className="mx-auto max-w-lg rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
              {t("dashboard.noStatsForCountry", { country: zoneLabel(zone, locale) })}
            </div>
          ) : (
            <div className="mx-auto max-w-5xl space-y-6">
              <label className="flex max-w-md flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                {t("dashboard.search")}
                <input
                  type="search"
                  data-modal-autofocus
                  value={statSearch}
                  onChange={(e) => setStatSearch(e.target.value)}
                  placeholder={t("dashboard.pageTitlePlaceholder")}
                  autoComplete="off"
                  spellCheck={false}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </label>

              {filteredStatPages.length === 0 ? (
                <div className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                  {t("dashboard.noSearchResults", { query: statSearch.trim() })}
                </div>
              ) : (
                <div className="space-y-8">
                  {STATISTICS_DASHBOARD_SECTION_ORDER.map((sectionId) => {
                    const opts = filteredStatPages.filter((e) => e.section === sectionId);
                    if (opts.length === 0) return null;
                    return (
                      <section key={sectionId}>
                        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          {localizedSectionLabel(sectionId, STATISTICS_DASHBOARD_SECTION_LABEL[sectionId], locale)}
                        </h3>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                          {opts.map((e) => {
                            const chartDef = getStatWidgetDefByHref(e.href);
                            const subtitle = chartDef
                              ? localizedStatTile(e.href, locale, zone).subtitle ?? statWidgetPickerSubtitle(chartDef, locale)
                              : t("dashboard.interactiveChart");
                            const badge = chartDef
                              ? statWidgetPickerUnitBadge(chartDef, locale)
                              : t("dashboard.statisticsBadge");
                            return (
                              <button
                                key={e.href}
                                type="button"
                                onClick={() => {
                                  onAddStatPage(e.href);
                                  onClose();
                                }}
                                className="flex flex-col items-start gap-1 rounded-xl border border-neutral-200 bg-white p-3 text-left shadow-sm transition-all hover:border-neutral-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700"
                              >
                                <span className="font-medium text-neutral-900 dark:text-neutral-100">
                                  {e.label}
                                </span>
                                <span className="line-clamp-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {subtitle}
                                </span>
                                <span className="mt-1 inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                                  {badge}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )
        ) : explorations.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            <p className="mb-3">{t("dashboard.noSavedExplorations")}</p>
            <Link
              href="/analytics"
              className="font-medium text-neutral-900 underline dark:text-neutral-100"
              onClick={onClose}
            >
              {t("dashboard.createInAnalytics")}
            </Link>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-3">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {t("dashboard.savedInAnalytics")}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {explorations.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    onAddExploration(e.id);
                    onClose();
                  }}
                  className="flex flex-col items-start gap-1 rounded-xl border border-neutral-200 bg-white p-3 text-left shadow-sm transition-all hover:border-neutral-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700"
                >
                  <span className="font-medium text-neutral-900 dark:text-neutral-100">{e.name}</span>
                  <span className="line-clamp-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    {e.config.series.length}{" "}
                    {e.config.series.length === 1
                      ? t("dashboard.variable")
                      : t("dashboard.variables")}
                    {e.config.series.some((s) => s.sources.length > 1 || s.sourceFormula.trim())
                      ? ` · ${t("dashboard.combination")}`
                      : ""}
                  </span>
                  <span className="mt-1 inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                    {t("dashboard.explorationBadge")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
