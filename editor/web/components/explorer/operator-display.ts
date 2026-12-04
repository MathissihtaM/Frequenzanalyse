import { displayNumber } from "@/lib/explorer-number-format";
import type { ExplorerPipelineStep } from "@/lib/explorer-types";
import {
  defaultParamValues,
  RECURRING_TIME_FILTER,
  recurringTimeSettings,
  clockTime,
  weekdays,
  getOperatorById,
  type SeriesOperatorDef,
} from "@/lib/operator-registry";
import { localizeOperatorDef, type LocalizedOperatorDef } from "@/lib/i18n/explorer-operators";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

const SHORT_LABELS: Record<string, string> = {
  [RECURRING_TIME_FILTER]: "Zeitfenster",
  abs: "|x|",
  quarter_hour_slope: "Steigung 15 min",
  rolling_mean: "Ø",
  rolling_max: "max",
  rolling_min: "min",
  threshold_filter: "filt",
  threshold_clip: "clip",
  mean_line: "μ",
  median_line: "med",
  quantile_line: "q",
  cumsum: "Σ",
  diff: "Δ",
  normalize: "0–1",
  zscore: "z",
};

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

export function operatorShortLabel(def: SeriesOperatorDef): string {
  return SHORT_LABELS[def.id] ?? def.id.split("_")[0] ?? def.id;
}

export function operatorParamText(def: SeriesOperatorDef, params: Record<string, number>): string | null {
  if (def.id === RECURRING_TIME_FILTER) {
    const { weekly, startDay, endDay, startTime, endTime } = recurringTimeSettings(params);
    const start = clockTime(startTime);
    const end = clockTime(endTime);
    return weekly ? `${weekdays[startDay]?.slice(0, 2)} ${start}–${weekdays[endDay]?.slice(0, 2)} ${end}`
      : `${start}–${end}`;
  }
  if (def.params.length === 0) return null;
  if (def.params.length === 1) {
    const p = def.params[0]!;
    const v = params[p.id] ?? p.default;
    if (p.id === "hours") return `${displayNumber.format(v)}h`;
    if (p.id === "q") return `q=${displayNumber.format(v)}`;
    return `${displayNumber.format(v)}`;
  }
  return def.params
    .map((p) => {
      const v = params[p.id] ?? p.default;
      return `${p.id.slice(0, 3)} ${displayNumber.format(v)}`;
    })
    .join(", ");
}

export function formatOperatorChip(
  def: SeriesOperatorDef,
  step: ExplorerPipelineStep,
  t?: TranslateFn,
) {
  const localized = t ? localizeOperatorDef(def, t) : null;
  return {
    shortLabel: operatorShortLabel(def),
    paramText: operatorParamText(def, step.params),
    label: localized?.label ?? def.id,
  };
}

export function cloneStep(step: ExplorerPipelineStep): ExplorerPipelineStep {
  return { operatorId: step.operatorId, params: { ...step.params } };
}

export function replaceStepOperator(
  step: ExplorerPipelineStep,
  operatorId: string,
): ExplorerPipelineStep {
  const def = getOperatorById(operatorId);
  if (!def) return step;
  return { operatorId, params: defaultParamValues(def) };
}

export type { LocalizedOperatorDef };
