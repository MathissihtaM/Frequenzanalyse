import { isRetiredOperator, migrateSavedEvaluation } from "./retired-operators.mjs";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";

import type { ExplorerChartType } from "@/components/explorer/ChartTypeSelector";
import { parseLayout, type LayoutItem } from "@/lib/dashboard-layout";
import { parseOverviewBlocks, type OverviewBlockId } from "@/lib/dashboard-overview";
import type { DiurnalPeriod } from "@/lib/explorer-diurnal";
import type {
  ExplorerPipelineStep,
  ExplorerSeriesConfig,
  ExplorerVariableSource,
} from "@/lib/explorer-types";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { translate } from "@/lib/i18n/translate";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { defaultDashboardStatWidgets } from "@/lib/dashboard-widgets";
import { catalogIdForZone, zoneFromCatalogId } from "@/lib/catalog-zone";
import { getFirestoreDb } from "@/lib/firebase";
import type { DashboardTimeRangePersisted, RangePresetId } from "@/lib/time-range-filter";
import { DEFAULT_DASHBOARD_TIME_RANGE, MS_DAY } from "@/lib/time-range-filter";
import type {
  HexbinAggregate,
  SavedThematicMap,
  ThematicMapConfig,
  MapsSidebarPrefs,
  VizDisplayMode,
} from "@/lib/thematic-maps/types";
import { normalizeThematicMapConfig } from "@/lib/thematic-maps/thematic-config-core";
import { defaultMapsSidebarOrder } from "@/lib/maps-sidebar-entries";

/**
 * Datenmodell für persönliche Account-Daten in Firestore unter
 * `/users/{uid}/favorites/{favoriteId}`,
 * `/users/{uid}/explorations/{exploId}` und
 * `/users/{uid}/dashboard/main` (Dokument).
 *
 * Sicherheitsregeln in `firestore.rules`: Nur eingeloggter User darf
 * eigene Daten lesen/schreiben.
 */

export type UserFavorite = {
  id: string;
  href: string;
  label: string;
  /** ISO-Timestamp; Anzeige sortiert nach addedAt absteigend. */
  addedAt: string;
};

/** Analytics chart area: Zeitreihe, Tagesschnitt (Mittel je Uhrzeit), Dauerlinie, x–y oder 3-D z(x,y). */
export type ExplorerPlotMode = "time" | "diurnal" | "duration" | "xy" | "xyz";

/** x–y diagram: regression overlay (none / linear / LOESS curve). */
export type ExplorerXYFitMode = "off" | "line" | "curve";

/** z(x,y) 3-D diagram: plane, quadratic surface, or 2D LOESS (like xy „Kurve“). */
export type ExplorerXYZFitMode = "plane" | "surface" | "loess";

export type SavedExplorationConfig = {
  measurementRunIds?: string[];
  hiddenSeriesNames?: string[];
  /** Variables (each may bundle several catalog sources + optional combining formula). */
  series: ExplorerSeriesConfig[];
  chartType: ExplorerChartType;
  presetId: RangePresetId;
  customStartStr: string;
  customEndStr: string;
  /** Active visualization tab (`diurnal` = Tagesschnitt / Mittel je Uhrzeit). */
  plotMode: ExplorerPlotMode;
  /** Tagesschnitt: Median zusätzlich zum Mittelwert. */
  diurnalShowMedian?: boolean;
  /** Tagesschnitt: Stützpunkte der Profilkurven anzeigen. */
  diurnalShowPoints?: boolean;
  /** Tagesschnitt: Mittelung über Kalendertag, -woche oder -monat. */
  diurnalPeriod?: DiurnalPeriod;
  /** Tagesschnitt: zentrale Anteilsintervalle in % (z. B. 90, 80) — je Uhrzeit Perzentilband. */
  diurnalCentralPercents?: number[];
  /** Variable name or `__formula__` for x-axis in x–y mode; persisted strings validated at runtime. */
  xyAxisX: string;
  xyAxisY: string;
  xyFitMode: ExplorerXYFitMode;
  /** Axes for z(x,y) 3-D mode; persisted strings validated at runtime. */
  xyzAxisX: string;
  xyzAxisY: string;
  xyzAxisZ: string;
  xyzFitMode: ExplorerXYZFitMode;
};

