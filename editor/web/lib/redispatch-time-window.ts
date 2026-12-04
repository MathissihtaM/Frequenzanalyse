import { gridDayKey, gridDayStartMs } from "./redispatch-day-playback";

const HOUR = 3_600_000;
export type RedispatchWindow = { from: number; to: number; mode: "rolling" | "day" | "custom" };
export type RedispatchSlot = { start: number; end: number; day: string; hour: number };

/** Exactly 24 elapsed hours, with the current unfinished hour clipped at now. */
export function rollingRedispatchWindow(now = Date.now()): RedispatchWindow {
  const to = Math.floor(now / 60_000) * 60_000;
  return { from: to - 24 * HOUR, to, mode: "rolling" };
}

export function shiftRedispatchDay(day: string, delta: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function dayRedispatchWindow(day: string, now = Date.now()): RedispatchWindow {
  return { from: gridDayStartMs(day), to: Math.min(gridDayStartMs(shiftRedispatchDay(day, 1)), now), mode: "day" };
}

/** Natural hourly slots; UTC stepping preserves both autumn hours and skips the spring gap. */
export function redispatchWindowSlots(from: number, to: number): RedispatchSlot[] {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return [];
  const slots: RedispatchSlot[] = [];
  for (let cursor = Math.floor(from / HOUR) * HOUR; cursor < to; cursor += HOUR) {
    const day = gridDayKey(cursor);
    slots.push({ start: Math.max(from, cursor), end: Math.min(to, cursor + HOUR), day, hour: Math.round((cursor - gridDayStartMs(day)) / HOUR) });
  }
  return slots;
}

/** datetime-local fields explicitly use Europe/Berlin, independent of browser timezone. */
export function redispatchDateTimeInput(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(ms));
  return `${gridDayKey(ms)}T${parts}`;
}

/** Reject non-existent spring times. Ambiguous autumn boundaries include both occurrences. */
export function parseRedispatchDateTime(value: string, edge: "from" | "to"): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const day = value.slice(0, 10);
  const minute = Number(value.slice(-2));
  const hour = Number(value.slice(11, 13));
  if (hour > 23 || minute > 59) return null;
  const candidates: number[] = [];
  for (let ms = gridDayStartMs(day) + minute * 60_000; ms < gridDayStartMs(shiftRedispatchDay(day, 1)); ms += HOUR) {
    if (redispatchDateTimeInput(ms) === value) candidates.push(ms);
  }
  return candidates.length ? (edge === "from" ? candidates[0] : candidates[candidates.length - 1]) : null;
}
