"use client";
import { toolbarButtonClassName } from "./toolbar-button";
import PlotlyFigure from "./PlotlyFigure";
import type { PlotlyHTMLElement } from "plotly.js";
import "@/lib/i18n/ns/explorer";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { TooltipContentProps } from "recharts";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";

import AddSeriesModal from "@/components/explorer/AddSeriesModal";
import ExplorerChartYAxes from "@/components/explorer/ExplorerChartYAxes";
import Icon from "@/components/ui/Icon";
import IconButton from "@/components/ui/IconButton";
import ModeTabs from "@/components/ui/ModeTabs";
import ModeTabsMulti from "@/components/ui/ModeTabsMulti";
import SurfaceHeader from "@/components/ui/SurfaceHeader";
import ChartTooltip, {
  CHART_AXIS_STROKE,
  CHART_TICK,
  chartTick,
  TRANSPARENT_TOOLTIP_CONTENT_STYLE,
} from "@/components/charts/ChartTooltip";
import {measurementRuns, selectedMeasurementRuns} from "@/lib/measurement-runs";
import {applyResultPipeline} from "@/lib/explorer-result-pipeline";
import ClickableSeriesLegend from "@/components/charts/ClickableSeriesLegend";
import ChartTypeSelector, { type ExplorerChartType } from "@/components/explorer/ChartTypeSelector";
import ExplorerSeriesPanel from "@/components/explorer/ExplorerSeriesPanel";
import { loadLocalExploration, waitForLocalExplorations } from "@/lib/local-explorations";
import SaveExplorationButton from "@/components/explorer/SaveExplorationButton";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { zoneFromCatalogId } from "@/lib/catalog-zone";
import type { CatalogEntry } from "@/lib/entsoe-catalog";
import {
  explorerSourceKey,
  uniqueExplorerSources,
  type ExplorerSourceRef,
} from "@/lib/explorer-source-key";
import { EXPLORER_MAX_SERIES, type ExplorerSeriesConfig } from "@/lib/explorer-types";
import { normalizeSourceFormula } from "@/lib/explorer-source-formula";
import { explorerSeriesDisplayName } from "@/lib/explorer-series-name";
import { explorerColorAtIndex } from "@/lib/explorer-theme";
import { runOperatorPipeline, type SeriesPoint } from "@/lib/operator-registry";
import {
  ensureEntsoeTitleCacheLoaded,
  getEntsoeTitleForBlobPath,
  mergeEntsoeCatalogTitlesIntoCache,
} from "@/lib/entsoe-blob-title-cache";
import type { EntsoeBlobFetchEntry } from "@/lib/fetch-entsoe-blobs";
import {
  applyBlobEntriesToSources,
  catalogEntryForId,
  fetchBlobsForSources,
} from "@/lib/fetch-catalog-blobs";
import { fetchEntsoeCatalog } from "@/lib/fetch-entsoe-catalog";
import {
  buildXYAxisDomainExtents,
  buildXYPoints,
  clipFitCurveToDomains,
  DEFAULT_LOESS_SPAN,
  linearRegressionYOnX,
  LOESS_MIN_POINTS,
  loessCurveSamples,
  regressionLineSegment,
} from "@/lib/explorer-xy";
import {
  buildSurfaceGrid,
  buildXYZAxisDomainExtents,
  buildXYZPoints,
  type BuildSurfaceGridResult,
} from "@/lib/explorer-xyz";
import Chart3D from "@/components/explorer/Chart3D";
import AdaptiveTimeSeriesChart from "@/components/charts/AdaptiveTimeSeriesChart";
import CanvasScatterChart from "@/components/charts/CanvasScatterChart";
import {
  buildDiurnalAggregation,
  diurnalCentralBandRange,
  diurnalXDomain,
  formatDiurnalAxisTick,
  type DiurnalPeriod,
  type DiurnalRow,
} from "@/lib/explorer-diurnal";
import {
  buildExplorerYAxisLayout,
  explorerChartMargin,
} from "@/lib/explorer-y-axes";
import { buildFormulaSeries, mergeSeriesUnionForMulti } from "@/lib/series-formula";
import {
  CHART_RENDER_MAX_POINTS,
  downsampleTimeSeriesForChart,
} from "@/lib/chart-downsample";
import { defaultExplorationsForZone } from "@/lib/explorer-defaults";
import { useStatisticsSourceCatalog } from "@/lib/use-statistics-source-catalog";
import { seriesUseSelectableSources } from "@/lib/statistics-source-catalog";
import { DEFAULT_ZONE as zone } from "@/lib/zone-labels";
import { normalizeLocalExploration, withoutLocalZoneLabel } from "@/lib/local-exploration-names";
import { migrateSavedEvaluation } from "@/lib/retired-operators.mjs";
import { localizedDefaultExploration } from "@/lib/i18n/explorer-localize";
import { getCatalogDisplayLabel } from "@/lib/i18n/catalog-labels";
import {
  defaultExplorationConfigFromStatSeries,
  explorerSeriesFromStatHref,
  readStatImportFromSession,
  statPageTitleForAnalytics,
} from "@/lib/statistics-open-in-analytics";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import {
  formatDecimal,
  formatInt,
  formatLocalDateTimeShort,
  formatSignificantDigits,
} from "@/lib/i18n/format";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { decodeExplorationConfig } from "@/lib/explorer-share-link";
import { chartExportBackground, collectChartPlotSvgs, downloadCsv, exportSvgsAsPng } from "@/lib/svg-export";
import { exportChartAsSvg } from "@/lib/chart-vector-export";
import { chartExportLabels } from "@/lib/chart-export-labels";
import SvgExportButton from "@/components/charts/SvgExportButton";
import {
  getExploration,
  type ExplorerPlotMode,
  type ExplorerXYFitMode,
  type ExplorerXYZFitMode,
  type SavedExplorationConfig,
} from "@/lib/user-data";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** localStorage-Schlüssel für den ungespeicherten Analytics-Entwurf (nur ohne exp/preset/stat/c-Param). */
const DRAFT_STORAGE_KEY = "pm-analytics-draft-v1";

type PersistedDraft = { config: SavedExplorationConfig; name: string; savedAt: number };

/** Vorgegebene zentrale Anteilsintervalle für den Tagesschnitt (90 % → p5–p95 usw.). */
const DIURNAL_INTERVAL_PRESETS = [90, 80, 70, 60, 50] as const;

/** Achsen-Auswahl in grauer Pill-Leiste — gleiches Muster wie Von/Bis-Datumsfelder. */
function ExplorerPillSelect({ className = "", disabled, ...rest }: ComponentProps<"select">) {
  return (
    <div
      className={`mode-tabs mode-tabs-sm explorer-datetime-pill${disabled ? " opacity-50" : ""}`}
    >
      <select
        {...rest}
        disabled={disabled}
        className={`explorer-datetime-input disabled:cursor-not-allowed ${className}`.trim()}
      />
    </div>
  );
}

function DiurnalStatsControls({
  loading,
  diurnalShowMedian,
  onMedianChange,
  diurnalCentralPercents,
  onToggleCentralPercent,
}: {
  loading: boolean;
  diurnalShowMedian: boolean;
  onMedianChange: (v: boolean) => void;
  diurnalCentralPercents: readonly number[];
  onToggleCentralPercent: (pct: number, checked: boolean) => void;
}): ReactNode {
  const t = useTranslations();
  const activeValues: (string | number)[] = [
    ...(diurnalShowMedian ? ["median"] : []),
    ...diurnalCentralPercents,
  ];

  const handleToggle = (value: string | number, on: boolean) => {
    if (value === "median") onMedianChange(on);
    else onToggleCentralPercent(value as number, on);
  };

  return (
    <ModeTabsMulti
      ariaLabel={t("explorer.diurnalStatsAria")}
      size="sm"
      options={[
        { value: "median", label: t("explorer.median") },
        ...DIURNAL_INTERVAL_PRESETS.map((p) => ({ value: p, label: `${p}%` })),
      ]}
      values={activeValues}
      onToggle={(value, on) => {
        if (!loading) handleToggle(value, on);
      }}
    />
  );
}

