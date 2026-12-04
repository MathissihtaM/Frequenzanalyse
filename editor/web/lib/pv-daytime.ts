import { RECURRING_TIME_FILTER } from "./operator-registry";
import type { SavedExplorationConfig } from "./user-data";

const pvSources = new Set([
  "gen.B16", "gen.fcSolarDa", "gen.fcSolarId", "mainz-pv", "bonn-pv", "messort-pv",
  "mainz-ee", "bonn-ee", "messort-ee", "vre.load_share", "umrichter-anteil",
]);

export function withPvDaytime(config: SavedExplorationConfig): SavedExplorationConfig {
  if (!config.series.some(series => series.sources.some(source => pvSources.has(source.catalogId)))) return config;
  return {
    ...config,
    series: config.series.map(series => ({
      ...series,
      sources: series.sources.map(source => ({
        ...source,
        pipeline: [...source.pipeline, {
          operatorId: RECURRING_TIME_FILTER,
          params: { weekly: 0, startTime: 360, endTime: 1200 },
        }],
      })),
    })),
  };
}
