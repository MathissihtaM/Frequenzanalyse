import type { SavedExplorationConfig } from "./user-data";
import { stripRetiredOperators } from "./retired-operators.mjs";

export function withoutLocalZoneLabel(label: string) {
  return label.replace(/\s*\(de[-_]lu\)/gi, "")
    .replace(/\bde_lu_/gi, "").replace(/\bde[-_]lu\b/gi, "").trim();
}

export function withoutLocalZonePrefix(name: string) {
  return name.replace(/^(?:de_lu_)+/i, "");
}

export function normalizeLocalExploration(config: SavedExplorationConfig): SavedExplorationConfig {
  config = stripRetiredOperators(config);
  const names = new Map<string, string>();
  const taken = new Set(config.series.map(item => item.variableName).filter(name => withoutLocalZonePrefix(name) === name));
  const series = config.series.map(item => {
    const base = withoutLocalZonePrefix(item.variableName);
    let variableName = item.variableName;
    if (base !== item.variableName) {
      variableName = base || "serie";
      let suffix = 2;
      while (taken.has(variableName)) variableName = `${base || "serie"}_${suffix++}`;
      taken.add(variableName);
    }
    names.set(item.variableName, variableName);
    return { ...item, variableName, displayName: withoutLocalZoneLabel(item.displayName) || variableName };
  });
  const renamed = (name: string) => names.get(name) ?? name;
  return { ...config, series,
    hiddenSeriesNames: config.hiddenSeriesNames?.map(renamed),
    xyAxisX: renamed(config.xyAxisX), xyAxisY: renamed(config.xyAxisY),
    xyzAxisX: renamed(config.xyzAxisX), xyzAxisY: renamed(config.xyzAxisY), xyzAxisZ: renamed(config.xyzAxisZ),
  };
}
