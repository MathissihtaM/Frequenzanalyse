import manifest from "./beispiele-vorlagen.json";
import type { DefaultExploration } from "./explorer-defaults";

type ReviewedExample = {
  id: string; name: string; folder: string; description: string;
  defaultRun: string; axisX: string; axisY: string;
  series: { catalogId: string; key: string; label: string }[];
};

/** Fixed paired samples and controls are calculated offline, with provenance. */
export const REVIEWED_EXAMPLES: DefaultExploration[] = (manifest as ReviewedExample[]).map(example => ({
  id: example.id, name: example.name, folder: example.folder, description: example.description,
  config: {
    series: example.series.map((series, index) => ({
      variableName: series.key, displayName: series.label,
      color: ["#216956", "#9d593c", "#2666a5", "#a34e7d", "#5c7935", "#7b579f", "#316e70", "#9e642d"][index % 8]!,
      sourceFormula: "", sources: [{ catalogId: series.catalogId, zone: "DE_LU", pipeline: [] }],
    })),
    chartType: "line", presetId: "all", customStartStr: "", customEndStr: "",
    measurementRunIds: [example.defaultRun], plotMode: "xy",
    xyAxisX: example.axisX, xyAxisY: example.axisY, xyFitMode: "line",
    xyzAxisX: "", xyzAxisY: "", xyzAxisZ: "", xyzFitMode: "plane",
  },
}));
