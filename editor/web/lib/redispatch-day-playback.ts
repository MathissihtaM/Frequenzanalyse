import { DATETIME_FORMAT } from "@/lib/design-tokens";
import { formatInTimeZone } from "@/lib/i18n/format";
import { parseRedispatchDirection, redispatchReportedMeanMw, type RedispatchEvent } from "@/lib/redispatch-events";
import {
  isRedispatchNonPlant,
  isRedispatchPlantOnMap,
  normalizeRedispatchPlantKey,
  type MatchedRedispatchEvent,
  type RedispatchPlantAggregate,
  type RedispatchPlantLocation,
} from "@/lib/redispatch-plant-match";

/** 1 Sekunde pro Stunde bei Wiedergabe. */
export const REDISPATCH_MS_PER_HOUR = 1000;

const GRID_TZ = "Europe/Berlin";
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: GRID_TZ, year: "numeric", month: "2-digit", day: "2-digit",
});
const hourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: GRID_TZ, hour: "numeric", hour12: false,
});
// A calendar day's UTC bounds never change during playback. Avoid rescanning its
// midnight for every profile bar, label and pointer movement.
const dayStarts = new Map<string, number>();

export type { MatchedRedispatchEvent };

/** Kalendertag in Europe/Berlin (wie Firestore-Sync). */
export function gridDayKey(ms: number): string {
  return dayFormatter.format(new Date(ms));
}

function gridHourAt(ms: number): number {
  const parts = hourFormatter.formatToParts(new Date(ms));
  const h = parts.find((p) => p.type === "hour")?.value ?? "0";
  return Number.parseInt(h, 10);
}

/** UTC-ms of local midnight (Europe/Berlin) of `dayKey`. */
export function gridDayStartMs(dayKey: string): number {
  const cached = dayStarts.get(dayKey);
  if (cached !== undefined) return cached;
  const { y, m, d } = parseDayKey(dayKey);
  const base = Date.UTC(y, m - 1, d, -2, 0, 0, 0);
  for (let ms = base; ms < base + 6 * 3_600_000; ms += 60_000) {
    if (gridDayKey(ms) === dayKey && gridHourAt(ms) === 0) {
      if (dayStarts.size >= 400) dayStarts.clear();
      dayStarts.set(dayKey, ms);
      return ms;
    }
  }
  return Date.UTC(y, m - 1, d);
}

