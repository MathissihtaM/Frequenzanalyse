/**
 * Tagesschnitt: Aggregation je lokaler Uhrzeit (Sekunden seit Mitternacht) über alle Tage
 * im bereits gefilterten Zeitraum — Mittelwert, optional Median und zentrale Anteilsintervalle.
 */

/** Sekunden seit lokaler Mitternacht [0, 86400). */
export function localSecondsSinceMidnight(epochMs: number): number {
  const d = new Date(epochMs);
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
}

/** Referenz-Epoch für die X-Achse (beliebiges fixes Datum, nur Uhrzeit ist sichtbar). */
export const DIURNAL_AXIS_ANCHOR_MS = new Date(2020, 5, 15, 0, 0, 0, 0).getTime();

/** Tagesschnitt: Mittelung über Kalendertag, -woche (Mo–So) oder -monat (1.–31.). */
export type DiurnalPeriod = "day" | "week" | "month";

const DIURNAL_ANCHOR_MONTH_MS = new Date(2020, 5, 1, 0, 0, 0, 0).getTime();

const WEEKDAY_DE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function diurnalAxisAnchorMs(period: DiurnalPeriod = "day"): number {
  return period === "month" ? DIURNAL_ANCHOR_MONTH_MS : DIURNAL_AXIS_ANCHOR_MS;
}

export function diurnalPeriodSpanSeconds(period: DiurnalPeriod): number {
  switch (period) {
    case "day":
      return 86400;
    case "week":
      return 7 * 86400;
    case "month":
      return 31 * 86400;
  }
}

/** Bucket-Sekunde je Perioden-Typ (lokal): Tageszeit, Wochenposition (Mo 00:00) oder Monatsposition (1.). */
export function diurnalBucketSeconds(epochMs: number, period: DiurnalPeriod): number {
  switch (period) {
    case "day":
      return localSecondsSinceMidnight(epochMs);
    case "week":
      return localSecondsSinceWeekStart(epochMs);
    case "month":
      return localSecondsSinceMonthStart(epochMs);
  }
}

/** Sekunden seit lokalem Wochenbeginn (Montag 00:00). */
export function localSecondsSinceWeekStart(epochMs: number): number {
  const d = new Date(epochMs);
  const daysFromMonday = (d.getDay() + 6) % 7;
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const weekStartMs = dayStart.getTime() - daysFromMonday * 86400 * 1000;
  return Math.floor((epochMs - weekStartMs) / 1000);
}

/** Sekunden seit lokalem Monatsbeginn (1., 00:00). */
export function localSecondsSinceMonthStart(epochMs: number): number {
  const d = new Date(epochMs);
  const monthStartMs = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
  return Math.floor((epochMs - monthStartMs) / 1000);
}

export function formatDiurnalAxisTick(ms: number, period: DiurnalPeriod): string {
  const d = new Date(ms);
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  if (period === "day") {
    return `${hh}:${mm}:${pad2(d.getSeconds())}`;
  }
  if (period === "week") {
    return `${WEEKDAY_DE[d.getDay()]} ${hh}:${mm}`;
  }
  return `${d.getDate()}. ${hh}:${mm}`;
}

export type DiurnalRow = { t: number; [k: string]: number | null | undefined };

/** Keep every finite source value, folding only its X coordinate onto the profile. */
export function buildDiurnalSamples(
  rows: readonly DiurnalRow[],
  key: string,
  period: DiurnalPeriod = "day",
): { t: number; sourceTime: number; value: number }[] {
  const anchor = diurnalAxisAnchorMs(period);
  return rows.flatMap(row => {
    const value = row[key];
    return Number.isFinite(row.t) && typeof value === "number" && Number.isFinite(value)
      ? [{ t: anchor + diurnalBucketSeconds(row.t, period) * 1000, sourceTime: row.t, value }]
      : [];
  });
}

type Bucket = { sums: Record<string, number>; counts: Record<string, number> };
type ValueBucket = Record<string, number[]>;

