import "@/lib/i18n/ns/explorer";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import { RECURRING_TIME_FILTER } from "@/lib/operator-registry";
import type { OperatorParamDef, SeriesOperatorDef } from "@/lib/operator-registry";

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

const OPERATOR_LABEL_KEYS: Record<string, TranslationKey> = {
  abs: "explorer.absoluteValueLabel",
  quarter_hour_slope: "explorer.quarterHourSlopeLabel",
  rolling_mean: "explorer.operatorsRollingMeanLabel",
  rolling_max: "explorer.operatorsRollingMaxLabel",
  rolling_min: "explorer.operatorsRollingMinLabel",
  threshold_filter: "explorer.operatorsThresholdFilterLabel",
  threshold_clip: "explorer.operatorsThresholdClipLabel",
  mean_line: "explorer.operatorsMeanLineLabel",
  median_line: "explorer.operatorsMedianLineLabel",
  quantile_line: "explorer.operatorsQuantileLineLabel",
  cumsum: "explorer.operatorsCumsumLabel",
  diff: "explorer.operatorsDiffLabel",
  normalize: "explorer.operatorsNormalizeLabel",
  zscore: "explorer.operatorsZscoreLabel",
};

const OPERATOR_DESC_KEYS: Record<string, TranslationKey> = {
  abs: "explorer.absoluteValueDesc",
  quarter_hour_slope: "explorer.quarterHourSlopeDesc",
  rolling_mean: "explorer.operatorsRollingMeanDesc",
  rolling_max: "explorer.operatorsRollingMaxDesc",
  rolling_min: "explorer.operatorsRollingMinDesc",
  threshold_filter: "explorer.operatorsThresholdFilterDesc",
  threshold_clip: "explorer.operatorsThresholdClipDesc",
  mean_line: "explorer.operatorsMeanLineDesc",
  median_line: "explorer.operatorsMedianLineDesc",
  quantile_line: "explorer.operatorsQuantileLineDesc",
  cumsum: "explorer.operatorsCumsumDesc",
  diff: "explorer.operatorsDiffDesc",
  normalize: "explorer.operatorsNormalizeDesc",
  zscore: "explorer.operatorsZscoreDesc",
};

const PARAM_LABEL_KEYS: Record<string, TranslationKey> = {
  hours: "explorer.operatorParamHours",
  min: "explorer.operatorParamMinFilter",
  max: "explorer.operatorParamMaxFilter",
  q: "explorer.operatorParamQuantile",
};

/** Param ids that share `min`/`max` ids but need clip-specific labels. */
const PARAM_LABEL_KEYS_BY_OPERATOR: Record<string, Record<string, TranslationKey>> = {
  threshold_clip: {
    min: "explorer.operatorParamMinClip",
    max: "explorer.operatorParamMaxClip",
  },
};

export type LocalizedOperatorDef = SeriesOperatorDef & {
  label: string;
  description: string;
  params: readonly (OperatorParamDef & { label: string })[];
};

export function localizeOperatorDef(def: SeriesOperatorDef, t: TranslateFn): LocalizedOperatorDef {
  if (def.id === RECURRING_TIME_FILTER) {
    return { ...def, label: "Zeitfenster", description: "Wiederkehrender Tages- oder Wochenbereich in deutscher Ortszeit.",
      params: def.params.map(param => ({ ...param, label: param.id })) };
  }
  const opOverrides = PARAM_LABEL_KEYS_BY_OPERATOR[def.id];
  return {
    ...def,
    label: t(OPERATOR_LABEL_KEYS[def.id] ?? "explorer.operator"),
    description: t(OPERATOR_DESC_KEYS[def.id] ?? "explorer.operator"),
    params: def.params.map((p) => ({
      ...p,
      label: t(opOverrides?.[p.id] ?? PARAM_LABEL_KEYS[p.id] ?? "explorer.operator"),
    })),
  };
}

export const OPERATOR_PICKER_GROUP_KEYS: { labelKey: TranslationKey; operatorIds: string[] }[] = [
  {
    labelKey: "explorer.operatorGroupsRolling",
    operatorIds: ["rolling_mean", "rolling_max", "rolling_min"],
  },
  {
    labelKey: "explorer.operatorGroupsThreshold",
    operatorIds: ["threshold_filter", "threshold_clip"],
  },
  {
    labelKey: "explorer.operatorGroupsSeries",
    operatorIds: ["quarter_hour_slope", "diff", RECURRING_TIME_FILTER],
  },
  {
    labelKey: "explorer.operatorGroupsScaling",
    operatorIds: ["abs", "normalize"],
  },
];