function nextDayKey(dayKey: string): string {
  const { y, m, d } = parseDayKey(dayKey);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

/** Hours in the local day: 23 or 25 on the daylight-saving changes, otherwise 24. */
export function gridDaySlotCount(dayKey: string): number {
  return Math.round((gridDayStartMs(nextDayKey(dayKey)) - gridDayStartMs(dayKey)) / 3_600_000);
}

/**
 * UTC-ms [start, end) of hour slot `index` (0 … slot count − 1) counted from local midnight.
 * On regular days the index equals the clock hour; on change days it does not skip or
 * repeat (02:00 MESZ and 02:00 MEZ are slots 2 and 3 in October).
 */
export function gridHourSlotBounds(dayKey: string, index: number): [number, number] {
  const start = gridDayStartMs(dayKey) + Math.max(0, index) * 3_600_000;
  return [start, start + 3_600_000];
}

/** @deprecated Alias — nutzt Europe/Berlin wie Firestore. */
export const localDayKey = gridDayKey;

/** @deprecated Alias — nutzt Europe/Berlin wie Firestore. */
export const localHourSlotBounds = gridHourSlotBounds;

export function parseDayKey(dayKey: string): { y: number; m: number; d: number } {
  const [y, m, d] = dayKey.split("-").map(Number);
  return { y: y!, m: m!, d: d! };
}

export function eventIntervalMs(event: RedispatchEvent): [number, number] {
  const begin = Date.parse(event.begin);
  const endRaw = event.end ? Date.parse(event.end) : Number.NaN;
  const end = Number.isFinite(endRaw) && endRaw > begin ? endRaw : begin + 3_600_000;
  return [begin, end];
}

export function eventOverlapsSlot(event: RedispatchEvent, slotStart: number, slotEnd: number): boolean {
  const [begin, end] = eventIntervalMs(event);
  return begin < slotEnd && end > slotStart;
}

/** Tage mit mindestens einer Maßnahme (Europe/Berlin), absteigend. */
export function daysWithRedispatchEvents(events: RedispatchEvent[]): string[] {
  const days = new Set<string>();
  for (const ev of events) {
    const t = Date.parse(ev.begin);
    if (Number.isFinite(t)) days.add(gridDayKey(t));
  }
  return [...days].sort((a, b) => b.localeCompare(a));
}

export function eventsOnDay<T extends RedispatchEvent>(events: T[], dayKey: string): T[] {
  const dayStart = gridDayStartMs(dayKey);
  const dayEnd = gridDayStartMs(nextDayKey(dayKey));
  return events.filter((ev) => eventOverlapsSlot(ev, dayStart, dayEnd));
}

/** Local days (Europe/Berlin) touched by `[startMs, endMs]`, without 24-hour stepping. */
export function gridDayKeysBetween(startMs: number, endMs: number): string[] {
  if (!Number.isFinite(startMs)) return [];
  const last = gridDayKey(Number.isFinite(endMs) && endMs >= startMs ? endMs : startMs);
  const out: string[] = [];
  for (let key = gridDayKey(startMs); out.length < 400; key = nextDayKey(key)) {
    out.push(key);
    if (key >= last) break;
  }
  return out;
}

export function formatDayLabelDe(dayKey: string): string {
  const [dayStart] = gridHourSlotBounds(dayKey, 12);
  return formatInTimeZone(dayStart, GRID_TZ, DATETIME_FORMAT.weekdayDate);
}

export function formatHourLabelDe(dayKey: string, hour: number): string {
  const [slotStart] = gridHourSlotBounds(dayKey, hour);
  const label = formatInTimeZone(slotStart, GRID_TZ, DATETIME_FORMAT.timeShort);
  // The repeated October hour needs its zone to be unambiguous (02:00 MESZ / 02:00 MEZ).
  if (gridDaySlotCount(dayKey) === 25) {
    const repeated = [hour - 1, hour + 1].some((other) => other >= 0 && other < 25
      && formatInTimeZone(gridHourSlotBounds(dayKey, other)[0], GRID_TZ, DATETIME_FORMAT.timeShort) === label);
    if (repeated) return formatInTimeZone(slotStart, GRID_TZ, { ...DATETIME_FORMAT.timeShort, timeZoneName: "short" });
  }
  return label;
}

/** Sum of published measure means whose intervals overlap the hour; not hourly telemetry. */
export function aggregateMatchedForHour(
  matched: MatchedRedispatchEvent[],
  dayKey: string,
  hour: number,
): RedispatchPlantAggregate[] {
  const [slotStart, slotEnd] = gridHourSlotBounds(dayKey, hour);
  const byPlant = new Map<
    string,
    {
      loc: RedispatchPlantLocation;
      eventCount: number;
      totalMw: number;
      increaseMw: number;
      decreaseMw: number;
    }
  >();

  for (const ev of matched) {
    if (!eventOverlapsSlot(ev, slotStart, slotEnd)) continue;
    const plant = ev.plant.trim();
    if (!plant || isRedispatchNonPlant(plant)) continue;

    const key = normalizeRedispatchPlantKey(plant);
    const mw = redispatchReportedMeanMw(ev) ?? 0;

    const cell = byPlant.get(key) ?? {
      loc: ev.loc,
      eventCount: 0,
      totalMw: 0,
      increaseMw: 0,
      decreaseMw: 0,
    };
    cell.eventCount += 1;
    cell.totalMw += mw;
    const dir = parseRedispatchDirection(ev.direction);
    if (dir === "increase") cell.increaseMw += mw;
    else if (dir === "decrease") cell.decreaseMw += mw;
    byPlant.set(key, cell);
  }

  return [...byPlant.values()]
    .map((cell) => {
      let netDirection: RedispatchPlantAggregate["netDirection"] = "mixed";
      if (cell.increaseMw > cell.decreaseMw * 1.05) netDirection = "increase";
      else if (cell.decreaseMw > cell.increaseMw * 1.05) netDirection = "decrease";
      return {
        plantName: cell.loc.plantName,
        lat: cell.loc.lat,
        lon: cell.loc.lon,
        mastrId: cell.loc.mastrId,
        energyType: cell.loc.energyType,
        eventCount: cell.eventCount,
        totalMwh: cell.totalMw,
        increaseMwh: cell.increaseMw,
        decreaseMwh: cell.decreaseMw,
        netDirection,
        metric: "mw" as const,
      };
    })
    .sort((a, b) => b.totalMwh - a.totalMwh);
}

/** Summe ↑/↓ MW in der gewählten Stunde (nur gemappte Kraftwerke). */
export function hourBalanceMw(aggregates: RedispatchPlantAggregate[]): {
  increaseMw: number;
  decreaseMw: number;
  deltaMw: number;
} {
  let increaseMw = 0;
  let decreaseMw = 0;
  for (const a of aggregates) {
    increaseMw += a.increaseMwh;
    decreaseMw += a.decreaseMwh;
  }
  return { increaseMw, decreaseMw, deltaMw: increaseMw - decreaseMw };
}

export type PlantHourBalance = {
  plantName: string;
  increaseMw: number;
  decreaseMw: number;
  deltaMw: number;
};

export type HourBalanceBreakdown = {
  onMap: PlantHourBalance[];
  offMap: PlantHourBalance[];
  unmapped: PlantHourBalance[];
  onMapTotal: { increaseMw: number; decreaseMw: number; deltaMw: number };
  offMapTotal: { increaseMw: number; decreaseMw: number; deltaMw: number };
  unmappedTotal: { increaseMw: number; decreaseMw: number; deltaMw: number };
  total: { increaseMw: number; decreaseMw: number; deltaMw: number };
};

function eventMeanMw(event: RedispatchEvent): number {
  return redispatchReportedMeanMw(event) ?? 0;
}

function sumPlantBalances(plants: PlantHourBalance[]): {
  increaseMw: number;
  decreaseMw: number;
  deltaMw: number;
} {
  let increaseMw = 0;
  let decreaseMw = 0;
  for (const p of plants) {
    increaseMw += p.increaseMw;
    decreaseMw += p.decreaseMw;
  }
  return { increaseMw, decreaseMw, deltaMw: increaseMw - decreaseMw };
}

function sortPlantBalances(plants: PlantHourBalance[]): PlantHourBalance[] {
  return plants
    .filter((p) => p.increaseMw + p.decreaseMw > 0)
    .sort((a, b) => b.increaseMw + b.decreaseMw - (a.increaseMw + a.decreaseMw));
}

export function formatPlantHourBalance(p: PlantHourBalance): string {
  const bits: string[] = [];
  if (p.increaseMw >= 0.5) bits.push(`↑${Math.round(p.increaseMw)}`);
  if (p.decreaseMw >= 0.5) bits.push(`↓${Math.round(p.decreaseMw)}`);
  const mw = bits.length > 0 ? ` ${bits.join(" ")} MW` : "";
  return `${p.plantName}${mw}`;
}

/** Vollständige Stunden-Bilanz: Karte / nicht auf Karte / ohne Koordinaten / gesamt. */
export function hourBalanceBreakdown(
  events: RedispatchEvent[],
  dayKey: string,
  hour: number,
): HourBalanceBreakdown {
  const off = hourOffMapBalanceBreakdown(events, dayKey, hour);
  const onMap = hourOnMapBalanceBreakdown(events, dayKey, hour);
  return mergeHourBalanceBreakdown(onMap, off);
}

export function plantBalancesFromAggregates(
  aggregates: RedispatchPlantAggregate[],
): PlantHourBalance[] {
  return sortPlantBalances(
    aggregates.map((a) => ({
      plantName: a.plantName,
      increaseMw: a.increaseMwh,
      decreaseMw: a.decreaseMwh,
      deltaMw: a.increaseMwh - a.decreaseMwh,
    })),
  );
}

function hourOnMapBalanceBreakdown(
  events: RedispatchEvent[],
  dayKey: string,
  hour: number,
): PlantHourBalance[] {
  const [slotStart, slotEnd] = gridHourSlotBounds(dayKey, hour);
  const onMapByPlant = new Map<string, { increaseMw: number; decreaseMw: number }>();

  for (const ev of events) {
    if (!eventOverlapsSlot(ev, slotStart, slotEnd)) continue;
    const plant = ev.plant.trim();
    if (!plant || isRedispatchNonPlant(plant) || !isRedispatchPlantOnMap(plant)) continue;

    const mw = eventMeanMw(ev);
    if (mw <= 0) continue;

    const cell = onMapByPlant.get(plant) ?? { increaseMw: 0, decreaseMw: 0 };
    const dir = parseRedispatchDirection(ev.direction);
    if (dir === "increase") cell.increaseMw += mw;
    else if (dir === "decrease") cell.decreaseMw += mw;
    onMapByPlant.set(plant, cell);
  }

  return sortPlantBalances(
    [...onMapByPlant.entries()].map(([plantName, cell]) => ({
      plantName,
      increaseMw: cell.increaseMw,
      decreaseMw: cell.decreaseMw,
      deltaMw: cell.increaseMw - cell.decreaseMw,
    })),
  );
}

/** Nur virtuelle / nicht kartierte Anlagen aus Roh-Events. */
export function hourOffMapBalanceBreakdown(
  events: RedispatchEvent[],
  dayKey: string,
  hour: number,
): Pick<HourBalanceBreakdown, "offMap" | "unmapped" | "offMapTotal" | "unmappedTotal"> {
  const [slotStart, slotEnd] = gridHourSlotBounds(dayKey, hour);
  const offMapByPlant = new Map<string, { increaseMw: number; decreaseMw: number }>();
  const unmappedByPlant = new Map<string, { increaseMw: number; decreaseMw: number }>();

  for (const ev of events) {
    if (!eventOverlapsSlot(ev, slotStart, slotEnd)) continue;
    const plant = ev.plant.trim();
    if (!plant) continue;

    const mw = eventMeanMw(ev);
    if (mw <= 0) continue;

    let bucket: Map<string, { increaseMw: number; decreaseMw: number }> | null = null;
    if (isRedispatchNonPlant(plant)) {
      bucket = offMapByPlant;
    } else if (!isRedispatchPlantOnMap(plant)) {
      bucket = unmappedByPlant;
    }
    if (!bucket) continue;

    const cell = bucket.get(plant) ?? { increaseMw: 0, decreaseMw: 0 };
    const dir = parseRedispatchDirection(ev.direction);
    if (dir === "increase") cell.increaseMw += mw;
    else if (dir === "decrease") cell.decreaseMw += mw;
    bucket.set(plant, cell);
  }

  const toPlants = (byPlant: Map<string, { increaseMw: number; decreaseMw: number }>): PlantHourBalance[] =>
    sortPlantBalances(
      [...byPlant.entries()].map(([plantName, cell]) => ({
        plantName,
        increaseMw: cell.increaseMw,
        decreaseMw: cell.decreaseMw,
        deltaMw: cell.increaseMw - cell.decreaseMw,
      })),
    );

  const offMap = toPlants(offMapByPlant);
  const unmapped = toPlants(unmappedByPlant);
  return {
    offMap,
    unmapped,
    offMapTotal: sumPlantBalances(offMap),
    unmappedTotal: sumPlantBalances(unmapped),
  };
}

/** Karten-Bilanz (Firestore/aggregates) + nicht kartierte Anlagen (Roh-Events). */
export function mergeHourBalanceBreakdown(
  onMap: PlantHourBalance[],
  off: Pick<HourBalanceBreakdown, "offMap" | "unmapped" | "offMapTotal" | "unmappedTotal">,
): HourBalanceBreakdown {
  const onMapTotal = sumPlantBalances(onMap);
  const total = {
    increaseMw: onMapTotal.increaseMw + off.offMapTotal.increaseMw + off.unmappedTotal.increaseMw,
    decreaseMw: onMapTotal.decreaseMw + off.offMapTotal.decreaseMw + off.unmappedTotal.decreaseMw,
    deltaMw: 0,
  };
  total.deltaMw = total.increaseMw - total.decreaseMw;
  return {
    onMap,
    offMap: off.offMap,
    unmapped: off.unmapped,
    onMapTotal,
    offMapTotal: off.offMapTotal,
    unmappedTotal: off.unmappedTotal,
    total,
  };
}
