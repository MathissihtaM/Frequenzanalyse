/** Berlin delivery day → 24 UTC hour slots (matches Python `delivery_day_index`). */

const BERLIN = "Europe/Berlin";

function berlinParts(ms: number): { y: string; m: string; d: string; h: string; min: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BERLIN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { y: pick("year"), m: pick("month"), d: pick("day"), h: pick("hour"), min: pick("minute") };
}

function berlinLocalToUtcMs(date: string, hourBerlin: number): number {
  const target = `${date} ${String(hourBerlin).padStart(2, "0")}:00:00`;
  let lo = Date.parse(`${date}T00:00:00Z`) - 6 * 3_600_000;
  let hi = Date.parse(`${date}T00:00:00Z`) + 30 * 3_600_000;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const p = berlinParts(mid);
    const label = `${p.y}-${p.m}-${p.d} ${p.h}:${p.min}:00`;
    if (label < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function normalizeUtcHour(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  const iso = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toISOString().replace(".000Z", "+00:00").replace("Z", "+00:00");
}

export function deliveryDayHours(date: string): { hoursUtc: string[]; labelsBerlin: string[] } {
  const hoursUtc: string[] = [];
  const labelsBerlin: string[] = [];
  for (let h = 0; h < 24; h += 1) {
    const ms = berlinLocalToUtcMs(date, h);
    hoursUtc.push(normalizeUtcHour(new Date(ms).toISOString()));
    labelsBerlin.push(`${String(h).padStart(2, "0")}:00`);
  }
  return { hoursUtc, labelsBerlin };
}
