import { withPvDaytime } from "@/lib/pv-daytime";
import { displayNumber } from "@/lib/explorer-number-format";
import type { ExplorerPipelineStep, ExplorerSeriesConfig, ExplorerVariableSource } from "@/lib/explorer-types";
import type { SavedExplorationConfig } from "@/lib/user-data";
import type { RangePresetId } from "@/lib/time-range-filter";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import { catalogEntryById, isCatalogEntryAvailableForZone, scopeCatalogEntry } from "@/lib/catalog-zone";

export type DefaultExploration = {
  id: string;
  folder?: string;
  name: string;
  description: string;
  config: SavedExplorationConfig;
};

function src(catalogId: string): ExplorerVariableSource {
  return { catalogId, zone: DEFAULT_ZONE, pipeline: [] };
}

function baseConfig(
  series: ExplorerSeriesConfig[],
  presetId: RangePresetId,
): SavedExplorationConfig {
  return {
    series,
    chartType: "line",
    presetId,
    customStartStr: "",
    customEndStr: "",
    plotMode: "time",
    xyAxisX: "",
    xyAxisY: "",
    xyFitMode: "off",
    xyzAxisX: "",
    xyzAxisY: "",
    xyzAxisZ: "",
    xyzFitMode: "plane",
  };
}

function xyTemplate(
  id: string,
  folder: string,
  label: string,
  r: number,
  x: ExplorerSeriesConfig,
  y: ExplorerSeriesConfig,
  measurementRunIds?: string[],
): DefaultExploration {
  return {
    id,
    folder,
    name: `${label} · r = ${displayNumber.format(r)}`,
    description: `${x.displayName} und ${y.displayName}. Pearson-r für die voreingestellte Messreihe.`,
    config: {
      ...baseConfig([x, y], "all"),
      measurementRunIds,
      plotMode: "xy",
      xyAxisX: x.variableName,
      xyAxisY: y.variableName,
      xyFitMode: "line",
    },
  };
}

function correlationVariable(
  variableName: string,
  displayName: string,
  catalogIds: string[],
  pipeline: ExplorerPipelineStep[],
  sourceFormula = "",
): ExplorerSeriesConfig {
  return {
    variableName, displayName, sourceFormula,
    color: variableName === "x" ? "#216956" : "#9d593c",
    sources: catalogIds.map(id => ({ ...src(id), pipeline })),
  };
}

const difference = { operatorId: "diff", params: {} };
const slope = { operatorId: "quarter_hour_slope", params: {} };
const mean = { operatorId: "rolling_mean", params: { hours: 1 } };
const frequencySlope = correlationVariable("y", "Frequenzsteigung (Stundenmittel)", ["freq"], [slope, mean]);
const campaignNames = { mainz: "Mainz-Finthen", bonn: "Bonn" };
const frequencyPairs = [
  { id: "pv", name: "PV", sources: ["gen.B16"], mainz: 0.75440032, bonn: 0.58370017 },
  { id: "wind-pv", name: "Wind + PV", sources: ["gen.B16", "gen.B19", "gen.B18"], mainz: 0.70127422, bonn: 0.53242334 },
  { id: "biomasse", name: "Biomasse", sources: ["biomasse"], mainz: -.66652370, bonn: -.68037474 },
  { id: "gas", name: "Erdgas", sources: ["erdgas"], mainz: -.55278219, bonn: -.39159198 },
  { id: "preis", name: "Day-Ahead-Preis", sources: ["mkt.da"], mainz: -.41828328, bonn: -.37286998 },
  { id: "residuallast", name: "Residuallast", sources: ["load.actual", "gen.B16", "gen.B19", "gen.B18"], formula: "a - b - c - d", mainz: -0.63438429, bonn: -0.28238382 },
];

const frequencyTemplates = (["mainz", "bonn"] as const).flatMap(run =>
  frequencyPairs.map(pair => xyTemplate(
    `korrelation-${pair.id}-${run}`,
    `Markt und Frequenz / ${campaignNames[run]}`,
    `Δ ${pair.name} und Frequenzsteigung`,
    pair[run],
    correlationVariable("x", `Δ ${pair.name}`, pair.sources, [difference], pair.formula),
    frequencySlope,
    [run],
  )),
);

const gradients = [
  { id: "gesamt", label: "Alle Messreihen", r: 0.061355029, runs: undefined },
  { id: "mainz", label: "Mainz-Finthen", r: 0.07017162, runs: ["mainz"] },
  { id: "bonn", label: "Bonn", r: 0.059211238, runs: ["bonn"] },
].map(({ id, label, r, runs }) => xyTemplate(
  `korrelation-last-pv-${id}`, "Last und PV", `Lastgradient und PV-Gradient · ${label}`, r,
  correlationVariable("x", "Lastgradient", ["load.actual"], [slope]),
  correlationVariable("y", "PV-Gradient", ["gen.B16"], [slope]),
  runs,
));

