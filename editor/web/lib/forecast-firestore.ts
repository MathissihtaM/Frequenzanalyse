import { doc, getDoc } from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import { formatNumber } from "@/lib/i18n/format";
import type { SupportedLocale } from "@/lib/i18n/locales";

export const FORECAST_RUN_KINDS = ["pre_auction", "main"] as const;

export type ForecastRunKind = (typeof FORECAST_RUN_KINDS)[number];

export const FORECAST_RUN_KIND_LABELS: Record<ForecastRunKind, string> = {
  pre_auction: "D-10b Pre-Auction",
  main: "MP-17d Ship",
};

export const FORECAST_TSO_ORDER = ["50Hertz", "Amprion", "TenneT", "TransnetBW"] as const;

export type ForecastTsoHourRow = {
  hour_utc?: string;
  hour_cet?: string;
  solar_p50?: number | null;
  solar_p10?: number | null;
  solar_p90?: number | null;
  wind_on_p50?: number | null;
  wind_on_p10?: number | null;
  wind_on_p90?: number | null;
  wind_off_p50?: number | null;
  wind_off_p10?: number | null;
  wind_off_p90?: number | null;
  total_p50?: number | null;
  [key: string]: unknown;
};

export type ForecastNationalHourRow = {
  timestamp?: string;
  [key: string]: unknown;
};

export type ForecastRunDoc = {
  run_id: string;
  run_kind: ForecastRunKind;
  target_date: string;
  generated_at?: string;
  generated_at_berlin?: string;
  model_stack?: string;
  degraded?: boolean;
  degraded_flags?: Record<string, unknown>;
  integrity_hash?: string;
  hours?: ForecastNationalHourRow[];
  per_tso?: Record<string, ForecastTsoHourRow[]>;
  summary?: Record<string, unknown>;
};

export type ForecastLatestPointer = {
  run_id: string;
  run_kind: ForecastRunKind;
  generated_at?: string;
  model_stack?: string;
  degraded?: boolean;
  updated_at?: string;
};

/** Morgen (Europe/Berlin) als ISO-Datum — typisches Day-Ahead-Ziel. */
export function defaultForecastTargetDate(): string {
  const now = new Date();
  const berlinToday = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
  const [y, m, d] = berlinToday.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + 1));
  return utc.toISOString().slice(0, 10);
}

function forecastLatestRef(db: NonNullable<ReturnType<typeof getFirestoreDb>>, targetDate: string, runKind: ForecastRunKind) {
  return doc(db, "forecasts", targetDate, "latest", runKind);
}

function forecastRunRef(
  db: NonNullable<ReturnType<typeof getFirestoreDb>>,
  targetDate: string,
  runId: string,
) {
  return doc(db, "forecasts", targetDate, "runs", runId);
}

export async function loadLatestForecastRun(
  targetDate: string,
  runKind: ForecastRunKind,
): Promise<ForecastRunDoc | null> {
  const db = getFirestoreDb();
  if (!db) return null;

  const latestSnap = await getDoc(forecastLatestRef(db, targetDate, runKind));
  if (!latestSnap.exists()) return null;

  const latest = latestSnap.data() as ForecastLatestPointer;
  const runId = latest.run_id;
  if (!runId) return null;

  const runSnap = await getDoc(forecastRunRef(db, targetDate, runId));
  if (!runSnap.exists()) return null;

  const data = runSnap.data() as Omit<ForecastRunDoc, "run_id">;
  return { ...data, run_id: runId };
}

export async function loadAllLatestForecasts(
  targetDate: string,
): Promise<Partial<Record<ForecastRunKind, ForecastRunDoc | null>>> {
  const entries = await Promise.all(
    FORECAST_RUN_KINDS.map(async (kind) => [kind, await loadLatestForecastRun(targetDate, kind)] as const),
  );
  return Object.fromEntries(entries);
}

export function formatForecastMw(value: number | null | undefined, locale?: SupportedLocale): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return formatNumber(value, { maximumFractionDigits: 1 }, locale);
}