function addToBucket(b: Bucket, key: string, v: number): void {
  b.sums[key] = (b.sums[key] ?? 0) + v;
  b.counts[key] = (b.counts[key] ?? 0) + 1;
}

function meanFromValues(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

/** Lineare Quantilsinterpolation (q ∈ [0,1]), `sorted` aufsteigend sortiert. */
export function quantileLinear(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0]!;
  const clamped = Math.min(1, Math.max(0, q));
  const pos = (sorted.length - 1) * clamped;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  const w = pos - lo;
  return sorted[lo]! * (1 - w) + sorted[hi]! * w;
}

/** Untere / obere Perzentilgrenze für ein zentrales Anteilsintervall `centralPercent` % (z. B. 90 → p5–p95). */
export function centralIntervalQuantiles(centralPercent: number): { qLow: number; qHigh: number } {
  const half = (100 - centralPercent) / 200;
  return { qLow: half, qHigh: 1 - half };
}

export type BuildDiurnalAggregationOpts = {
  formulaMw: boolean;
  keys: readonly string[];
  /** Kalender-Bezug für die Mittelung (Tag / Woche / Monat). */
  period?: DiurnalPeriod;
  /** Median-Linie zusätzlich zum Mittelwert. */
  showMedian: boolean;
  /** Zentrale Intervalle in % (z. B. 90, 80) — symmetrisch um den Median: je Uhrzeit liegen `p` % der Werte zwischen unterer und oberer Grenze. */
  centralPercents: readonly number[];
};

function pushSample(b: ValueBucket, key: string, v: number): void {
  const arr = b[key];
  if (arr) arr.push(v);
  else b[key] = [v];
}

function finalizeChannelRow(
  row: DiurnalRow,
  baseKey: string,
  sortedValues: number[],
  opts: Pick<BuildDiurnalAggregationOpts, "showMedian" | "centralPercents">,
  centralSorted: readonly number[],
): void {
  row[baseKey] = meanFromValues(sortedValues);
  if (sortedValues.length === 0) return;
  if (opts.showMedian) {
    const med = quantileLinear(sortedValues, 0.5);
    if (med != null) row[`${baseKey}_median`] = med;
  }
  for (const p of centralSorted) {
    if (p <= 0 || p >= 100) continue;
    const { qLow, qHigh } = centralIntervalQuantiles(p);
    const lo = quantileLinear(sortedValues, qLow);
    const hi = quantileLinear(sortedValues, qHigh);
    if (lo != null && hi != null && Number.isFinite(lo) && Number.isFinite(hi)) {
      row[`${baseKey}_ci${p}_lo`] = lo;
      row[`${baseKey}_ci${p}_hi`] = hi;
      row[`${baseKey}_ci${p}_span`] = hi - lo;
    }
  }
}

/**
 * Wie `buildDiurnalAggregation` ohne Median/Intervalle — nur Mittelwerte (schneller Pfad).
 */
export function buildDiurnalAverage(
  rows: readonly DiurnalRow[],
  opts: { formulaMw: boolean; keys: readonly string[] },
): DiurnalRow[] {
  return buildDiurnalAggregation(rows, {
    formulaMw: opts.formulaMw,
    keys: opts.keys,
    showMedian: false,
    centralPercents: [],
  });
}

/**
 * Aggregiert nach lokaler Tageszeit: Mittelwert pro Kanal; optional Median und zentrale Anteilsintervalle.
 * `t` im Ergebnis: Anker + sek * 1000 (für Recharts / Date-Ticks).
 */