export type SavedExploration = {
  id: string;
  name: string;
  config: SavedExplorationConfig;
  /** ISO-Timestamp. */
  savedAt: string;
};

export type DashboardWidget =
  | { id: string; type: "stat"; statId: string }
  /** Beliebige Statistik-Route wie in der Sidebar (`/statistics/…`). */
  | { id: string; type: "statPage"; href: string }
  | { id: string; type: "exploration"; explorationId: string }
  | { id: string; type: "favorites" }
  /** Direkter Link zur interaktiven Netzkarte. */
  | { id: string; type: "map" };

export type DashboardConfig = {
  widgets: DashboardWidget[];
  /** ISO-Timestamp. */
  updatedAt: string;
  /** Gespeicherter Chart-Zeitraum (fehlend bei älteren Dokumenten). */
  timeRange?: DashboardTimeRangePersisted;
  /** Earlier preview format: visible overview cards in order; used when `layout` is missing. */
  overview?: OverviewBlockId[];
  /** One grid of overview cards and widgets with widths; missing = default (live site never writes it). */
  layout?: LayoutItem[];
};

function defaultDashboard(zone: string = DEFAULT_ZONE): DashboardConfig {
  return {
    widgets: [
      ...defaultDashboardStatWidgets(zone).map((def): DashboardWidget => ({
        id: `stat-default-${def.id}`, type: "stat", statId: def.id,
      })),
      { id: "fav-default", type: "favorites" },
    ],
    updatedAt: new Date(0).toISOString(),
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function requireDb(): Firestore {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error(translate("errors.dataUnreachable", getClientLocale()));
  }
  return db;
}

function favoritesCol(uid: string) {
  return collection(requireDb(), "users", uid, "favorites");
}
function explorationsCol(uid: string) {
  return collection(requireDb(), "users", uid, "explorations");
}
function dashboardDoc(uid: string) {
  return doc(requireDb(), "users", uid, "dashboard", "main");
}

export function favoriteIdForHref(href: string): string {
  // Firestore-Doc-IDs dürfen kein "/" enthalten → ersetzen.
  return href.replace(/\//g, "_") || "_root";
}

export async function listFavorites(uid: string): Promise<UserFavorite[]> {
  const snap = await getDocs(query(favoritesCol(uid), orderBy("addedAt", "desc")));
  return snap.docs.map((d) => normalizeFavorite(d.id, d.data()));
}

export function subscribeFavorites(
  uid: string,
  cb: (items: UserFavorite[]) => void,
): Unsubscribe {
  return onSnapshot(query(favoritesCol(uid), orderBy("addedAt", "desc")), (snap) => {
    cb(snap.docs.map((d) => normalizeFavorite(d.id, d.data())));
  });
}

export async function addFavorite(
  uid: string,
  href: string,
  label: string,
): Promise<UserFavorite> {
  const id = favoriteIdForHref(href);
  const data = { href, label, addedAt: nowIso(), createdAt: serverTimestamp() };
  await setDoc(doc(favoritesCol(uid), id), data);
  return { id, href, label, addedAt: data.addedAt };
}

export async function removeFavorite(uid: string, href: string): Promise<void> {
  const id = favoriteIdForHref(href);
  await deleteDoc(doc(favoritesCol(uid), id));
}

function normalizeFavorite(id: string, data: Record<string, unknown>): UserFavorite {
  return {
    id,
    href: typeof data.href === "string" ? data.href : "",
    label: typeof data.label === "string" ? data.label : id,
    addedAt: typeof data.addedAt === "string" ? data.addedAt : new Date(0).toISOString(),
  };
}

export async function listExplorations(uid: string): Promise<SavedExploration[]> {
  const snap = await getDocs(query(explorationsCol(uid), orderBy("savedAt", "desc")));
  return snap.docs.map((d) => normalizeExploration(d.id, d.data()));
}

export function subscribeExplorations(
  uid: string,
  cb: (items: SavedExploration[]) => void,
): Unsubscribe {
  return onSnapshot(query(explorationsCol(uid), orderBy("savedAt", "desc")), (snap) => {
    cb(snap.docs.map((d) => normalizeExploration(d.id, d.data())));
  });
}

export async function getExploration(
  uid: string,
  id: string,
): Promise<SavedExploration | null> {
  const ref = doc(explorationsCol(uid), id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return normalizeExploration(snap.id, snap.data());
}

export async function saveExploration(
  uid: string,
  name: string,
  config: SavedExplorationConfig,
  /** Wenn gesetzt, wird das vorhandene Dokument überschrieben (Update). */
  id?: string,
): Promise<SavedExploration> {
  const docId = id ?? cryptoRandomId();
  const data = {
    name,
    config,
    savedAt: nowIso(),
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(explorationsCol(uid), docId), data);
  return { id: docId, name, config, savedAt: data.savedAt };
}

export async function deleteExploration(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(explorationsCol(uid), id));
}

function normalizePipelineStep(x: unknown): ExplorerPipelineStep | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.operatorId !== "string") return null;
  if (isRetiredOperator(o.operatorId)) return null;
  const params: Record<string, number> = {};
  if (o.params && typeof o.params === "object") {
    for (const [k, v] of Object.entries(o.params as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) params[k] = v;
    }
  }
  return { operatorId: o.operatorId, params };
}

