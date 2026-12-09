import type { SavedExplorationConfig } from "@/lib/user-data";
import { isRetiredOperator, migrateSavedEvaluation } from "./retired-operators.mjs";
import { catalogIdForZone, zoneFromCatalogId } from "@/lib/catalog-zone";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { EXPLORER_MAX_SERIES, EXPLORER_MAX_SOURCES_PER_VARIABLE, type ExplorerPipelineStep, type ExplorerSeriesConfig } from "@/lib/explorer-types";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function pipeline(value: unknown): ExplorerPipelineStep[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const steps: ExplorerPipelineStep[] = [];
  for (const raw of value) {
    const step = record(raw);
    if (!step || typeof step.operatorId !== "string") return null;
    if (isRetiredOperator(step.operatorId)) continue;
    const params: Record<string, number> = {};
    for (const [key, val] of Object.entries(record(step.params) ?? {})) {
      if (typeof val === "number" && Number.isFinite(val)) params[key] = val;
    }
    steps.push({ operatorId: step.operatorId, params });
  }
  return steps;
}

/** Validate nested data before applying it; missing older display options keep their defaults. */
function normalizeSharedConfig(value: unknown): SavedExplorationConfig | null {
  const config = record(migrateSavedEvaluation({ config: value }).config);
  if (!config || !Array.isArray(config.series) || config.series.length > EXPLORER_MAX_SERIES) return null;
  const series: ExplorerSeriesConfig[] = [];
  const names = new Set<string>();
  for (const raw of config.series) {
    const item = record(raw);
    if (!item || typeof item.variableName !== "string" || !item.variableName.trim()) return null;
    const variableName = item.variableName.trim();
    if (names.has(variableName)) return null;
    names.add(variableName);
    const legacyZone = typeof item.zone === "string" && item.zone ? item.zone : DEFAULT_ZONE;
    const rawSources = Array.isArray(item.sources) ? item.sources
      : typeof item.catalogId === "string" ? [{
        catalogId: catalogIdForZone(item.catalogId, legacyZone),
        zone: legacyZone,
        pipeline: record(config.pipelines)?.[variableName] ?? [],
      }] : null;
    if (!rawSources?.length || rawSources.length > EXPLORER_MAX_SOURCES_PER_VARIABLE) return null;
    const sources: ExplorerSeriesConfig["sources"] = [];
    for (const rawSource of rawSources) {
      const source = record(rawSource);
      if (!source || typeof source.catalogId !== "string" || !source.catalogId) return null;
      const steps = pipeline(source.pipeline);
      if (!steps) return null;
      sources.push({
        catalogId: source.catalogId,
        zone: typeof source.zone === "string" && source.zone ? source.zone : zoneFromCatalogId(source.catalogId) || legacyZone,
        pipeline: steps,
        ...(typeof source.formulaName === "string" && source.formulaName.trim() ? { formulaName: source.formulaName.trim() } : {}),
      });
    }
    const resultPipeline = pipeline(item.resultPipeline);
    if (!resultPipeline) return null;
    series.push({
      sources,
      variableName,
      sourceFormula: typeof item.sourceFormula === "string" ? item.sourceFormula : "",
      ...(item.resultPipeline === undefined ? {} : {resultPipeline}),
      displayName: typeof item.displayName === "string" && item.displayName.trim() ? item.displayName : variableName,
      color: typeof item.color === "string" ? item.color : "#6366f1",
    });
  }
  const text = (key: string) => typeof config[key] === "string" ? config[key] as string : "";
  return {
    series,
    chartType: config.chartType === "area" || config.chartType === "stack" || config.chartType === "bar" ? config.chartType : "line",
    presetId: config.presetId === "24h" || config.presetId === "7d" || config.presetId === "90d" || config.presetId === "all" || config.presetId === "custom" ? config.presetId : "30d",
    ...(Array.isArray(config.measurementRunIds) ? {measurementRunIds: config.measurementRunIds.filter((id): id is string => typeof id === "string")} : {}),
    customStartStr: text("customStartStr"),
    customEndStr: text("customEndStr"),
    plotMode: config.plotMode === "diurnal" || config.plotMode === "xy" || config.plotMode === "xyz" ? config.plotMode : "time",
    xyAxisX: text("xyAxisX"),
    xyAxisY: text("xyAxisY"),
    xyFitMode: config.xyFitMode === "line" || config.xyFitMode === "curve" ? config.xyFitMode : "off",
    xyzAxisX: text("xyzAxisX"),
    xyzAxisY: text("xyzAxisY"),
    xyzAxisZ: text("xyzAxisZ"),
    xyzFitMode: config.xyzFitMode === "surface" || config.xyzFitMode === "loess" ? config.xyzFitMode : "plane",
    diurnalShowMedian: config.diurnalShowMedian === true,
    diurnalShowPoints: config.diurnalShowPoints === true,
    diurnalPeriod: config.diurnalPeriod === "week" || config.diurnalPeriod === "month" ? config.diurnalPeriod : "day",
    diurnalCentralPercents: Array.isArray(config.diurnalCentralPercents)
      ? config.diurnalCentralPercents.filter((percent): percent is number => typeof percent === "number" && Number.isFinite(percent) && percent > 0 && percent < 100)
      : [],
  };
}

/**
 * Kodiert eine (auch ungespeicherte) Analytics-Konfiguration URL-sicher als Base64 für
 * `?c=<...>` — macht Entwürfe teilbar, ohne dass ein Account/Speichern nötig ist.
 */
export function encodeExplorationConfig(config: SavedExplorationConfig): string {
  const json = JSON.stringify(config);
  const base64 = globalThis.btoa(unescape(encodeURIComponent(json)));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeExplorationConfig(encoded: string): SavedExplorationConfig | null {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const pad = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
    const json = decodeURIComponent(escape(globalThis.atob(base64 + pad)));
    const parsed: unknown = JSON.parse(json);
    return normalizeSharedConfig(parsed);
  } catch {
    return null;
  }
}