export function buildDiurnalAggregation(
  rows: readonly DiurnalRow[],
  opts: BuildDiurnalAggregationOpts,
): DiurnalRow[] {
  const period = opts.period ?? "day";
  const axisAnchor = diurnalAxisAnchorMs(period);
  const centralSorted = [...opts.centralPercents]
    .filter((p) => p > 0 && p < 100)
    .sort((a, b) => b - a);

  const fastMeanOnly = !opts.showMedian && centralSorted.length === 0;

  if (fastMeanOnly) {
    const buckets = new Map<number, Bucket>();
    for (const row of rows) {
      if (typeof row.t !== "number" || !Number.isFinite(row.t)) continue;
      const sec = diurnalBucketSeconds(row.t, period);
      let b = buckets.get(sec);
      if (!b) {
        b = { sums: {}, counts: {} };
        buckets.set(sec, b);
      }

      if (opts.formulaMw) {
        const v = row.mw;
        if (typeof v === "number" && Number.isFinite(v)) {
          addToBucket(b, "__mw", v);
        }
      } else {
        for (const k of opts.keys) {
          const v = row[k];
          if (typeof v === "number" && Number.isFinite(v)) {
            addToBucket(b, k, v);
          }
        }
      }
    }

    const sortedSec = [...buckets.keys()].sort((a, b) => a - b);
    const out: DiurnalRow[] = [];

    for (const sec of sortedSec) {
      const b = buckets.get(sec)!;
      const t = axisAnchor + sec * 1000;

      if (opts.formulaMw) {
        const c = b.counts["__mw"] ?? 0;
        out.push({ t, mw: c > 0 ? b.sums["__mw"]! / c : null });
      } else {
        const row: DiurnalRow = { t };
        for (const k of opts.keys) {
          const c = b.counts[k] ?? 0;
          row[k] = c > 0 ? b.sums[k]! / c : null;
        }
        out.push(row);
      }
    }

    return out;
  }

  const buckets = new Map<number, ValueBucket>();

  for (const row of rows) {
    if (typeof row.t !== "number" || !Number.isFinite(row.t)) continue;
    const sec = diurnalBucketSeconds(row.t, period);
    let vb = buckets.get(sec);
    if (!vb) {
      vb = {};
      buckets.set(sec, vb);
    }

    if (opts.formulaMw) {
      const v = row.mw;
      if (typeof v === "number" && Number.isFinite(v)) {
        pushSample(vb, "__mw", v);
      }
    } else {
      for (const k of opts.keys) {
        const v = row[k];
        if (typeof v === "number" && Number.isFinite(v)) {
          pushSample(vb, k, v);
        }
      }
    }
  }

  const sortedSec = [...buckets.keys()].sort((a, b) => a - b);
  const out: DiurnalRow[] = [];

  for (const sec of sortedSec) {
    const vb = buckets.get(sec)!;
    const t = axisAnchor + sec * 1000;

    if (opts.formulaMw) {
      const arr = vb["__mw"] ?? [];
      const sorted = [...arr].sort((a, b) => a - b);
      const row: DiurnalRow = { t };
      finalizeChannelRow(row, "mw", sorted, opts, centralSorted);
      out.push(row);
    } else {
      const row: DiurnalRow = { t };
      for (const k of opts.keys) {
        const arr = vb[k] ?? [];
        const sorted = [...arr].sort((a, b) => a - b);
        finalizeChannelRow(row, k, sorted, opts, centralSorted);
      }
      out.push(row);
    }
  }

  return out;
}

export function diurnalXDomain(period: DiurnalPeriod = "day"): [number, number] {
  const anchor = diurnalAxisAnchorMs(period);
  return [anchor, anchor + diurnalPeriodSpanSeconds(period) * 1000];
}

/** Untere/obere Grenze eines zentralen Anteilsintervalls (z. B. 90 % → p5–p95) für Recharts-Range-Area. */
export function diurnalCentralBandRange(
  row: DiurnalRow,
  baseKey: string,
  centralPercent: number,
): [number, number] | undefined {
  const lo = row[`${baseKey}_ci${centralPercent}_lo`];
  const hi = row[`${baseKey}_ci${centralPercent}_hi`];
  if (typeof lo !== "number" || typeof hi !== "number" || !Number.isFinite(lo) || !Number.isFinite(hi)) {
    return undefined;
  }
  return lo <= hi ? [lo, hi] : [hi, lo];
}