function normalizeExplorerVariableSource(
  x: unknown,
  fallbackZone: string = DEFAULT_ZONE,
): ExplorerVariableSource | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.catalogId !== "string" || !o.catalogId) return null;
  const pipeline = Array.isArray(o.pipeline)
    ? o.pipeline.map(normalizePipelineStep).filter((s): s is ExplorerPipelineStep => s != null)
    : [];
  const zone =
    typeof o.zone === "string" && o.zone.trim()
      ? o.zone.trim()
      : zoneFromCatalogId(o.catalogId) || fallbackZone;
  return { catalogId: o.catalogId, zone, pipeline,
    ...(typeof o.formulaName === "string" && o.formulaName.trim() ? { formulaName: o.formulaName.trim() } : {}),
  };
}

/** Maps Firestore series entries; legacy rows used top-level `catalogId` + global `pipelines`. */
function normalizeExplorerSeriesConfig(
  item: unknown,
  legacyPipelines: Record<string, ExplorerPipelineStep[]>,
): ExplorerSeriesConfig | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  const variableName =
    typeof o.variableName === "string" && o.variableName.trim() ? o.variableName.trim() : "";
  if (!variableName) return null;
  const color = typeof o.color === "string" && o.color.trim() ? o.color.trim() : "#6366f1";
  const displayNameRaw = typeof o.displayName === "string" ? o.displayName.trim() : "";
  const displayName = displayNameRaw || variableName;
  const sourceFormula = typeof o.sourceFormula === "string" ? o.sourceFormula : "";
  const legacyZone =
    typeof o.zone === "string" && o.zone.trim() ? o.zone.trim() : DEFAULT_ZONE;

  if (Array.isArray(o.sources)) {
    const sources = o.sources
      .map((item) => normalizeExplorerVariableSource(item, legacyZone))
      .filter((s): s is ExplorerVariableSource => s != null);
    if (sources.length === 0) return null;
    const resultPipeline = Array.isArray(o.resultPipeline)
      ? o.resultPipeline.map(normalizePipelineStep).filter((step): step is ExplorerPipelineStep => step != null) : [];
    return { sources, sourceFormula, resultPipeline, variableName, displayName, color };
  }

  if (typeof o.catalogId === "string" && o.catalogId) {
    const pipe = legacyPipelines[variableName] ?? [];
    return {
      sources: [
        {
          catalogId: catalogIdForZone(o.catalogId, legacyZone),
          zone: legacyZone,
          pipeline: pipe,
        },
      ],
      sourceFormula: "",
      variableName,
      displayName,
      color,
    };
  }
  return null;
}

