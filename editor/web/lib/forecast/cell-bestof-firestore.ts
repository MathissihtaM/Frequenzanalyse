import { doc, getDoc } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import {
  loadForecastComparison,
  type ForecastComparison,
} from "@/lib/forecast-comparison";
import type { ForecastRunDoc } from "@/lib/forecast-firestore";

/**
 * Client-side loader for the cell_bestof live product from Firestore.
 *
 * Reads the dedicated `run_kind="cell_bestof"` docs written by
 * `ops/cell_bestof_firestore_publish.py`, then joins the model series with the
 * official ÜNB day-ahead (A69) and actual (A75) ENTSO-E series via the shared
 * `loadForecastComparison`.
 */

export const CELL_BESTOF_RUN_KIND = "cell_bestof";

export type CellBestofComparison = {
  run: ForecastRunDoc;
  comparison: ForecastComparison;
};

export async function loadCellBestofRun(targetDate: string): Promise<ForecastRunDoc | null> {
  const db = getFirestoreDb();
  if (!db) return null;

  const latestSnap = await getDoc(doc(db, "forecasts", targetDate, "latest", CELL_BESTOF_RUN_KIND));
  if (!latestSnap.exists()) return null;
  const runId = (latestSnap.data() as { run_id?: string }).run_id;
  if (!runId) return null;

  const runSnap = await getDoc(doc(db, "forecasts", targetDate, "runs", runId));
  if (!runSnap.exists()) return null;
  return { ...(runSnap.data() as Omit<ForecastRunDoc, "run_id">), run_id: runId };
}

export async function loadCellBestofComparison(
  targetDate: string,
): Promise<CellBestofComparison | null> {
  const run = await loadCellBestofRun(targetDate);
  if (!run) return null;
  const comparison = await loadForecastComparison(run);
  return { run, comparison };
}