function DiurnalBandAreas({
  formulaMode,
  keys,
  centralPercents,
  chartSeriesMeta,
  axisIdForKey,
}: {
  formulaMode: boolean;
  keys: string[];
  centralPercents: number[];
  chartSeriesMeta: Record<string, { color: string; label: string }>;
  axisIdForKey: (k: string) => string;
}): ReactNode {
  const sorted = [...centralPercents].filter((p) => p > 0 && p < 100).sort((a, b) => b - a);
  const nodes: ReactNode[] = [];
  let bandIdx = 0;
  for (const pct of sorted) {
    const opacity = 0.065 + bandIdx * 0.028;
    bandIdx++;
    if (formulaMode) {
      nodes.push(
        <Area
          key={`mw-ci-${pct}`}
          yAxisId="0"
          type="monotone"
          dataKey={(row: DiurnalRow) => diurnalCentralBandRange(row, "mw", pct)}
          stroke="none"
          fill="#6366f1"
          fillOpacity={opacity}
          isAnimationActive={false}
          connectNulls={false}
          legendType="none"
          tooltipType="none"
          zIndex={30}
        />,
      );
    } else {
      for (const k of keys) {
        const color = chartSeriesMeta[k]?.color ?? "#737373";
        nodes.push(
          <Area
            key={`${k}-ci-${pct}`}
            yAxisId={axisIdForKey(k)}
            type="monotone"
            dataKey={(row: DiurnalRow) => diurnalCentralBandRange(row, k, pct)}
            stroke="none"
            fill={color}
            fillOpacity={opacity}
            isAnimationActive={false}
            connectNulls={false}
            legendType="none"
            tooltipType="none"
            zIndex={30}
          />,
        );
      }
    }
  }
  return <>{nodes}</>;
}

function DiurnalMedianLines({
  formulaMode,
  keys,
  chartSeriesMeta,
  axisIdForKey,
}: {
  formulaMode: boolean;
  keys: string[];
  chartSeriesMeta: Record<string, { color: string; label: string }>;
  axisIdForKey: (k: string) => string;
}): ReactNode {
  const t = useTranslations();
  if (formulaMode) {
    return (
      <Line
        yAxisId="0"
        type="monotone"
        dataKey="mw_median"
        name={t("explorer.computedMedian")}
        stroke="#4338ca"
        strokeWidth={1.25}
        strokeDasharray="5 4"
        dot={false}
        isAnimationActive={false}
        zIndex={350}
      />
    );
  }
  return (
    <>
      {keys.map((k) => (
        <Line
          key={`${k}-median`}
          yAxisId={axisIdForKey(k)}
          type="monotone"
          dataKey={`${k}_median`}
          name={t("explorer.seriesMedian", { label: chartSeriesMeta[k]?.label ?? k })}
          stroke={chartSeriesMeta[k]?.color ?? "#737373"}
          strokeWidth={1.25}
          strokeDasharray="5 4"
          dot={false}
          isAnimationActive={false}
          zIndex={350}
        />
      ))}
    </>
  );
}

function ExplorerDiurnalTooltip({
  active,
  payload,
  label,
  fmtTime,
  unitFooter,
  formulaMode,
  keys,
  chartSeriesMeta,
  showMedian,
  centralPercentsSorted,
}: Partial<TooltipContentProps> & {
  fmtTime: (ms: number) => string;
  unitFooter?: string;
  formulaMode: boolean;
  keys: string[];
  chartSeriesMeta: Record<string, { color: string; label: string }>;
  showMedian: boolean;
  centralPercentsSorted: number[];
}) {
  const t = useTranslations();
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as DiurnalRow | undefined;
  if (!row || typeof row.t !== "number") return null;

  const fmt = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n) ? formatDecimal(n) : "–";

  const ms = typeof label === "number" ? label : typeof label === "string" ? Number(label) : row.t;
  const headerText = Number.isFinite(ms) ? fmtTime(ms as number) : fmtTime(row.t);

  const pctRangeLabel = (p: number) => {
    const low = (100 - p) / 2;
    const high = 100 - low;
    return `p${low}–p${high}`;
  };

  const lines: { color: string; label: string; value: string }[] = [];

  if (formulaMode) {
    lines.push({ color: "#4f46e5", label: t("explorer.computedMean"), value: fmt(row.mw) });
    if (showMedian) {
      lines.push({ color: "#4338ca", label: t("explorer.computedMedian"), value: fmt(row.mw_median) });
    }
    for (const p of centralPercentsSorted) {
      const lo = row[`mw_ci${p}_lo`];
      const hi = row[`mw_ci${p}_hi`];
      lines.push({
        color: "#818cf8",
        label: t("explorer.centralBand", { percent: p, range: pctRangeLabel(p) }),
        value: `${fmt(lo)} … ${fmt(hi)}`,
      });
    }
  } else {
    for (const k of keys) {
      const color = chartSeriesMeta[k]?.color ?? "#525252";
      const lab = chartSeriesMeta[k]?.label ?? k;
      lines.push({ color, label: t("explorer.seriesMean", { label: lab }), value: fmt(row[k]) });
      if (showMedian) {
        lines.push({
          color,
          label: t("explorer.seriesMedian", { label: lab }),
          value: fmt(row[`${k}_median`]),
        });
      }
      for (const p of centralPercentsSorted) {
        const lo = row[`${k}_ci${p}_lo`];
        const hi = row[`${k}_ci${p}_hi`];
        lines.push({
          color,
          label: t("explorer.seriesPercentBand", { label: lab, percent: p, range: pctRangeLabel(p) }),
          value: `${fmt(lo)} … ${fmt(hi)}`,
        });
      }
    }
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:shadow-black/50">
      {headerText ? (
        <p className="mb-1.5 border-b border-neutral-100 pb-1.5 font-medium text-neutral-900 dark:border-neutral-800 dark:text-neutral-100">
          {headerText}
        </p>
      ) : null}
      <ul className="space-y-1">
        {lines.map((li, i) => (
          <li key={i} className="flex items-center gap-2 tabular-nums">
            <span
              aria-hidden
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: li.color }}
            />
            <span className="truncate text-neutral-600 dark:text-neutral-300">{li.label}</span>
            <span className="ml-auto font-medium text-neutral-900 dark:text-neutral-100">{li.value}</span>
          </li>
        ))}
      </ul>
      {unitFooter ? (
        <p className="mt-1.5 border-t border-neutral-100 pt-1 text-[10px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          {unitFooter}
        </p>
      ) : null}
    </div>
  );
}

/** Achsenbeschriftung x–y: höchstens drei signifikante Stellen (kurz; Werte wie 10.000 bleiben üblich). */
function formatXyAxisTick(n: number): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "";
  return formatSignificantDigits(n);
}

type MultiRow = { t: number; [k: string]: number | null | undefined };

function applyEntsoeBlobEntries(
  sourcesUnique: ExplorerSourceRef[],
  entries: EntsoeBlobFetchEntry[],
  locale: SupportedLocale,
) {
  return applyBlobEntriesToSources(sourcesUnique, entries, locale);
}

