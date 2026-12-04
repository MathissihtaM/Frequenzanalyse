"use client";
import "@/lib/i18n/ns/map";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { formatMw } from "@/lib/i18n/format";
import { preloadMessages } from "@/lib/i18n/messages.generated";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { navLabelByHref, translateNavLabel } from "@/lib/i18n/nav-labels.generated";
import { scoreStatisticsPage } from "@/lib/statistics-command-search";
import { filterStatisticsNavByHiddenHrefs } from "@/lib/filter-statistics-nav";
import { useStatisticsCombinedHiddenHrefs } from "@/lib/use-statistics-combined-hidden";
import { useAuth } from "@/lib/auth-context";
import { getFirebaseApp } from "@/lib/firebase";
import { buildMapFlyToUrl } from "@/lib/map-fly-to-url";
import { searchMastrPlants, type MastrPlantSearchHit } from "@/lib/mastr-plant-search";
import {
  flattenStatisticsPages,
  sectionLabel,
  statisticsNavRoot,
} from "@/lib/statistics-sidebar-nav";
import type { SavedThematicMap } from "@/lib/thematic-maps/types";
import {
  buildUserMapViewPath,
  subscribeExplorations,
  subscribeUserMaps,
  type SavedExploration,
} from "@/lib/user-data";

type Props = {
  open: boolean;
  onClose: () => void;
};

const NAV_ITEM_DEFS = [
  { labelKey: "common.dashboard" as const, href: "/dashboard", keywords: "dashboard start übersicht home" },
  { labelKey: "common.gridMap" as const, href: "/map", keywords: "netzkarte karte map stromnetz grid" },
  { labelKey: "map.redispatchMapTitle" as const, href: "/maps/redispatch", keywords: "redispatch karte map netzengpass netztransparenz" },
  { labelKey: "common.maps" as const, href: "/maps", keywords: "maps thematisch wind pv karten" },
  { labelKey: "common.analytics" as const, href: "/analytics", keywords: "analytics explorer auswertung" },
  { labelKey: "common.statistics" as const, href: "/statistics", keywords: "statistiken statistik charts daten statistics" },
] as const;

type CmdItem =
  | { kind: "nav"; id: string; label: string; href: string; section: string }
  | { kind: "userMap"; id: string; label: string; href: string; section: string; sub: string }
  | {
      kind: "exploration";
      id: string;
      label: string;
      href: string;
      section: string;
      sub: string;
    }
  | { kind: "page"; id: string; label: string; href: string; section: string }
  | {
      kind: "plant";
      id: string;
      label: string;
      href: string;
      section: string;
      hit: MastrPlantSearchHit;
    };

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

function scoreText(label: string, q: string, extra = ""): number {
  if (!q) return 0;
  const labelL = label.toLowerCase();
  const extraL = extra.toLowerCase();
  if (labelL === q) return 100;
  if (labelL.startsWith(q)) return 80;
  if (labelL.includes(q)) return 60;
  if (extraL.includes(q)) return 40;
  return 0;
}

function formatPlantSubline(hit: MastrPlantSearchHit): string {
  const parts: string[] = [];
  if (hit.bruttoKw != null) {
    parts.push(
      `${formatMw(hit.bruttoKw / 1000)}`,
    );
  }
  parts.push(hit.energyType);
  return parts.join(" · ");
}

function formatUserMapSubline(map: SavedThematicMap, fallback: string): string {
  const bits: string[] = [];
  if (map.title?.trim()) bits.push(map.title.trim());
  if (map.energyType) bits.push(map.energyType);
  return bits.length > 0 ? bits.join(" · ") : fallback;
}


