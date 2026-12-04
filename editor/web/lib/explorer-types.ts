export type ExplorerPipelineStep = {
  operatorId: string;
  /** Resolved parameter values; defaults from registry if missing. */
  params: Record<string, number>;
};

/** One ENTSO-E blob source inside a composed variable, with its own operator pipeline. */
export type ExplorerVariableSource = {
  catalogId: string;
  /** ENTSO-E bidding zone for this source (may differ per source in one variable). */
  zone: string;
  pipeline: ExplorerPipelineStep[];
  /** Stable full source title used in [source name] formula references. */
  formulaName?: string;
};

/**
 * One chart variable: sources combined via optional formula using letters or [source names].
 * Without formula and multiple sources, values are summed on the union timeline.
 */
export type ExplorerSeriesConfig = {
  sources: ExplorerVariableSource[];
  /** Expression using letters, [source names], or legacy s0, s1; empty → sum. */
  sourceFormula: string;
  /** Operators applied after combining the sources and evaluating mathjs. */
  resultPipeline?: ExplorerPipelineStep[];
  /** Identifier for x–y / x–y–z axis dropdowns; unique per exploration */
  variableName: string;
  /** Legend / UI label */
  displayName: string;
  /** Stroke/fill color (hex), e.g. #15803d */
  color: string;
};

/** Max number of variables per exploration. */
export const EXPLORER_MAX_SERIES = 8;

/** Max ENTSO-E sources per single variable. */
export const EXPLORER_MAX_SOURCES_PER_VARIABLE = 8;