function normalizeExploration(id: string, data: Record<string, unknown>): SavedExploration {
  data = migrateSavedEvaluation(data);
  const cfg = (data.config ?? {}) as Partial<SavedExplorationConfig> & {
    selectedIds?: unknown;
    pipelines?: unknown;
    formula?: unknown;
  };
  const legacyPipelines =
    cfg.pipelines && typeof cfg.pipelines === "object"
      ? (cfg.pipelines as Record<string, ExplorerPipelineStep[]>)
      : {};
  const seriesRaw = Array.isArray(cfg.series) ? cfg.series : [];
  const seriesFromFirestore = seriesRaw
    .map((item) => normalizeExplorerSeriesConfig(item, legacyPipelines))
    .filter((s): s is ExplorerSeriesConfig => s != null);
  return {
    id,
    name: typeof data.name === "string" ? data.name : "Ohne Titel",
    config: {
      series: seriesFromFirestore,
      ...(Array.isArray(cfg.measurementRunIds) ? {measurementRunIds: cfg.measurementRunIds.filter((v): v is string => typeof v === "string")} : {}),
      chartType: (cfg.chartType as ExplorerChartType) ?? "line",
      presetId: (cfg.presetId as RangePresetId) ?? "30d",
      customStartStr: typeof cfg.customStartStr === "string" ? cfg.customStartStr : "",
      customEndStr: typeof cfg.customEndStr === "string" ? cfg.customEndStr : "",
      plotMode:
        cfg.plotMode === "xy"
          ? "xy"
          : cfg.plotMode === "xyz"
            ? "xyz"
            : cfg.plotMode === "diurnal"
              ? "diurnal"
              : cfg.plotMode === "duration"
                ? "duration"
                : "time",
      xyAxisX: typeof cfg.xyAxisX === "string" ? cfg.xyAxisX : "",
      xyAxisY: typeof cfg.xyAxisY === "string" ? cfg.xyAxisY : "",
      xyFitMode:
        cfg.xyFitMode === "line" || cfg.xyFitMode === "curve" || cfg.xyFitMode === "off"
          ? cfg.xyFitMode
          : "off",
      xyzAxisX: typeof cfg.xyzAxisX === "string" ? cfg.xyzAxisX : "",
      xyzAxisY: typeof cfg.xyzAxisY === "string" ? cfg.xyzAxisY : "",
      xyzAxisZ: typeof cfg.xyzAxisZ === "string" ? cfg.xyzAxisZ : "",
      xyzFitMode:
        cfg.xyzFitMode === "surface"
          ? "surface"
          : cfg.xyzFitMode === "loess"
            ? "loess"
            : "plane",
      diurnalShowMedian: typeof cfg.diurnalShowMedian === "boolean" ? cfg.diurnalShowMedian : false,
      diurnalShowPoints: cfg.diurnalShowPoints === true,
      diurnalPeriod:
        cfg.diurnalPeriod === "week" || cfg.diurnalPeriod === "month" ? cfg.diurnalPeriod : "day",
      diurnalCentralPercents: Array.isArray(cfg.diurnalCentralPercents)
        ? cfg.diurnalCentralPercents.filter(
            (x): x is number => typeof x === "number" && Number.isFinite(x) && x > 0 && x < 100,
          )
        : [],
    },
    savedAt: typeof data.savedAt === "string" ? data.savedAt : new Date(0).toISOString(),
  };
}

function parseDashboardTimeRange(raw: unknown): DashboardTimeRangePersisted | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const pid = o.presetId;
  if (
    pid === "24h" ||
    pid === "7d" ||
    pid === "30d" ||
    pid === "90d" ||
    pid === "all"
  ) {
    return { presetId: pid };
  }
  if (pid === "custom") {
    const cw = o.customWindowMs;
    const customWindowMs =
      typeof cw === "number" && Number.isFinite(cw) && cw >= 60_000 ? cw : 7 * MS_DAY;
    return { presetId: "custom", customWindowMs };
  }
  return undefined;
}

export async function getDashboard(uid: string, zone: string = DEFAULT_ZONE): Promise<DashboardConfig> {
  const snap = await getDoc(dashboardDoc(uid));
  if (!snap.exists()) return defaultDashboard(zone);
  const data = snap.data();
  const widgets = Array.isArray(data.widgets) ? (data.widgets as DashboardWidget[]) : [];
  return {
    widgets,
    updatedAt:
      typeof data.updatedAt === "string" ? data.updatedAt : new Date(0).toISOString(),
    timeRange: parseDashboardTimeRange(data.timeRange),
    overview: parseOverviewBlocks(data.overview),
    layout: parseLayout(data.layout),
  };
}

export function subscribeDashboard(
  uid: string,
  cb: (cfg: DashboardConfig) => void,
  zone: string = DEFAULT_ZONE,
): Unsubscribe {
  return onSnapshot(dashboardDoc(uid), (snap) => {
    if (!snap.exists()) {
      cb(defaultDashboard(zone));
      return;
    }
    const data = snap.data();
    cb({
      widgets: Array.isArray(data.widgets) ? (data.widgets as DashboardWidget[]) : [],
      updatedAt:
        typeof data.updatedAt === "string" ? data.updatedAt : new Date(0).toISOString(),
      timeRange: parseDashboardTimeRange(data.timeRange),
      overview: parseOverviewBlocks(data.overview),
      layout: parseLayout(data.layout),
    });
  });
}