export default function StatisticsCommandPalette({ open, onClose }: Props) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const { locale } = useLocale();
  const { hidden, loaded } = useStatisticsCombinedHiddenHrefs();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [plantHits, setPlantHits] = useState<MastrPlantSearchHit[]>([]);
  const [plantLoading, setPlantLoading] = useState(false);
  const [userMaps, setUserMaps] = useState<SavedThematicMap[] | null>(null);
  const [explorations, setExplorations] = useState<SavedExploration[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const plantTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasFirebaseConfig = useMemo(
    () =>
      Boolean(
        typeof process !== "undefined" &&
          process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      ),
    [],
  );

  const pages = useMemo(() => {
    const root = loaded ? filterStatisticsNavByHiddenHrefs(statisticsNavRoot, hidden) : statisticsNavRoot;
    return flattenStatisticsPages(root);
  }, [hidden, loaded]);

  useEffect(() => {
    if (!open || !user) {
      setUserMaps(null);
      setExplorations(null);
      return;
    }
    const unsubMaps = subscribeUserMaps(user.uid, setUserMaps);
    const unsubExp = subscribeExplorations(user.uid, setExplorations);
    return () => {
      unsubMaps();
      unsubExp();
    };
  }, [open, user]);

  const results = useMemo((): CmdItem[] => {
    const q = normalizeQuery(query);
    const out: CmdItem[] = [];
    const sortLocale = locale;

    const navScored = NAV_ITEM_DEFS.map((n) => ({
      n,
      label: t(n.labelKey),
      score: q ? scoreText(t(n.labelKey), q, n.keywords) : 100,
    }))
      .filter((x) => (q ? x.score > 0 : true))
      .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, sortLocale));

    for (const { n, label } of navScored) {
      out.push({
        kind: "nav",
        id: `nav:${n.href}`,
        label,
        href: n.href,
        section: t("commandPalette.sectionNavigation"),
      });
    }

    if (user && userMaps) {
      const mapScored = userMaps
        .map((m) => ({
          m,
          score: q ? scoreText(m.name, q, "karte map thematisch eigen") : 100,
        }))
        .filter((x) => (q ? x.score > 0 : true))
        .sort((a, b) => b.score - a.score || a.m.name.localeCompare(b.m.name, sortLocale))
        .slice(0, q ? 8 : 5);

      for (const { m } of mapScored) {
        out.push({
          kind: "userMap",
          id: `umap:${m.id}`,
          label: m.name,
          href: buildUserMapViewPath(user.uid, m.id),
          section: t("commandPalette.sectionMyMaps"),
          sub: formatUserMapSubline(m, t("commandPalette.ownMapFallback")),
        });
      }
    }

    if (user && explorations) {
      const expScored = explorations
        .map((e) => ({
          e,
          score: q ? scoreText(e.name, q, "analytics auswertung eigen") : 100,
        }))
        .filter((x) => (q ? x.score > 0 : true))
        .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name, sortLocale))
        .slice(0, q ? 8 : 5);

      for (const { e } of expScored) {
        out.push({
          kind: "exploration",
          id: `exp:${e.id}`,
          label: e.name,
          href: `/analytics?exp=${encodeURIComponent(e.id)}`,
          section: t("commandPalette.sectionMyExplorations"),
          sub: t("account.seriesCount", { count: e.config.series.length }),
        });
      }
    }

    const pageScored = (q
      ? pages
          .map((p) => ({ page: p, score: scoreStatisticsPage(p, q, locale) }))
          .filter((x) => x.score > 0)
          .sort(
            (a, b) =>
              b.score - a.score ||
              navLabelByHref(a.page.href, locale, a.page.label).localeCompare(
                navLabelByHref(b.page.href, locale, b.page.label),
                sortLocale,
              ),
          )
      : pages.slice(0, 8).map((page) => ({ page, score: 0 }))
    ).slice(0, 12);

    for (const { page } of pageScored) {
      out.push({
        kind: "page",
        id: `page:${page.href}`,
        label: navLabelByHref(page.href, locale, page.label),
        href: page.href,
        section: translateNavLabel(sectionLabel(page.section), locale),
      });
    }

    for (const hit of plantHits) {
      out.push({
        kind: "plant",
        id: `plant:${hit.collectionId}:${hit.id}`,
        label: hit.name,
        href: buildMapFlyToUrl({ lat: hit.lat, lon: hit.lon, q: hit.name }),
        section: t("commandPalette.sectionPlants"),
        hit,
      });
    }

    return out;
  }, [pages, query, plantHits, user, userMaps, explorations, locale, t]);

  useEffect(() => {
    if (open) {
      const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery("");
      setActiveIdx(0);
      setPlantHits([]);
      setPlantLoading(false);
      const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
      return () => {
        window.clearTimeout(focusTimer);
        if (previousFocus?.isConnected) previousFocus.focus();
      };
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (plantTimerRef.current) clearTimeout(plantTimerRef.current);
    const q = query.trim();
    if (!open || q.length < 2 || !hasFirebaseConfig || !getFirebaseApp()) {
      setPlantHits([]);
      setPlantLoading(false);
      return;
    }

    setPlantLoading(true);
    let cancelled = false;
    plantTimerRef.current = setTimeout(() => {
      void searchMastrPlants(q, { maxCollections: 5, maxResults: 5 })
        .then((hits) => { if (!cancelled) setPlantHits(hits); })
        .catch(() => { if (!cancelled) setPlantHits([]); })
        .finally(() => { if (!cancelled) setPlantLoading(false); });
    }, 400);

    return () => {
      cancelled = true;
      if (plantTimerRef.current) clearTimeout(plantTimerRef.current);
    };
  }, [open, query, hasFirebaseConfig]);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLElement>(`[data-result-index="${activeIdx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIdx]);

  const pick = useCallback(
    (item: CmdItem) => {
      onClose();
      preloadMessages();
      router.push(item.href);
    },
    [onClose, router],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" && results[activeIdx]) {
        e.preventDefault();
        pick(results[activeIdx]!);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, results, activeIdx, pick]);

  if (!open) return null;

  let lastSection: string | null = null;

  return (
    <div className="stat-cmd-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="stat-cmd"
        role="dialog"
        aria-modal="true"
        aria-label={t("commandPalette.dialogLabel")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="stat-cmd-head">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            className="stat-cmd-input"
            placeholder={t("commandPalette.placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            role="combobox"
            aria-label={t("commandPalette.dialogLabel")}
            aria-expanded="true"
            aria-controls={resultsId}
            aria-activedescendant={results[activeIdx] ? `${resultsId}-option-${activeIdx}` : undefined}
            aria-autocomplete="list"
          />
          <kbd className="stat-cmd-kbd">Esc</kbd>
        </div>
        <ul id={resultsId} className="stat-cmd-list" role="listbox" aria-label={t("commandPalette.dialogLabel")}>
          {results.length === 0 && !plantLoading ? (
            <li className="stat-cmd-empty">{t("commandPalette.noResults")}</li>
          ) : (
            results.map((item, i) => {
              const showSection = item.section !== lastSection;
              if (showSection) lastSection = item.section;
              return (
                <li key={item.id} className="stat-cmd-list-entry" role="presentation">
                  {showSection ? (
                    <p className="stat-cmd-section" aria-hidden>
                      {item.section}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    id={`${resultsId}-option-${i}`}
                    data-result-index={i}
                    tabIndex={-1}
                    role="option"
                    aria-selected={i === activeIdx}
                    className={[
                      "stat-cmd-item",
                      item.kind === "plant" ? "stat-cmd-item--plant" : "",
                      item.kind === "userMap" ? "stat-cmd-item--user-map" : "",
                      item.kind === "exploration" ? "stat-cmd-item--exploration" : "",
                      i === activeIdx ? "stat-cmd-item--active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onMouseEnter={() => setActiveIdx(i)}
                    onClick={() => pick(item)}
                  >
                    <span className="stat-cmd-item-main">
                      <span className="stat-cmd-item-label">{item.label}</span>
                      {item.kind === "plant" ? (
                        <span className="stat-cmd-item-sub">{formatPlantSubline(item.hit)}</span>
                      ) : null}
                      {item.kind === "userMap" ? (
                        <span className="stat-cmd-item-sub">{item.sub}</span>
                      ) : null}
                      {item.kind === "exploration" ? (
                        <span className="stat-cmd-item-sub">{item.sub}</span>
                      ) : null}
                    </span>
                    {item.kind === "page" ? (
                      <span className="stat-cmd-item-sec">{item.section}</span>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
          {plantLoading ? (
            <li className="stat-cmd-empty stat-cmd-empty--loading">{t("commandPalette.searchingPlants")}</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

export { useStatisticsCommandPaletteShortcut } from "@/components/statistics/use-command-palette-shortcut";