export default function CustomChart({ onOpenEvaluations }: { onOpenEvaluations: () => void }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { catalog: selectableSources, loaded: sourcesLoaded } = useStatisticsSourceCatalog(zone);
  const countryTemplates = useMemo(() => sourcesLoaded ? defaultExplorationsForZone(zone).filter((item) => seriesUseSelectableSources(item.config.series, selectableSources)) : [], [sourcesLoaded, selectableSources]);
  const { user } = useAuth();
  const userId = user?.uid;
  const appliedImportRef = useRef<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const expIdParam = searchParams?.get("exp") ?? null;
  const presetParam = searchParams?.get("preset") ?? null;
  const statParam = searchParams?.get("stat") ?? null;
  const sharedConfigParam = searchParams?.get("c") ?? null;

  useEffect(() => {
    const entrySource = expIdParam
      ? "saved"
      : presetParam
        ? "preset"
        : statParam
          ? "stat_import"
          : sharedConfigParam
            ? "shared"
            : "direct";
    void trackEvent({ name: "analytics_explorer_opened", params: { entry_source: entrySource } });
  }, [expIdParam, presetParam, sharedConfigParam, statParam]);

  const [series, setSeries] = useState<ExplorerSeriesConfig[]>([{sources:[{catalogId:"freq",zone:"DE_LU",pipeline:[]}],sourceFormula:"",variableName:"frequenz",displayName:"Netzfrequenz",color:"#216956"}]);
  const [chartType, setChartType] = useState<ExplorerChartType>("line");
  const [plotMode, setPlotMode] = useState<ExplorerPlotMode>("time");
  const [xyAxisX, setXYAxisX] = useState("");
  const [xyAxisY, setXYAxisY] = useState("");
  const [xyFitMode, setXYFitMode] = useState<ExplorerXYFitMode>("off");
  const [xyzAxisX, setXYZAxisX] = useState("");
  const [xyzAxisY, setXYZAxisY] = useState("");
  const [xyzAxisZ, setXYZAxisZ] = useState("");
  const [xyzFitMode, setXYZFitMode] = useState<ExplorerXYZFitMode>("plane");
  const [diurnalShowMedian, setDiurnalShowMedian] = useState(false);
  const [diurnalShowPoints, setDiurnalShowPoints] = useState(false);
  const [diurnalCentralPercents, setDiurnalCentralPercents] = useState<number[]>([]);
  const [diurnalPeriod, setDiurnalPeriod] = useState<DiurnalPeriod>("day");
  const [rawById, setRawById] = useState<Record<string, SeriesPoint[]>>({});
  /** Nach Blob-Laden: bevorzugt JSON-`title`, sonst Katalog-`shortLabel`. */
  const [displayLabelByCatalogId, setDisplayLabelByCatalogId] = useState<Record<string, string>>(
    {},
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<{
    key: "explorer.unknownPreset" | "explorer.sharedLinkInvalid" | "explorer.statImportFailed" | "explorer.evaluationLoadFailed";
    params?: { id: string };
  } | null>(null);
  const [loadedExp, setLoadedExp] = useState<{ id: string; name: string } | null>(null);
  /** Editable title (draft or loaded); persisted via Speichern. */
  const [explorationName, setExplorationName] = useState("");
  const [runIds, setRunIds] = useState<string[]>(() => selectedMeasurementRuns());
  const activeRuns = useMemo(() => measurementRuns.filter(run => runIds.includes(run.id)), [runIds]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<ExplorerSeriesConfig | null>(null);
  /** Hochzählen, wenn der Titel-Cache (localStorage / Katalog-Fetch) sich ändert — Modal liest Cache neu. */
  const [titleCacheRevision, setTitleCacheRevision] = useState(0);
  /** Per Klick auf die Legende/den Variablen-Chip ausgeblendete Serien (nur Anzeige, Daten bleiben geladen). */
  const [hiddenSeriesNames, setHiddenSeriesNames] = useState<Set<string>>(new Set());
  const toggleSeriesVisibility = useCallback((name: string) => {
    setHiddenSeriesNames((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const sourcesUnique = useMemo(
    () => uniqueExplorerSources(series.flatMap((s) => s.sources)),
    [series],
  );

  const needsCatalogTitles = modalOpen || sourcesUnique.length > 0;
  useEffect(() => {
    if (!needsCatalogTitles) return;
    let cancelled = false;
    ensureEntsoeTitleCacheLoaded();
    void (async () => {
      const rows = await fetchEntsoeCatalog();
      if (cancelled || !rows?.length) return;
      mergeEntsoeCatalogTitlesIntoCache(rows);
      setTitleCacheRevision((n) => n + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [needsCatalogTitles]);

  const takenVariableNames = useMemo(() => new Set(series.map((s) => s.variableName)), [series]);

  const seriesList = useMemo(
    () =>
      series
        .map((s) => {
          const first = s.sources[0];
          if (!first) return null;
          const entry = catalogEntryForId(
            first.catalogId,
            first.zone || zoneFromCatalogId(first.catalogId),
          );
          if (!entry) return null;
          let resultUnit = entry.unit;
          for (const step of s.resultPipeline ?? []) {
            if (step.operatorId === "normalize" || step.operatorId === "zscore") resultUnit = "1";
          }
          return {
            entry: {...entry, unit: resultUnit},
            variableName: s.variableName,
            color: HEX_COLOR.test(s.color) ? s.color : explorerColorAtIndex(0),
            displayLabel:
              displayLabelByCatalogId[explorerSourceKey(first.catalogId, first.zone)] ??
              entry.label,
          };
        })
        .filter(
          (x): x is {
            entry: CatalogEntry;
            variableName: string;
            color: string;
            displayLabel: string;
          } => x != null,
        ),
    [series, displayLabelByCatalogId],
  );

  const chartSeriesMeta = useMemo(() => {
    const m: Record<string, { color: string; label: string }> = {};
    for (let i = 0; i < series.length; i++) {
      const s = series[i]!;
      const color = HEX_COLOR.test(s.color) ? s.color : explorerColorAtIndex(i);
      const label = explorerSeriesDisplayName(s, locale);
      m[s.variableName] = { color, label };
    }
    return m;
  }, [series, locale]);

  const processedByVariable = useMemo(() => {
    const out: Record<string, SeriesPoint[]> = {};
    for (const s of series) {
      const finish = (points: SeriesPoint[]) => applyResultPipeline(points, s.resultPipeline, activeRuns);
      const slotPts: Record<string, SeriesPoint[]> = {};
      for (let i = 0; i < s.sources.length; i++) {
        const src = s.sources[i]!;
        const raw = rawById[explorerSourceKey(src.catalogId, src.zone)] ?? [];
        slotPts[`s${i}`] = activeRuns.flatMap(run =>
          runOperatorPipeline(raw.filter(p => p.t >= run.start && p.t < run.end), src.pipeline)
        );
      }
      const n = s.sources.length;
      const slots = s.sources.map((_, i) => `s${i}`);
      if (n === 0) {
        out[s.variableName] = [];
        continue;
      }
      const combine = normalizeSourceFormula(s.sourceFormula.trim(), s.sources.map((src) => src.formulaName ?? src.catalogId));
      if (n === 1 && !combine) {
        out[s.variableName] = finish(slotPts["s0"] ?? []);
        continue;
      }
      if (n >= 2 && !combine) {
        const merged = mergeSeriesUnionForMulti(slotPts);
        out[s.variableName] = finish(merged.map((row) => {
          let sum = 0;
          let count = 0;
          for (const k of slots) {
            const v = row[k];
            if (v != null && Number.isFinite(v)) {
              sum += v;
              count++;
            }
          }
          return { t: row.t, mw: count > 0 ? sum : null };
        }));
        continue;
      }
      out[s.variableName] = finish(buildFormulaSeries(combine, slotPts, slots));
    }
    return out;
  }, [series, rawById, activeRuns]);

  const variableNamesInOrder = useMemo(() => series.map((s) => s.variableName), [series]);

  const { chartData, unitLabel, keys } = useMemo(() => {
    if (series.length === 0) {
      return { chartData: [] as MultiRow[], unitLabel: "", keys: [] as string[] };
    }
    const sub: Record<string, SeriesPoint[]> = {};
    for (const v of variableNamesInOrder) {
      if (processedByVariable[v]) sub[v] = processedByVariable[v]!;
    }
    const rows = mergeSeriesUnionForMulti(sub);
    const u = new Set(
      seriesList
        .filter((s) => variableNamesInOrder.includes(s.variableName))
        .map((s) => s.entry.unit),
    );
    return {
      chartData: rows,
      unitLabel: u.size === 1 ? [...u][0]! : t("explorer.multipleUnits"),
      keys: variableNamesInOrder,
    };
  }, [processedByVariable, variableNamesInOrder, seriesList, series.length, t]);

  const visibleKeys = useMemo(
    () => keys.filter((k) => !hiddenSeriesNames.has(k)),
    [keys, hiddenSeriesNames],
  );

  const legendItems = useMemo(
    () =>
      keys.map((k) => ({
        key: k,
        label: chartSeriesMeta[k]?.label ?? k,
        color: chartSeriesMeta[k]?.color ?? "#737373",
      })),
    [keys, chartSeriesMeta],
  );

  const yAxisLayout = useMemo(
    () => buildExplorerYAxisLayout(visibleKeys, seriesList, chartSeriesMeta),
    [visibleKeys, seriesList, chartSeriesMeta],
  );

  const timeSeriesChartMargin = useMemo(
    () => explorerChartMargin(yAxisLayout.chartMarginY),
    [yAxisLayout.chartMarginY],
  );

  const axisIdForKey = useCallback(
    (k: string) => yAxisLayout.yAxisIdByKey[k] ?? "0",
    [yAxisLayout.yAxisIdByKey],
  );

  const chartUnitLabel = yAxisLayout.unitLabel || unitLabel;

  const xyChannelOptions = useMemo(() => [...variableNamesInOrder], [variableNamesInOrder]);

  const effectiveXYAxes = useMemo(() => {
    const opts = xyChannelOptions;
    let x = xyAxisX;
    let y = xyAxisY;
    if (opts.length >= 2) {
      if (!x || !opts.includes(x)) x = opts[0]!;
      if (!y || !opts.includes(y)) y = opts[1]!;
      if (x === y) {
        const alt = opts.find((c) => c !== x);
        if (alt) y = alt;
      }
    }
    return { axisX: x, axisY: y };
  }, [xyAxisX, xyAxisY, xyChannelOptions]);

  const xyzChannelOptions = useMemo(() => [...variableNamesInOrder], [variableNamesInOrder]);

  const effectiveXYZAxes = useMemo(() => {
    const opts = xyzChannelOptions;
    if (opts.length < 3) return { axisX: opts[0] ?? "", axisY: opts[1] ?? "", axisZ: opts[2] ?? "" };
    let x = xyzAxisX;
    let y = xyzAxisY;
    let z = xyzAxisZ;
    if (!x || !opts.includes(x)) x = opts[0]!;
    if (!y || !opts.includes(y) || y === x) {
      y = opts.find((c) => c !== x) ?? "";
    }
    if (!z || !opts.includes(z) || z === x || z === y) {
      z = opts.find((c) => c !== x && c !== y) ?? "";
    }
    return { axisX: x, axisY: y, axisZ: z };
  }, [xyzAxisX, xyzAxisY, xyzAxisZ, xyzChannelOptions]);

  const filteredChartData = chartData;
  const startMs = activeRuns[0]?.start ?? 0;
  const endMs = activeRuns.at(-1)?.end ?? 0;
  const timeSeriesPlotData = useMemo(() => {
    if (plotMode !== "diurnal") return filteredChartData;
    return buildDiurnalAggregation(filteredChartData as DiurnalRow[], {
      formulaMw: false,
      keys: visibleKeys,
      period: diurnalPeriod,
      showMedian: diurnalShowMedian,
      centralPercents: diurnalCentralPercents,
    });
  }, [
    plotMode,
    filteredChartData,
    visibleKeys,
    diurnalPeriod,
    diurnalShowMedian,
    diurnalCentralPercents,
  ]);

  const timeSeriesRenderData = useMemo(() => {
    if (plotMode !== "time") return timeSeriesPlotData;
    return downsampleTimeSeriesForChart(timeSeriesPlotData, keys);
  }, [plotMode, timeSeriesPlotData, keys]);

  const emptySeriesLabels = useMemo(
    () => visibleKeys
      .filter((key) => !filteredChartData.some((row) => typeof row[key] === "number" && Number.isFinite(row[key])))
      .map((key) => chartSeriesMeta[key]?.label ?? key),
    [visibleKeys, filteredChartData, chartSeriesMeta],
  );

  const chartRenderDownsampled =
    plotMode === "time" && chartType !== "line" && timeSeriesPlotData.length > CHART_RENDER_MAX_POINTS;

  const timeSeriesXDomain = useMemo(
    (): [number, number] =>
      plotMode === "diurnal" ? diurnalXDomain(diurnalPeriod) : [startMs, endMs],
    [plotMode, diurnalPeriod, startMs, endMs],
  );

  const xyPoints = useMemo(
    () =>
      plotMode === "xy"
        ? buildXYPoints({
            axisX: effectiveXYAxes.axisX,
            axisY: effectiveXYAxes.axisY,
            processedByVariable,
            formula: "",
            formulaMode: false,
            variableNamesInOrder,
            startMs,
            endMs,
          })
        : [],
    [
      plotMode,
      effectiveXYAxes.axisX,
      effectiveXYAxes.axisY,
      processedByVariable,
      variableNamesInOrder,
      startMs,
      endMs,
    ],
  );

  const onXYAxisXChange = useCallback(
    (v: string) => {
      setXYAxisX(v);
      setXYAxisY((prev) => {
        if (prev !== v) return prev;
        const alt = xyChannelOptions.find((c) => c !== v);
        return alt ?? prev;
      });
    },
    [xyChannelOptions],
  );

  const onXYAxisYChange = useCallback(
    (v: string) => {
      setXYAxisY(v);
      setXYAxisX((prev) => {
        if (prev !== v) return prev;
        const alt = xyChannelOptions.find((c) => c !== v);
        return alt ?? prev;
      });
    },
    [xyChannelOptions],
  );

  const onXYZAxisXChange = useCallback(
    (v: string) => {
      setXYZAxisX(v);
    },
    [],
  );

  const onXYZAxisYChange = useCallback(
    (v: string) => {
      setXYZAxisY(v);
    },
    [],
  );

  const onXYZAxisZChange = useCallback(
    (v: string) => {
      setXYZAxisZ(v);
    },
    [],
  );

  const xyAxisXLabel = useMemo(() => {
    const row = seriesList.find((s) => s.variableName === effectiveXYAxes.axisX);
    if (!row) return effectiveXYAxes.axisX;
    const u = row.entry.unit?.trim();
    const meta = chartSeriesMeta[row.variableName]?.label ?? row.variableName;
    return u ? `${meta} (${u})` : meta;
  }, [effectiveXYAxes.axisX, seriesList, chartSeriesMeta]);

  const xyAxisYLabel = useMemo(() => {
    const row = seriesList.find((s) => s.variableName === effectiveXYAxes.axisY);
    if (!row) return effectiveXYAxes.axisY;
    const u = row.entry.unit?.trim();
    const meta = chartSeriesMeta[row.variableName]?.label ?? row.variableName;
    return u ? `${meta} (${u})` : meta;
  }, [effectiveXYAxes.axisY, seriesList, chartSeriesMeta]);

  const xyzAxisXLabel = useMemo(() => {
    const row = seriesList.find((s) => s.variableName === effectiveXYZAxes.axisX);
    if (!row) return effectiveXYZAxes.axisX;
    const u = row.entry.unit?.trim();
    const meta = chartSeriesMeta[row.variableName]?.label ?? row.variableName;
    return u ? `${meta} (${u})` : meta;
  }, [effectiveXYZAxes.axisX, seriesList, chartSeriesMeta]);

  const xyzAxisYLabel = useMemo(() => {
    const row = seriesList.find((s) => s.variableName === effectiveXYZAxes.axisY);
    if (!row) return effectiveXYZAxes.axisY;
    const u = row.entry.unit?.trim();
    const meta = chartSeriesMeta[row.variableName]?.label ?? row.variableName;
    return u ? `${meta} (${u})` : meta;
  }, [effectiveXYZAxes.axisY, seriesList, chartSeriesMeta]);

  const xyzAxisZLabel = useMemo(() => {
    const row = seriesList.find((s) => s.variableName === effectiveXYZAxes.axisZ);
    if (!row) return effectiveXYZAxes.axisZ;
    const u = row.entry.unit?.trim();
    const meta = chartSeriesMeta[row.variableName]?.label ?? row.variableName;
    return u ? `${meta} (${u})` : meta;
  }, [effectiveXYZAxes.axisZ, seriesList, chartSeriesMeta]);

  const xyAxisXColor = chartSeriesMeta[effectiveXYAxes.axisX]?.color ?? CHART_AXIS_STROKE;
  const xyAxisYColor = chartSeriesMeta[effectiveXYAxes.axisY]?.color ?? CHART_AXIS_STROKE;
  const xyzAxisXColor = chartSeriesMeta[effectiveXYZAxes.axisX]?.color ?? CHART_AXIS_STROKE;
  const xyzAxisYColor = chartSeriesMeta[effectiveXYZAxes.axisY]?.color ?? CHART_AXIS_STROKE;
  const xyzAxisZColor = chartSeriesMeta[effectiveXYZAxes.axisZ]?.color ?? CHART_AXIS_STROKE;

  /**
   * Achsen: min/max **je Kanal** im gewählten Zeitraum (unabhängig voneinander), nicht nur aus
   * gemeinsamen Zeitpunkten — Darstellungsbereich entspricht damit dem Zeitfenster pro Achse.
   */
  const xyScatterDomain = useMemo(() => {
    if (plotMode !== "xy") return null;
    return buildXYAxisDomainExtents({
      axisX: effectiveXYAxes.axisX,
      axisY: effectiveXYAxes.axisY,
      processedByVariable,
      formula: "",
      formulaMode: false,
      variableNamesInOrder,
      startMs,
      endMs,
    });
  }, [
    plotMode,
    effectiveXYAxes.axisX,
    effectiveXYAxes.axisY,
    processedByVariable,
    variableNamesInOrder,
    startMs,
    endMs,
  ]);

  const xyFitLinePolylines = useMemo(() => {
    if (plotMode !== "xy" || xyFitMode === "off" || xyPoints.length < 2 || !xyScatterDomain) {
      return null;
    }

    let raw: { x: number; y: number }[] | null = null;
    if (xyFitMode === "line") {
      const reg = linearRegressionYOnX(xyPoints);
      raw = reg ? regressionLineSegment(reg) : null;
    } else if (xyPoints.length < LOESS_MIN_POINTS) {
      const linShort = linearRegressionYOnX(xyPoints);
      raw = linShort ? regressionLineSegment(linShort) : null;
    } else {
      const loess = loessCurveSamples(xyPoints, { gridSteps: 96, span: DEFAULT_LOESS_SPAN });
      if (loess) raw = loess;
      else {
        const linFb = linearRegressionYOnX(xyPoints);
        raw = linFb ? regressionLineSegment(linFb) : null;
      }
    }

    if (!raw || raw.length === 0) return null;
    const clipped = clipFitCurveToDomains(
      raw,
      xyScatterDomain.xDomain,
      xyScatterDomain.yDomain,
    );
    return clipped.length > 0 ? clipped : null;
  }, [plotMode, xyFitMode, xyPoints, xyScatterDomain]);

  const xyzPoints = useMemo(
    () =>
      plotMode === "xyz"
        ? buildXYZPoints({
            axisX: effectiveXYZAxes.axisX,
            axisY: effectiveXYZAxes.axisY,
            axisZ: effectiveXYZAxes.axisZ,
            processedByVariable,
            formula: "",
            formulaMode: false,
            variableNamesInOrder,
            startMs,
            endMs,
          })
        : [],
    [
      plotMode,
      effectiveXYZAxes.axisX,
      effectiveXYZAxes.axisY,
      effectiveXYZAxes.axisZ,
      processedByVariable,
      variableNamesInOrder,
      startMs,
      endMs,
    ],
  );

  const xyzAxisDomains = useMemo(() => {
    if (plotMode !== "xyz") return null;
    return buildXYZAxisDomainExtents({
      axisX: effectiveXYZAxes.axisX,
      axisY: effectiveXYZAxes.axisY,
      axisZ: effectiveXYZAxes.axisZ,
      processedByVariable,
      formula: "",
      formulaMode: false,
      variableNamesInOrder,
      startMs,
      endMs,
    });
  }, [
    plotMode,
    effectiveXYZAxes.axisX,
    effectiveXYZAxes.axisY,
    effectiveXYZAxes.axisZ,
    processedByVariable,
    variableNamesInOrder,
    startMs,
    endMs,
  ]);

  const xyzSurfaceBuild = useMemo((): BuildSurfaceGridResult | null => {
    if (plotMode !== "xyz" || xyzPoints.length < 3) return null;
    return buildSurfaceGrid(xyzPoints, xyzFitMode, 30, xyzAxisDomains ?? undefined);
  }, [plotMode, xyzPoints, xyzFitMode, xyzAxisDomains]);



  const applyExplorationConfig = useCallback(
    (savedConfig: SavedExplorationConfig, name: string, loaded: { id: string; name: string } | null) => {
      const migrated = migrateSavedEvaluation({ name, config: savedConfig });
      const config = normalizeLocalExploration(migrated.config);
      setSeries(config.series);
      setChartType(config.chartType);
      setPlotMode(
        config.plotMode === "xy"
          ? "xy"
          : config.plotMode === "xyz"
            ? "xyz"
            : config.plotMode === "diurnal"
              ? "diurnal"
              : "time",
      );
      setXYAxisX(config.xyAxisX ?? "");
      setXYAxisY(config.xyAxisY ?? "");
      setXYFitMode(config.xyFitMode ?? "off");
      setXYZAxisX(config.xyzAxisX ?? "");
      setXYZAxisY(config.xyzAxisY ?? "");
      setXYZAxisZ(config.xyzAxisZ ?? "");
      setXYZFitMode(config.xyzFitMode ?? "plane");
      setDiurnalShowMedian(config.diurnalShowMedian ?? false);
      setDiurnalShowPoints(config.diurnalShowPoints ?? false);
      setDiurnalPeriod(
        config.diurnalPeriod === "week" || config.diurnalPeriod === "month"
          ? config.diurnalPeriod
          : "day",
      );
      setDiurnalCentralPercents(
        Array.isArray(config.diurnalCentralPercents)
          ? config.diurnalCentralPercents.filter(
              (x): x is number =>
                typeof x === "number" && Number.isFinite(x) && x > 0 && x < 100,
            )
          : [],
      );
      setRunIds(selectedMeasurementRuns(config.measurementRunIds));
      setLoadedExp(loaded);
      setExplorationName(withoutLocalZoneLabel(migrated.name));
      setError(null);
      setConfigError(null);
      setHiddenSeriesNames(new Set(config.hiddenSeriesNames ?? []));
    },
    [],
  );

  useEffect(() => {
    if (!presetParam || expIdParam || statParam || !sourcesLoaded) return;
    const identity = `preset:${presetParam}:${zone}`;
    if (appliedImportRef.current === identity) return;
    appliedImportRef.current = identity;
    const def = countryTemplates.find((item) => item.id === presetParam);
    if (!def) {
      setConfigError({ key: "explorer.unknownPreset", params: { id: presetParam } });
      return;
    }
    const localized = localizedDefaultExploration(def, locale);
    applyExplorationConfig(localized.config, localized.name, null);
  }, [presetParam, expIdParam, statParam, applyExplorationConfig, locale, t, sourcesLoaded, countryTemplates]);

  useEffect(() => {
    if (!sharedConfigParam || expIdParam || presetParam || statParam) return;
    const identity = `shared:${sharedConfigParam}`;
    if (appliedImportRef.current === identity) return;
    appliedImportRef.current = identity;
    const decoded = decodeExplorationConfig(sharedConfigParam);
    if (!decoded) {
      setConfigError({ key: "explorer.sharedLinkInvalid" });
      return;
    }
    applyExplorationConfig(decoded, t("explorer.sharedEvaluation"), null);
  }, [sharedConfigParam, expIdParam, presetParam, statParam, applyExplorationConfig, t]);

  const isDraftContext = !expIdParam && !presetParam && !statParam && !sharedConfigParam;
  const [draftBannerVisible, setDraftBannerVisible] = useState(false);
  const draftRestoreAttemptedRef = useRef(false);

  useEffect(() => {
    if (draftRestoreAttemptedRef.current) return;
    if (!isDraftContext) return;
    draftRestoreAttemptedRef.current = true;
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedDraft>;
      if (!parsed.config || !Array.isArray(parsed.config.series) || parsed.config.series.length === 0) return;
      applyExplorationConfig(parsed.config, parsed.name ?? "", null);
      setDraftBannerVisible(true);
    } catch {
      // Beschädigter Entwurf im Storage — ignorieren.
    }
  }, [isDraftContext, applyExplorationConfig]);

  useEffect(() => {
    if (!statParam || expIdParam || presetParam) return;
    const identity = `stat:${statParam}:${zone}`;
    if (appliedImportRef.current === identity) return;
    appliedImportRef.current = identity;
    const imported = readStatImportFromSession(statParam);
    const explorerSeries = imported ?? explorerSeriesFromStatHref(statParam, zone, locale);
    if (explorerSeries.length === 0) {
      setConfigError({ key: "explorer.statImportFailed" });
      return;
    }
    const title = statPageTitleForAnalytics(statParam, t("common.statistics"), locale, zone);
    applyExplorationConfig(
      defaultExplorationConfigFromStatSeries(explorerSeries),
      title,
      null,
    );
  }, [statParam, expIdParam, presetParam, applyExplorationConfig, locale, t]);

  useEffect(() => {
    if (!expIdParam || (!userId && !expIdParam.startsWith("local-"))) {
      if (!expIdParam) setLoadedExp(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        if (expIdParam.startsWith("local-")) await waitForLocalExplorations();
        const exp = expIdParam.startsWith("local-")
          ? loadLocalExploration(expIdParam)
          : await getExploration(userId!, expIdParam);
        if (cancelled) return;
        if (!exp) {
          setConfigError({ key: "explorer.evaluationLoadFailed" });
          return;
        }
        applyExplorationConfig(exp.config, exp.name, { id: exp.id, name: exp.name });
      } catch {
        if (!cancelled) {
          setConfigError({ key: "explorer.evaluationLoadFailed" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, expIdParam, applyExplorationConfig]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingSeries(null);
  }, []);

  const openAddSeriesModal = useCallback(() => {
    setEditingSeries(null);
    setModalOpen(true);
  }, []);

  const currentExplorationConfig = useMemo(
    (): SavedExplorationConfig => ({
      series,
      chartType,
      presetId: "all",
      customStartStr: "",
      customEndStr: "",
      measurementRunIds: runIds,
      hiddenSeriesNames: [...hiddenSeriesNames],
      plotMode,
      xyAxisX,
      xyAxisY,
      xyFitMode,
      xyzAxisX,
      xyzAxisY,
      xyzAxisZ,
      xyzFitMode,
      diurnalShowMedian,
      diurnalShowPoints,
      diurnalPeriod,
      diurnalCentralPercents,
    }),
    [
      series,
      chartType,
      runIds,
      hiddenSeriesNames,
      plotMode,
      xyAxisX,
      xyAxisY,
      xyFitMode,
      xyzAxisX,
      xyzAxisY,
      xyzAxisZ,
      xyzFitMode,
      diurnalShowMedian,
      diurnalShowPoints,
      diurnalPeriod,
      diurnalCentralPercents,
    ],
  );

  useEffect(() => {
    if (!isDraftContext) return;
    if (typeof window === "undefined") return;
    if (series.length === 0) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    try {
      const payload: PersistedDraft = {
        config: currentExplorationConfig,
        name: explorationName,
        savedAt: Date.now(),
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Storage nicht verfügbar (privater Modus/Quota) — Entwurf bleibt nur im Speicher.
    }
  }, [isDraftContext, series.length, currentExplorationConfig, explorationName]);

  const discardDraft = useCallback(() => {
    if (typeof window !== "undefined") window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    setSeries([]);
    setExplorationName("");
    setDraftBannerVisible(false);
    setConfigError(null);
    setHiddenSeriesNames(new Set());
  }, []);

  const chartBoxRef = useRef<HTMLDivElement | null>(null);
  const [pngExporting, setPngExporting] = useState(false);
  const [svgExporting, setSvgExporting] = useState(false);

  const exportBaseFilename = useCallback(() => {
    const name = (explorationName.trim() || "analytics").replace(/[^a-z0-9]+/gi, "_").toLowerCase();
    const stamp = new Date().toISOString().slice(0, 10);
    return `${name || "analytics"}_${stamp}`;
  }, [explorationName]);

  const plotRef = useRef<HTMLDivElement|null>(null);
  async function exportFigure(format:"png"|"svg"){
    if (!plotRef.current) return;
    const setBusy=format==="png"?setPngExporting:setSvgExporting;
    setBusy(true);
    try {
      const plot = plotRef.current as HTMLDivElement & PlotlyHTMLElement;
      const titleHeight = activeRuns.length * 22;
      const layout = {
        ...structuredClone(plot.layout),
        title: { text: activeRuns.map(run => run.label).join("<br>"), x: 0.02, xanchor: "left" as const,
          y: 1, yanchor: "top" as const, yref: "container" as const, pad: { t: 10 }, font: { size: 15 } },
        margin: { ...plot.layout.margin, t: (plot.layout.margin?.t ?? 35) + titleHeight },
      };
      await window.Plotly.downloadImage({ data: structuredClone(plot.data), layout, config: { locale: "de" } }, {
        format, filename: exportBaseFilename(), width: plot.clientWidth, height: plot.clientHeight + titleHeight,
      });
    } catch (err) { setError(String(err)); } finally {setBusy(false);}
  }
  const handleExportCsv = useCallback(() => {
    if (plotMode === "xy") {
      const header = ["zeitpunkt", xyAxisXLabel, xyAxisYLabel];
      const rows = xyPoints.map((p) => [new Date(p.t).toISOString(), p.x, p.y]);
      downloadCsv(`${exportBaseFilename()}.csv`, header, rows);
      void trackEvent({ name: "explorer_exported", params: { format: "csv", plot_mode: plotMode } });
      return;
    }
    if (plotMode === "xyz") {
      const header = ["zeitpunkt", xyzAxisXLabel, xyzAxisYLabel, xyzAxisZLabel];
      const rows = xyzPoints.map((p) => [new Date(p.t).toISOString(), p.x, p.y, p.z]);
      downloadCsv(`${exportBaseFilename()}.csv`, header, rows);
      void trackEvent({ name: "explorer_exported", params: { format: "csv", plot_mode: plotMode } });
      return;
    }
    const header = ["zeitpunkt", ...keys.map((k) => chartSeriesMeta[k]?.label ?? k)];
    const rows = timeSeriesPlotData.map((row: { t: number; [k: string]: unknown }) => {
      const t = (row as { t: number }).t;
      const rec = row as Record<string, unknown>;
      return [
        Number.isFinite(t) ? new Date(t).toISOString() : "",
        ...keys.map((k) => {
          const v = rec[k];
          return typeof v === "number" && Number.isFinite(v) ? v : null;
        }),
      ];
    });
    downloadCsv(`${exportBaseFilename()}.csv`, header, rows);
    void trackEvent({ name: "explorer_exported", params: { format: "csv", plot_mode: plotMode } });
  }, [
    plotMode,
    xyPoints,
    xyAxisXLabel,
    xyAxisYLabel,
    xyzPoints,
    xyzAxisXLabel,
    xyzAxisYLabel,
    xyzAxisZLabel,
    keys,
    chartSeriesMeta,
    timeSeriesPlotData,
    exportBaseFilename,
  ]);

  const canExportCsv =
    (plotMode === "xy" && xyPoints.length > 0) ||
    (plotMode === "xyz" && xyzPoints.length > 0) ||
    ((plotMode === "time" || plotMode === "diurnal") && timeSeriesPlotData.length > 0);

  const handleSaveModal = useCallback(
    (cfg: ExplorerSeriesConfig, editPreviousName?: string) => {
      const colorOk = HEX_COLOR.test(cfg.color.trim())
        ? cfg.color.trim()
        : explorerColorAtIndex(series.length);
      const next: ExplorerSeriesConfig = { ...cfg, color: colorOk };
      setConfigError(null);

      if (editPreviousName !== undefined) {
        setSeries((list) => list.map((s) => (s.variableName === editPreviousName ? next : s)));
      } else {
        setSeries((list) => [...list, next]);
        void trackEvent({ name: "explorer_series_added" });
      }
      closeModal();
    },
    [series.length, closeModal],
  );

  const removeSeries = useCallback((variableName: string) => {
    setSeries((p) => p.filter((x) => x.variableName !== variableName));
    setHiddenSeriesNames((prev) => {
      if (!prev.has(variableName)) return prev;
      const next = new Set(prev);
      next.delete(variableName);
      return next;
    });
  }, []);

  useEffect(() => {
    if (sourcesUnique.length === 0) {
      setRawById({});
      setDisplayLabelByCatalogId({});
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    const applyProcessed = (processed: ReturnType<typeof applyEntsoeBlobEntries>) => {
      setDisplayLabelByCatalogId(processed.labels);
      setRawById(processed.rawById);
      if (processed.errors.length) setError(processed.errors.join(" · "));
      else setError(null);
      setTitleCacheRevision((n) => n + 1);
    };

    const run = async () => {
      ensureEntsoeTitleCacheLoaded();
      const boot: Record<string, string> = {};
      for (const { catalogId, zone } of sourcesUnique) {
        const c = catalogEntryForId(catalogId, zone);
        if (!c) continue;
        boot[explorerSourceKey(catalogId, zone)] = getCatalogDisplayLabel(
          c,
          locale,
          getEntsoeTitleForBlobPath(c.blobPath),
        );
      }
      setDisplayLabelByCatalogId(boot);

      setLoading(true);
      try {
        const entries = await fetchBlobsForSources(sourcesUnique);
        if (!cancelled) applyProcessed(applyEntsoeBlobEntries(sourcesUnique, entries, locale));
      } catch (e) {
        if (!cancelled) {
          setRawById({});
          setError(e instanceof Error ? e.message : t("explorer.loadFailed"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [sourcesUnique, locale, t]);

  const fmtTime = useCallback((ms: number) => formatLocalDateTimeShort(ms), []);

  const fmtDiurnalTime = useCallback(
    (ms: number) => formatDiurnalAxisTick(ms, diurnalPeriod),
    [diurnalPeriod],
  );

  const chartTimeTickFormatter = plotMode === "diurnal" ? fmtDiurnalTime : fmtTime;

  const diurnalUncertaintyLayers =
    plotMode === "diurnal" && (diurnalShowMedian || diurnalCentralPercents.length > 0);
  const diurnalCentralPercentsSorted = useMemo(
    () => [...diurnalCentralPercents].sort((a, b) => b - a),
    [diurnalCentralPercents],
  );

  const renderTimeSeriesTooltip = useCallback(
    (props: TooltipContentProps) =>
      diurnalUncertaintyLayers ? (
        <ExplorerDiurnalTooltip
          {...props}
          fmtTime={chartTimeTickFormatter}
          unitFooter={chartUnitLabel}
          formulaMode={false}
          keys={visibleKeys}
          chartSeriesMeta={chartSeriesMeta}
          showMedian={diurnalShowMedian}
          centralPercentsSorted={diurnalCentralPercentsSorted}
        />
      ) : (
        <ChartTooltip {...props} fmtTime={chartTimeTickFormatter} unitFooter={chartUnitLabel} />
      ),
    [
      diurnalUncertaintyLayers,
      chartTimeTickFormatter,
      chartUnitLabel,
      visibleKeys,
      chartSeriesMeta,
      diurnalShowMedian,
      diurnalCentralPercentsSorted,
    ],
  );

  const canShowTimeRange = series.length > 0;
  const canShowToolbar = !loading && series.length > 0 && chartData.length > 0;

  const hasRenderableTime =
    (plotMode === "time" || plotMode === "diurnal") &&
    filteredChartData.length > 0 &&
    timeSeriesPlotData.length > 0 &&
    keys.length > 0 &&
    !loading;

  const hasRenderableXY =
    plotMode === "xy" && !loading && xyChannelOptions.length >= 2 && xyPoints.length > 0;

  const hasRenderableXYZ =
    plotMode === "xyz" &&
    !loading &&
    xyzChannelOptions.length >= 3 &&
    xyzSurfaceBuild !== null;

  const isFormulaPlot = false;
  const multiStack = !isFormulaPlot && chartType === "stack";

  const defaultModalColor = explorerColorAtIndex(series.length);

  const hasPlotModeExtras =
    plotMode === "diurnal" || plotMode === "xy" || plotMode === "xyz";

  return (
    <div className="analytics-workspace flex min-h-0 flex-1 flex-col overflow-y-auto">
      <AddSeriesModal
        open={modalOpen}
        onClose={closeModal}
        onSave={handleSaveModal}
        onSaveComparisonPreset={(configs) => {
          setConfigError(null);
          setSeries((current) => [...current, ...configs]);
          closeModal();
        }}
        takenVariableNames={takenVariableNames}
        initial={editingSeries}
        defaultColor={defaultModalColor}
        blobDisplayLabelByCatalogId={displayLabelByCatalogId}
        titleCacheRevision={titleCacheRevision}
      />

      <div className="px-6 pt-5">
        <SurfaceHeader
          title={explorationName.trim() || (
            <h1 className="min-w-0 max-w-full">
              <img src="/powermonitor-wordmark.png" alt="PowerMonitor" width={571} height={83}
                className="block h-auto w-48 max-w-full" />
            </h1>
          )}
          actions={
            <div className="flex flex-wrap items-end gap-3">
              <div className="analytics-toolbar-actions flex flex-wrap items-center gap-1.5">
              {canShowToolbar ? (
                <>
                  <IconButton
                    size="md"
                    icon="table"
                    label={t("explorer.exportCsv")}
                    onClick={handleExportCsv}
                    disabled={!canExportCsv}
                  />
                  {plotMode === "time" || plotMode === "diurnal" || plotMode === "xy" ? (
                    <IconButton
                      size="md"
                      icon="image"
                      label={pngExporting ? t("explorer.exportingPng") : t("explorer.exportPng")}
                      onClick={() => void exportFigure("png")}
                      disabled={pngExporting}
                    />
                  ) : null}
                  {plotMode !== "xyz" ? <SvgExportButton onClick={() => void exportFigure("svg")} disabled={svgExporting} /> : null}
                </>
              ) : null}
              <button type="button" className={toolbarButtonClassName} onClick={onOpenEvaluations}>
                <Icon name="folder" size={16} /> Auswertungen öffnen
              </button>
              <SaveExplorationButton
                config={currentExplorationConfig}
                existingId={loadedExp?.id}
                initialName={explorationName.trim() || loadedExp?.name}
                disabled={series.length === 0}
                onSaved={(id, name) => {
                  setLoadedExp({ id, name });
                  setExplorationName(name);
                  if (typeof window !== "undefined") window.localStorage.removeItem(DRAFT_STORAGE_KEY);
                  if (expIdParam !== id) {
                    router.replace(`/analytics?exp=${encodeURIComponent(id)}`);
                  }
                }}
              />
              </div>
            </div>
          }
        />
      </div>

      <div className="pm-exp-row">
      <div className="pm-exp-main">
      {draftBannerVisible ? (
        <div className="analytics-draft-banner mx-6 mb-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 py-2 text-[13px] text-[var(--fg-default)]">
          <span>{t("explorer.draftRestored")}</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={discardDraft}
              className="min-h-8 rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 font-medium hover:bg-[var(--bg-hover)]"
            >
              {t("explorer.discardDraft")}
            </button>
            <button
              type="button"
              onClick={() => setDraftBannerVisible(false)}
              aria-label={t("explorer.dismissHint")}
              className="flex size-8 items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--bg-hover)]"
            >
              <Icon name="close" size={16} strokeWidth={2} />
            </button>
          </div>
        </div>
      ) : null}

      <div className="explorer-control-card">
        <div id="analytics-series-controls" className="explorer-control-card-row analytics-series-controls">
          <span className="explorer-field-label">{t("explorer.variables")}</span>
          <ExplorerSeriesPanel
            variant="toolbar"
            series={series}
            displayLabelByCatalogId={displayLabelByCatalogId}
            onAddClick={openAddSeriesModal}
            onEdit={(cfg) => {
              setEditingSeries(cfg);
              setModalOpen(true);
            }}
            onRemove={removeSeries}
            disabled={loading}
            hiddenSeriesNames={hiddenSeriesNames}
            onToggleVisibility={toggleSeriesVisibility}
          />
        </div>

        <div id="analytics-analysis-controls" className="explorer-control-card-row explorer-control-card-row--controls analytics-analysis-controls">
          <div className="explorer-control-field">
            <span className="explorer-field-label">{t("explorer.presentation")}</span>
            <ModeTabs
              size="sm"
              ariaLabel={t("explorer.presentationAria")}
              options={[
                { id: "time", label: t("explorer.plotTime") },
                { id: "diurnal", label: t("explorer.plotDiurnal") },
                { id: "xy", label: t("explorer.plotXy") },
                { id: "xyz", label: t("explorer.plotXyz") },
              ]}
              value={plotMode}
              onChange={setPlotMode}
            />
          </div>

          {(plotMode === "time" || plotMode === "diurnal") && (
            <div className="explorer-control-field">
              <span className="explorer-field-label">{t("explorer.chartTypeAria")}</span>
              <ChartTypeSelector
                compact
                value={chartType}
                onChange={setChartType}
                formulaEmpty
                disabled={loading}
              />
            </div>
          )}

          {canShowTimeRange ? (
            <div className="explorer-control-field measurement-run-field" role="group" aria-labelledby="measurement-run-heading">
              <span className="explorer-field-label" id="measurement-run-heading">Messreihen</span>
              <div className="mode-tabs mode-tabs-sm measurement-run-options">
                {measurementRuns.map(run => (
                  <label key={run.id} className={runIds.includes(run.id) ? "mode-tab mode-tab-active" : "mode-tab"}>
                    <input type="checkbox" checked={runIds.includes(run.id)}
                      onChange={() => setRunIds(ids => ids.includes(run.id) ? ids.filter(id => id !== run.id) : [...ids, run.id])} />
                    <span className="measurement-run-mark" aria-hidden="true">✓</span>
                    {run.label}
                  </label>
                ))}
              </div>
              {runIds.some(id => id.startsWith("vergleich-")) && (
                <p className="mt-2 text-xs text-[var(--fg-muted)]">
                  Vergleichsmonate: Netzfrequenz von Energy-Charts / Fraunhofer ISE in Freiburg (1 s),
                  als 1-Minuten-Mittelwerte.
                  Spannung, THD und Harmonische liegen dort nicht vor.
                  Regionale Modelle für Mainz und Bonn sind keine Messungen am Freiburger Frequenzmessort.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {hasPlotModeExtras ? (
          <div className="explorer-control-card-row explorer-control-card-row--controls explorer-control-card-row--extras">
            {plotMode === "diurnal" ? (
              <>
                <div className="explorer-control-field min-w-[min(100%,14rem)]">
                  <span className="explorer-field-label">{t("explorer.statistics")}</span>
                  <DiurnalStatsControls
                    loading={loading}
                    diurnalShowMedian={diurnalShowMedian}
                    onMedianChange={setDiurnalShowMedian}
                    diurnalCentralPercents={diurnalCentralPercents}
                    onToggleCentralPercent={(pct, checked) =>
                      setDiurnalCentralPercents((prev) =>
                        checked ? [...prev, pct].sort((a, b) => b - a) : prev.filter((x) => x !== pct),
                      )
                    }
                  />
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.averaging")}</span>
                  <ModeTabs
                    size="sm"
                    ariaLabel={t("explorer.diurnalPeriodAria")}
                    options={[
                      { id: "day", label: t("explorer.periodDay") },
                      { id: "week", label: t("explorer.periodWeek") },
                      { id: "month", label: t("explorer.periodMonth") },
                    ]}
                    value={diurnalPeriod}
                    onChange={(id) => setDiurnalPeriod(id as DiurnalPeriod)}
                  />
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">Punkte</span>
                  <label className="flex min-h-9 items-center gap-2 text-sm text-neutral-700">
                    <input type="checkbox" checked={diurnalShowPoints}
                      onChange={(event) => setDiurnalShowPoints(event.target.checked)}
                      className="accent-[#216956]" />
                    Punkte anzeigen
                  </label>
                </div>
              </>
            ) : null}

            {plotMode === "xy" ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.axisX")}</span>
                  <ExplorerPillSelect
                    value={effectiveXYAxes.axisX}
                    onChange={(e) => onXYAxisXChange(e.target.value)}
                    disabled={loading || xyChannelOptions.length === 0}
                    aria-label={t("explorer.axisX")}
                  >
                    {xyChannelOptions.map((k) => (
                      <option key={k} value={k}>
                        {chartSeriesMeta[k]?.label ?? k}
                      </option>
                    ))}
                  </ExplorerPillSelect>
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.axisY")}</span>
                  <ExplorerPillSelect
                    value={effectiveXYAxes.axisY}
                    onChange={(e) => onXYAxisYChange(e.target.value)}
                    disabled={loading || xyChannelOptions.length === 0}
                    aria-label={t("explorer.axisY")}
                  >
                    {xyChannelOptions.map((k) => (
                      <option key={k} value={k}>
                        {chartSeriesMeta[k]?.label ?? k}
                      </option>
                    ))}
                  </ExplorerPillSelect>
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.fit")}</span>
                  <ModeTabs
                    size="sm"
                    ariaLabel={t("explorer.fitAria")}
                    options={[
                      { id: "off", label: t("explorer.fitOff") },
                      { id: "line", label: t("explorer.fitLine") },
                      { id: "curve", label: t("explorer.fitCurve") },
                    ]}
                    value={xyFitMode}
                    onChange={(id) => setXYFitMode(id as ExplorerXYFitMode)}
                  />
                </div>
              </div>
            ) : null}

            {plotMode === "xyz" ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.axisX")}</span>
                  <ExplorerPillSelect
                    value={effectiveXYZAxes.axisX}
                    onChange={(e) => onXYZAxisXChange(e.target.value)}
                    disabled={loading || xyzChannelOptions.length === 0}
                    aria-label={t("explorer.axisX")}
                  >
                    {xyzChannelOptions.map((k) => (
                      <option key={k} value={k}>
                        {chartSeriesMeta[k]?.label ?? k}
                      </option>
                    ))}
                  </ExplorerPillSelect>
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.axisY")}</span>
                  <ExplorerPillSelect
                    value={effectiveXYZAxes.axisY}
                    onChange={(e) => onXYZAxisYChange(e.target.value)}
                    disabled={loading || xyzChannelOptions.length === 0}
                    aria-label={t("explorer.axisY")}
                  >
                    {xyzChannelOptions.map((k) => (
                      <option key={k} value={k}>
                        {chartSeriesMeta[k]?.label ?? k}
                      </option>
                    ))}
                  </ExplorerPillSelect>
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.axisZ")}</span>
                  <ExplorerPillSelect
                    value={effectiveXYZAxes.axisZ}
                    onChange={(e) => onXYZAxisZChange(e.target.value)}
                    disabled={loading || xyzChannelOptions.length === 0}
                    aria-label={t("explorer.axisZ")}
                  >
                    {xyzChannelOptions.map((k) => (
                      <option key={k} value={k}>
                        {chartSeriesMeta[k]?.label ?? k}
                      </option>
                    ))}
                  </ExplorerPillSelect>
                </div>
                <div className="explorer-control-field">
                  <span className="explorer-field-label">{t("explorer.fit")}</span>
                  <ModeTabs
                    size="sm"
                    ariaLabel={t("explorer.fitSurfaceAria")}
                    options={[
                      { id: "plane", label: t("explorer.fitPlane") },
                      { id: "surface", label: t("explorer.fitSurfaceQuad") },
                      { id: "loess", label: "LOESS" },
                    ]}
                    value={xyzFitMode}
                    onChange={(id) => setXYZFitMode(id as ExplorerXYZFitMode)}
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {canShowToolbar && chartRenderDownsampled ? (
          <div className="explorer-control-card-row">
            <p className="text-xs text-[var(--fg-subtle)]" role="status">
              {t("common.condensedDisplay")} ({formatInt(timeSeriesRenderData.length)} {t("common.ofPoints")}{" "}
              {formatInt(timeSeriesPlotData.length)} {t("common.points")}).
            </p>
          </div>
        ) : null}
      </div>

      <div className="analytics-chart-region flex min-h-0 flex-1 flex-col px-6 pb-6 pt-2">
        <div
          ref={chartBoxRef}
          className="explorer-chart-surface flex min-h-0 flex-1 flex-col rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-sm)] sm:p-4"
        >
        {!loading && (configError || error) && (
          <div role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
            {configError ? t(configError.key, configError.params) : <>
              <strong className="font-medium">{t("explorer.partialLoad")}</strong>{" "}
              <span className="opacity-90">{dataLoadFailedMessage(error)}</span>
            </>}
          </div>
        )}
        {!loading && !configError && !error && emptySeriesLabels.length > 0 && (
          <p role="status" className="mb-3 text-sm text-[var(--fg-muted)]">
            {t("explorer.seriesWithoutData", { series: emptySeriesLabels.join(", ") })}
          </p>
        )}
        {loading ? (
          <div className="flex min-h-[320px] flex-1 items-center justify-center text-sm text-neutral-500">
            {t("charts.loadingSeries")}
          </div>
        ) : series.length === 0 ? (
          <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-5 px-4 py-8 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <p className="text-sm font-medium text-[var(--fg-default)]">{t("explorer.noVariableSelected")}</p>
              <p className="max-w-xs text-xs text-[var(--fg-subtle)]">{t("explorer.emptyStateHint")}</p>
            </div>
            <button
              type="button"
              onClick={openAddSeriesModal}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
            >
              {t("explorer.addVariableButton")}
            </button>
            <div className="flex w-full max-w-2xl flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                {t("explorer.orStartTemplate")}
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                {countryTemplates.map((preset) => {
                  const localized = localizedDefaultExploration(preset, locale);
                  return (
                  <Link
                    key={localized.id}
                    href={`/analytics?preset=${encodeURIComponent(localized.id)}`}
                    title={localized.description}
                    className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--fg-default)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    {localized.name}
                  </Link>
                  );
                })}
              </div>
            </div>
          </div>
        ) : plotMode === "xyz" && xyzChannelOptions.length < 3 ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.xyzNeedThreeVars")}
          </div>
        ) : plotMode === "xyz" && xyzChannelOptions.length >= 3 && xyzPoints.length < 3 ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.xyzNoCommonTimestamps")}
          </div>
        ) : plotMode === "xyz" && xyzPoints.length >= 3 && !xyzSurfaceBuild ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.xyzSurfaceFailed")}
          </div>
        ) : plotMode === "xyz" && hasRenderableXYZ && xyzSurfaceBuild ? (
          <PlotlyFigure onExportPng={() => void exportFigure("png")} formatTime={chartTimeTickFormatter} plotRef={plotRef} spec={{mode:"xyz",points:xyzPoints,grid:xyzSurfaceBuild.grid,ranges:xyzAxisDomains,labels:[xyzAxisXLabel,xyzAxisYLabel,xyzAxisZLabel]}}/>
        ) : plotMode === "xy" && xyChannelOptions.length < 2 ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.xyNeedTwoChannels")}
          </div>
        ) : plotMode === "xy" && !hasRenderableXY && xyChannelOptions.length >= 2 ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.xyNoCommonTimestamps")}
          </div>
        ) : plotMode === "xy" && hasRenderableXY && xyScatterDomain ? (
          <PlotlyFigure onExportPng={() => void exportFigure("png")} formatTime={chartTimeTickFormatter} plotRef={plotRef} spec={{mode:"xy",points:xyPoints,ranges:xyScatterDomain,labels:[xyAxisXLabel,xyAxisYLabel],fits:xyFitLinePolylines??[],curve:xyFitMode==="curve"}}/>
        ) : !hasRenderableTime && chartData.length > 0 ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">
            {t("explorer.noMatchingPoints")}
          </div>
        ) : !hasRenderableTime ? (
          <div className="flex min-h-[200px] items-center text-sm text-neutral-500">{t("charts.noDataPoints")}</div>
        ) : (
          <div className="w-full min-w-0">
            <PlotlyFigure onExportPng={() => void exportFigure("png")} formatTime={chartTimeTickFormatter} plotRef={plotRef} spec={{
              mode:plotMode,period:diurnalPeriod,type:chartType,rows:timeSeriesPlotData,domain:timeSeriesXDomain,
              median:plotMode==="diurnal"&&diurnalShowMedian,bands:plotMode==="diurnal"?diurnalCentralPercents:[],
              showPoints:plotMode==="diurnal"&&diurnalShowPoints,
              sampleRows:plotMode==="diurnal"&&diurnalShowPoints?filteredChartData:undefined,
              series:visibleKeys.map(key=>({key,label:chartSeriesMeta[key]?.label??key,color:chartSeriesMeta[key]?.color??"#216956",unit:yAxisLayout.axes.find(axis=>axis.id===axisIdForKey(key))?.unit??""}))
            }}/>
            {legendItems.length > 0 ? (
              <div className="mt-2" data-chart-export-legend>
                <ClickableSeriesLegend
                  className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
                  items={legendItems}
                  hiddenKeys={hiddenSeriesNames}
                  onToggle={toggleSeriesVisibility}
                />
              </div>
            ) : null}
          </div>
        )}
        </div>
      </div>
      </div>

      </div>
    </div>
  );
}