export async function saveDashboard(
  uid: string,
  widgets: DashboardWidget[],
  timeRange: DashboardTimeRangePersisted = DEFAULT_DASHBOARD_TIME_RANGE,
  layout?: LayoutItem[],
): Promise<void> {
  const plain = JSON.parse(JSON.stringify(widgets)) as DashboardWidget[];
  await setDoc(dashboardDoc(uid), {
    widgets: plain,
    updatedAt: nowIso(),
    timeRange,
    ...(layout ? { layout: layout.map(({ ref, w }) => ({ ref, w })) } : {}),
  });
}

function cryptoRandomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function mapsCol(uid: string) {
  return collection(requireDb(), "users", uid, "maps");
}

function mapDoc(uid: string, mapId: string) {
  return doc(requireDb(), "users", uid, "maps", mapId);
}

function mapsSidebarPrefsDoc(uid: string) {
  return doc(requireDb(), "users", uid, "preferences", "mapsSidebar");
}

export function sortMapsForSidebar(
  maps: SavedThematicMap[],
  order: string[] | null | undefined,
): SavedThematicMap[] {
  if (!order?.length) {
    return [...maps].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...maps].sort((a, b) => {
    const rankA = rank.get(a.id);
    const rankB = rank.get(b.id);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return b.savedAt.localeCompare(a.savedAt);
  });
}

export function subscribeMapsSidebarPrefs(
  uid: string,
  cb: (prefs: MapsSidebarPrefs | null) => void,
): Unsubscribe {
  return onSnapshot(mapsSidebarPrefsDoc(uid), (snap) => {
    if (!snap.exists()) {
      cb(null);
      return;
    }
    const data = snap.data();
    cb({
      order: Array.isArray(data.order)
        ? data.order.filter((id): id is string => typeof id === "string")
        : [],
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date(0).toISOString(),
    });
  });
}

export async function saveMapsSidebarOrder(uid: string, order: string[]): Promise<void> {
  await setDoc(mapsSidebarPrefsDoc(uid), {
    order,
    updatedAt: nowIso(),
  });
}

async function appendMapToSidebarOrder(uid: string, mapId: string): Promise<void> {
  const prefsSnap = await getDoc(mapsSidebarPrefsDoc(uid));
  const order = prefsSnap.exists()
    ? (prefsSnap.data().order as unknown[] | undefined)?.filter(
        (id): id is string => typeof id === "string",
      ) ?? []
    : null;
  if (order !== null && order.includes(mapId)) return;
  const next =
    order === null
      ? defaultMapsSidebarOrder([mapId])
      : order.includes(mapId)
        ? order
        : [...order, mapId];
  await saveMapsSidebarOrder(uid, next);
}