/** Eingebaute Analytics-Vorlagen (`/analytics?preset=<id>`). */
const templateDefinitions: readonly DefaultExploration[] = [
  ...frequencyTemplates,
  ...gradients,
  {
    id: "messung-residuallast",
    name: "Frequenz und Residuallast",
    description: "Ist-Last abzüglich Solar, Wind onshore und Wind offshore",
    config: baseConfig([
      { variableName: "frequenz", displayName: "Netzfrequenz", color: "#216956",
        sourceFormula: "", sources: [src("freq")] },
      { variableName: "residuallast", displayName: "Residuallast", color: "#9d593c",
        sourceFormula: "a - b - c - d", sources: [src("load.actual"), src("gen.B16"), src("gen.B19"), src("gen.B18")] },
    ], "all"),
  },
  {
    id: "renewables-vs-da",
    name: "Erneuerbare vs. Day-Ahead-Preis",
    description: "Summierte Ist-Erzeugung (Wind Onshore + Offshore + PV) gegen Day-Ahead-Strompreis",
    config: baseConfig(
      [
        {
          variableName: "erneuerbare_ist",
          displayName: "Erneuerbare (On+Off+PV)",
          color: "#15803d",
          sourceFormula: "",
          sources: [src("gen.B19"), src("gen.B18"), src("gen.B16")],
        },
        {
          variableName: "preis_da",
          displayName: "Day-Ahead-Preis",
          color: "#dc2626",
          sourceFormula: "",
          sources: [src("mkt.da")],
        },
      ],
      "7d",
    ),
  },
  {
    id: "renewables-da-vs-intraday",
    name: "Erneuerbare: Day-Ahead vs. Intraday",
    description: "Summierte EE-Prognose Day-Ahead gegen Intraday (Wind Onshore + Offshore + PV)",
    config: baseConfig(
      [
        {
          variableName: "erneuerbare_da",
          displayName: "Erneuerbare (Day-Ahead)",
          color: "#6366f1",
          sourceFormula: "",
          sources: [src("gen.fcWindOnDa"), src("gen.fcWindOffDa"), src("gen.fcSolarDa")],
        },
        {
          variableName: "erneuerbare_intraday",
          displayName: "Erneuerbare (Intraday)",
          color: "#0284c7",
          sourceFormula: "",
          sources: [src("gen.fcWindOnId"), src("gen.fcWindOffId"), src("gen.fcSolarId")],
        },
      ],
      "7d",
    ),
  },
  {
    id: "market-prices",
    name: "Strompreise im Vergleich",
    description: "Day-Ahead- und Imbalance-Preise (EUR/MWh)",
    config: baseConfig(
      [
        {
          variableName: "preis_da",
          displayName: "Day-Ahead",
          color: "#dc2626",
          sourceFormula: "",
          sources: [src("mkt.da")],
        },
        {
          variableName: "preis_imb_pos",
          displayName: "Imbalance (Long)",
          color: "#7c3aed",
          sourceFormula: "",
          sources: [src("mkt.imbPos")],
        },
        {
          variableName: "preis_imb_neg",
          displayName: "Imbalance (Short)",
          color: "#6366f1",
          sourceFormula: "",
          sources: [src("mkt.imbNeg")],
        },
      ],
      "30d",
    ),
  },
  {
    id: "load-forecasts",
    name: "Lastprognosen im Vergleich",
    description: "Ist-Last und Prognosen (Day-Ahead, Woche, Monat, Jahr voraus)",
    config: baseConfig(
      [
        {
          variableName: "last_ist",
          displayName: "Ist-Last",
          color: "#15803d",
          sourceFormula: "",
          sources: [src("load.total")],
        },
        {
          variableName: "last_da",
          displayName: "Day-Ahead",
          color: "#6366f1",
          sourceFormula: "",
          sources: [src("load.fcDa")],
        },
        {
          variableName: "last_woche",
          displayName: "Woche voraus",
          color: "#0369a1",
          sourceFormula: "",
          sources: [src("load.fcWeek")],
        },
        {
          variableName: "last_monat",
          displayName: "Monat voraus",
          color: "#7c3aed",
          sourceFormula: "",
          sources: [src("load.fcMonth")],
        },
        {
          variableName: "last_jahr",
          displayName: "Jahr voraus",
          color: "#ca8a04",
          sourceFormula: "",
          sources: [src("load.fcYear")],
        },
      ],
      "30d",
    ),
  },
];

export const DEFAULT_EXPLORATIONS = templateDefinitions.map(template => ({
  ...template,
  config: withPvDaytime(template.config),
}));

const byId = new Map(DEFAULT_EXPLORATIONS.map((d) => [d.id, d]));

/** Built-in templates follow the active country; saved user analyses keep their own sources. */
export function explorationForZone(exploration: DefaultExploration, zone: string): DefaultExploration | undefined {
  const series = exploration.config.series.flatMap((item) => {
    const sources = item.sources.flatMap((source) => {
      const entry = catalogEntryById(ENTSOE_CATALOG, source.catalogId, source.zone);
      if (!entry || !isCatalogEntryAvailableForZone(entry, zone)) return [];
      const scoped = scopeCatalogEntry(entry, zone);
      return [{ ...source, catalogId: scoped.id, zone, pipeline: [...source.pipeline] }];
    });
    // A formula's slot references must never shift when unavailable sources are removed.
    if (!sources.length || (item.sourceFormula.trim() && sources.length !== item.sources.length)) return [];
    return [{ ...item, sources }];
  });
  if (series.length < 2 || (exploration.folder && series.some((item, index) => item.sources.length !== exploration.config.series[index]?.sources.length))) return undefined;
  return { ...exploration, config: { ...exploration.config, series } };
}

export function defaultExplorationsForZone(zone: string): DefaultExploration[] {
  return DEFAULT_EXPLORATIONS.flatMap((exploration) => {
    const scoped = explorationForZone(exploration, zone);
    return scoped ? [scoped] : [];
  });
}

export function getDefaultExplorationById(id: string, zone = DEFAULT_ZONE as string): DefaultExploration | undefined {
  const exploration = byId.get(id);
  return exploration ? explorationForZone(exploration, zone) : undefined;
}

