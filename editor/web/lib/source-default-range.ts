import type { RangePresetId } from "@/lib/time-range-filter";

/** Publication cadence, not fetch cadence, determines a useful initial window. */
export function sourceDefaultRange(paths: readonly string[]): RangePresetId | undefined {
  if (paths.some((p) => /^market\/market_premium_(monthly|annual)\.json$/.test(p))) return "all";
  if (paths.length && paths.every((p) =>
    /^market\/prices\/(rebap(_over)?|voaa_(positive|negative)|spot_price_ct_per_kwh|negative_hours_\d+h)\.json$/.test(p)
    || p === "grid/nrv_saldo_quality_assured.json"
  )) return "90d";
  return undefined;
}
