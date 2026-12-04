import { MS_DAY, MS_HOUR } from "@/lib/time-units";

/** `null` = letzter verfügbarer Wert („Jetzt“). */
export type StatisticsOverviewAtMs = number | null;

export const OVERVIEW_FETCH_LOOKBACK_MS = 8 * MS_DAY;

export function isOverviewLiveAt(atMs: StatisticsOverviewAtMs): boolean {
  return atMs == null;
}

export function overviewFetchWindow(atMs: StatisticsOverviewAtMs): { fromMs: number; toMs: number } {
  const now = Date.now();
  if (atMs == null) {
    return { fromMs: now - OVERVIEW_FETCH_LOOKBACK_MS, toMs: now };
  }
  return { fromMs: atMs - OVERVIEW_FETCH_LOOKBACK_MS, toMs: atMs + MS_HOUR };
}

/** `datetime-local` value in local timezone. */
export function formatDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseDatetimeLocalValue(value: string): number | null {
  if (!value.trim()) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function hourBucketMs(ms: number): number {
  return Math.floor(ms / MS_HOUR) * MS_HOUR;
}

export const MS_DAY_OVERVIEW = MS_DAY;
