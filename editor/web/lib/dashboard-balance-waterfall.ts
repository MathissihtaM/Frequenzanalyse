import type { OverviewNow } from "./dashboard-overview";

export type BalanceStepId = "generation" | "import" | "export" | "storage" | "difference" | "load";
export type BalanceStep = {
  id: BalanceStepId;
  mw: number | null;
  start: number | null;
  end: number | null;
};

/** Waterfall contributions keep the reported load independent of its inputs. */
export function dashboardBalanceWaterfall(balance: OverviewNow["balance"] | undefined) {
  let cumulative: number | null = 0;
  const steps: BalanceStep[] = [];
  const add = (id: BalanceStepId, mw: number | null | undefined) => {
    const value = mw != null && Number.isFinite(mw) ? mw : null;
    const start = cumulative;
    cumulative = value != null && cumulative != null ? cumulative + value : null;
    steps.push({ id, mw: value, start, end: cumulative });
  };
  add("generation", balance?.generationMw);
  add((balance?.netImportMw ?? 0) < 0 ? "export" : "import", balance?.netImportMw);
  add("storage", balance?.storageMw != null ? -balance.storageMw : null);
  if (balance?.differenceMw != null && Math.abs(balance.differenceMw) >= 50) {
    add("difference", balance.differenceMw);
  }
  const load = balance?.loadMw;
  steps.push({ id: "load", mw: load ?? null, start: 0, end: load ?? null });
  const positions = steps.flatMap(step => [step.start, step.end]).filter((v): v is number => v != null);
  return { steps, min: Math.min(0, ...positions), max: Math.max(1, ...positions) };
}