function normalizeThematicMap(
  id: string,
  data: Record<string, unknown>,
  ownerUid?: string,
): SavedThematicMap {
  const config = (data.config ?? data) as Record<string, unknown>;
  const displayMode =
    config.displayMode === "hexbin" || config.displayMode === "points"
      ? (config.displayMode as VizDisplayMode)
      : undefined;
  const hexbinAggregate =
    config.hexbinAggregate === "mean" ||
    config.hexbinAggregate === "median" ||
    config.hexbinAggregate === "sum"
      ? (config.hexbinAggregate as HexbinAggregate)
      : undefined;
  const windLocationScope =
    config.windLocationScope === "land" || config.windLocationScope === "sea" || config.windLocationScope === "both"
      ? (config.windLocationScope as SavedThematicMap["windLocationScope"])
      : undefined;

  const rawCategoryColor = config.categoryColor as Record<string, unknown> | undefined;
  const categoryColor =
    rawCategoryColor &&
    typeof rawCategoryColor === "object" &&
    typeof rawCategoryColor.field === "string" &&
    Array.isArray(rawCategoryColor.categories)
      ? (rawCategoryColor as SavedThematicMap["categoryColor"])
      : undefined;

  const rawOpFilter = config.operatorFilter as Record<string, unknown> | undefined;
  const legacyOperatorFilter =
    rawOpFilter &&
    typeof rawOpFilter === "object" &&
    (rawOpFilter.kind === "betreiber" || rawOpFilter.kind === "netzbetreiber") &&
    typeof rawOpFilter.query === "string"
      ? (rawOpFilter as SavedThematicMap["operatorFilter"])
      : undefined;

  const rawConfig: ThematicMapConfig = {
    energyType: (config.energyType as SavedThematicMap["energyType"]) ?? "pv",
    filterGroups: Array.isArray(config.filterGroups)
      ? (config.filterGroups as SavedThematicMap["filterGroups"])
      : [],
    color: config.color as SavedThematicMap["color"],
    size: config.size as SavedThematicMap["size"],
    categoryColor,
    operatorFilter: legacyOperatorFilter,
    displayMode,
    hexbinAggregate,
    hexRadiusPx: typeof config.hexRadiusPx === "number" ? config.hexRadiusPx : undefined,
    pointScale: typeof config.pointScale === "number" ? config.pointScale : undefined,
    windLocationScope,
    missingData: config.missingData === "default" ? "default" : "hide",
    title: typeof config.title === "string" ? config.title : undefined,
  };

  const normalized = normalizeThematicMapConfig(rawConfig);

  return {
    id,
    name: typeof data.name === "string" ? data.name : "Karte",
    shared: Boolean(data.shared),
    ownerUid,
    savedAt: typeof data.savedAt === "string" ? data.savedAt : new Date(0).toISOString(),
    ...normalized,
  };
}

export async function listUserMaps(uid: string): Promise<SavedThematicMap[]> {
  const snap = await getDocs(query(mapsCol(uid), orderBy("savedAt", "desc")));
  return snap.docs.map((d) => normalizeThematicMap(d.id, d.data(), uid));
}

export function subscribeUserMaps(
  uid: string,
  cb: (maps: SavedThematicMap[]) => void,
): Unsubscribe {
  return onSnapshot(query(mapsCol(uid), orderBy("savedAt", "desc")), (snap) => {
    cb(snap.docs.map((d) => normalizeThematicMap(d.id, d.data(), uid)));
  });
}

export async function getUserMap(uid: string, mapId: string): Promise<SavedThematicMap | null> {
  const snap = await getDoc(mapDoc(uid, mapId));
  if (!snap.exists()) return null;
  return normalizeThematicMap(snap.id, snap.data(), uid);
}

export async function saveUserMap(
  uid: string,
  name: string,
  config: ThematicMapConfig,
  opts?: { id?: string; shared?: boolean },
): Promise<SavedThematicMap> {
  const id = opts?.id ?? cryptoRandomId();
  const savedAt = nowIso();
  const payload = {
    name,
    shared: Boolean(opts?.shared),
    savedAt,
    config: JSON.parse(JSON.stringify(config)) as ThematicMapConfig,
  };
  await setDoc(mapDoc(uid, id), payload);
  if (!opts?.id) {
    await appendMapToSidebarOrder(uid, id);
  }
  return normalizeThematicMap(id, payload, uid);
}

export async function deleteUserMap(uid: string, mapId: string): Promise<void> {
  await deleteDoc(mapDoc(uid, mapId));
}

export async function deleteUserMapAndSidebarEntry(uid: string, mapId: string): Promise<void> {
  const prefsSnap = await getDoc(mapsSidebarPrefsDoc(uid));
  const order = prefsSnap.exists()
    ? (prefsSnap.data().order as unknown[] | undefined)?.filter(
        (id): id is string => typeof id === "string",
      ) ?? []
    : [];
  const nextOrder = order.filter((id) => id !== mapId);
  await deleteDoc(mapDoc(uid, mapId));
  if (nextOrder.length !== order.length) {
    await saveMapsSidebarOrder(uid, nextOrder);
  }
}

export function buildMapShareUrl(uid: string, mapId: string): string {
  if (typeof window !== "undefined") {
    return `${window.location.origin}/maps/view?id=${encodeURIComponent(mapId)}&owner=${encodeURIComponent(uid)}`;
  }
  return `/maps/view?id=${encodeURIComponent(mapId)}&owner=${encodeURIComponent(uid)}`;
}

export function buildUserMapViewPath(uid: string, mapId: string): string {
  return `/maps/view?id=${encodeURIComponent(mapId)}&owner=${encodeURIComponent(uid)}`;
}
