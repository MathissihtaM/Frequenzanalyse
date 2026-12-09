import { withPvDaytime } from "@/lib/pv-daytime";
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

function comparison(id: string, name: string, folder: string, a: string, b: string, description: string, plotMode: SavedExplorationConfig["plotMode"] = "time"): DefaultExploration {
  const entry = (catalogId: string) => ENTSOE_CATALOG.find(source => source.id === catalogId)!;
  return { id, name, folder, description, config: {
    ...baseConfig([
      { variableName: "x", displayName: entry(a).label, color: "#216956", sourceFormula: "", sources: [src(a)] },
      { variableName: "y", displayName: entry(b).label, color: "#9d593c", sourceFormula: "", sources: [src(b)] },
    ], "all"), plotMode, xyAxisX: "x", xyAxisY: "y", xyFitMode: "line",
  } };
}

const platformComparisons: DefaultExploration[] = [
  { family: "igcc-volume", direction: "Import", unit: "MW", id: "igcc-frequenz", name: "IGCC-Netting und Netzfrequenz", description: "Veröffentlichter IGCC-Import für 50Hertz als mittlere Leistung neben der Netzfrequenz; fehlende Gegenrichtungen werden nicht als null ergänzt." },
  { family: "picasso-price", direction: "positiv", unit: "EUR/MWh", id: "picasso-frequenz", name: "PICASSO-Grenzpreis und Netzfrequenz", description: "Positiver zentraler aFRR-Grenzpreis für 50Hertz als zeitgewichtetes Minutenmittel; mindestens 57 gültige Sekunden pro Minute." },
  { family: "mari-sa-price", direction: "positiv", unit: "EUR/MWh", id: "mari-frequenz", name: "MARI-Grenzpreis und Netzfrequenz", description: "Positiver Grenzpreis geplanter mFRR-Aktivierungen für 50Hertz neben der Netzfrequenz. Ursprüngliche Viertelstundenwerte." },
].flatMap(spec => {
  const candidates = ENTSOE_CATALOG.filter(source => source.id.startsWith(`ep-50hertz-${spec.family}-`) && source.unit === spec.unit && source.label.includes(spec.direction) && (spec.unit !== "EUR/MWh" || source.label.includes("CBMP")));
  const entry = candidates.find(source => source.label.includes("endgültig")) ?? candidates[0];
  return entry ? [comparison(spec.id, spec.name, "Regelenergie", entry.id, "freq", spec.description)] : [];
});

/** Eingebaute Analytics-Vorlagen (`/analytics?preset=<id>`). */
const templateDefinitions: readonly DefaultExploration[] = [
  ...platformComparisons,
  comparison("pv-frequenz", "PV-Erzeugung und Netzfrequenz", "Markt und Frequenz", "gen.B16", "freq", "PV-Erzeugung und Frequenz im Zeitverlauf. Beide Quellen täglich auf 06–20 Uhr begrenzt."),
  comparison("nrv-frequenz", "NRV-Saldo und Netzfrequenz", "Markt und Frequenz", "nrv-op", "freq", "Betrieblicher deutscher NRV-Saldo neben der Netzfrequenz; keine Differenzierung oder zusätzliche Glättung."),
  comparison("srl-soll-frequenz", "aFRR-Sollwert und Netzfrequenz", "Regelenergie", "rl-srl-soll-minute", "freq", "Sekündlicher deutscher SRL-Sollwert als 60-Sekunden-Mittel neben der Netzfrequenz. Mindestens 57 gültige Sekunden pro Minute; Sollwert ist keine Messung der tatsächlichen Erbringung."),
  comparison("uenb-frequenz-vergleich", "ÜNB-Frequenz und bisherige Frequenzquelle", "Regelenergie", "rl-frequenz-minute", "freq", "Unabhängige Frequenzquellen als Minutenmittel. Unterschiede der Messorte und Geräte beachten."),
  comparison("afrr-abruf-frequenz", "Aktivierte aFRR positiv und Netzfrequenz", "Regelenergie", "rl-20-2-deutschland-positiv", "freq", "Betriebliche aktivierte positive aFRR in Deutschland, Viertelstundenwerte, neben der Netzfrequenz."),
  comparison("pv-frequenz-tagesprofil", "Tagesprofil · PV und Netzfrequenz", "Tagesprofile", "gen.B16", "freq", "Mittlere Tagesprofile beider Quellen während 06–20 Uhr. Unterschiedliche Einheiten auf getrennten Achsen.", "diurnal"),
  comparison("pv-deutschland-ce", "PV · Deutschland und Verbundnetz", "Deutschland und Verbundnetz", "gen.B16", "ce-solar", "Deutsche PV-Erzeugung und kontinentaleuropäische Meldesumme; unterschiedliche Gebietsabdeckung beachten."),
  comparison("last-deutschland-ce", "Last · Deutschland und Verbundnetz", "Deutschland und Verbundnetz", "load.actual", "ce-last", "Deutsche Last und Summe der verfügbaren Verbundnetzgebiete im selben Zeitraum."),
  {
    id: "frequenzdrift-2026-09-16",
    name: "Frequenzdrift · 16. September 2026 (±5 h)",
    description: "15.09.2026 19:00 bis 16.09.2026 12:00 MESZ: Frequenzdrift 00–07 Uhr mit jeweils fünf Stunden Vor- und Nachlauf. Freiburg, Fraunhofer ISE.",
    config: {
      ...baseConfig([
        { variableName: "frequenz", displayName: "Netzfrequenz", color: "#216956",
          sourceFormula: "", sources: [src("freq")] },
        { variableName: "frequenz_geglaettet", displayName: "Frequenz · gleitendes 30-Minuten-Mittel", color: "#9d593c",
          sourceFormula: "", sources: [{ ...src("freq"), pipeline: [{ operatorId: "rolling_mean", params: { hours: 0.5 } }] }] },
      ], "all"),
      measurementRunIds: ["vergleich-drift-2026-09-16"],
    },
  },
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
  folder: template.folder ?? (template.id.startsWith("frequenzdrift") ? "Ereignisse" : "Grundlagen"),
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

