/** Recognize old saved settings without exposing the retired operator in the UI. */
export const isRetiredOperator = id => id === "quarter_hour_slope";

export function containsRetiredOperator(value) {
  if (!value || typeof value !== "object") return false;
  if (isRetiredOperator(value.operatorId)) return true;
  return Object.values(value).some(containsRetiredOperator);
}

/** @template T @param {T} value @returns {T} */
export function stripRetiredOperators(value) {
  if (Array.isArray(value)) return value.filter(item => !isRetiredOperator(item?.operatorId)).map(stripRetiredOperators);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,stripRetiredOperators(item)]));
}

/** @template T @param {T} item @returns {T} */
export function migrateSavedEvaluation(item) {
  if (!containsRetiredOperator(item)) return item;
  const clean = stripRetiredOperators(item);
  if (typeof clean.name === "string") clean.name = clean.name.replace(/\s*·\s*r\s*=\s*[-+\d.,]+/gi, "") + " · Operator entfernt";
  for (const series of clean.config?.series ?? []) {
    if (typeof series.displayName === "string") series.displayName = series.displayName.replace(/Frequenzsteigung/gi, "Netzfrequenz");
  }
  return clean;
}
