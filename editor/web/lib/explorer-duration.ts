/**
 * Dauerlinie (Load Duration Curve): Werte absteigend sortiert gegen kumulative Dauer [h].
 * X-Achse = Stunden im gewählten Zeitraum, in denen der Wert mindestens Y beträgt.
 */

export type DurationRow = { x: number; [k: string]: number | null | undefined };

type MultiRow = { t: number; [k: string]: number | null | undefined };

function valuesDescendingForKey(rows: readonly MultiRow[], key: string): number[] {
  const values: number[] = [];
  for (const row of rows) {
    const v = row[key];
    if (typeof v === "number" && Number.isFinite(v)) values.push(v);
  }
  values.sort((a, b) => b - a);
  return values;
}

/** Lineare Interpolation im absteigend sortierten Werte-Array (fraction ∈ [0, 1]). */
function interpolateSortedDesc(sortedDesc: readonly number[], fraction: number): number | null {
  if (sortedDesc.length === 0) return null;
  if (sortedDesc.length === 1) return sortedDesc[0]!;
  const clamped = Math.min(1, Math.max(0, fraction));
  const pos = clamped * (sortedDesc.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedDesc[lo]!;
  const w = pos - lo;
  return sortedDesc[lo]! * (1 - w) + sortedDesc[hi]! * w;
}

/**
 * Baut die Dauerlinie für alle `keys` aus dem gefilterten Zeitreihen-Chartdaten.
 * `totalHours` = Länge des gewählten Zeitraums in Stunden.
 */
export function buildDurationCurve(
  filteredChartData: readonly MultiRow[],
  keys: readonly string[],
  totalHours: number,
  outputPoints = 1000,
): DurationRow[] {
  if (keys.length === 0 || !Number.isFinite(totalHours) || totalHours <= 0) return [];

  const sortedByKey: Record<string, number[]> = {};
  for (const key of keys) {
    sortedByKey[key] = valuesDescendingForKey(filteredChartData, key);
  }

  const n = Math.max(2, Math.min(outputPoints, 1000));
  const result: DurationRow[] = [];

  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * totalHours;
    const fraction = x / totalHours;
    const row: DurationRow = { x };
    for (const key of keys) {
      row[key] = interpolateSortedDesc(sortedByKey[key] ?? [], fraction);
    }
    result.push(row);
  }

  return result;
}
