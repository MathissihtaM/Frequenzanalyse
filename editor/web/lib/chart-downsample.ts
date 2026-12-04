/** Max points passed to Recharts in time-series mode (full data stays in memory for filtering). */
export const CHART_RENDER_MAX_POINTS = 2500;

function rowValueMagnitude(row: Record<string, unknown>, valueKeys?: readonly string[]): number {
  const keys =
    valueKeys ??
    Object.keys(row).filter((k) => k !== "t" && k !== "mw" && !k.endsWith("_median") && !k.includes("_ci"));
  let sum = 0;
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "number" && Number.isFinite(v)) sum += Math.abs(v);
  }
  return sum;
}

/**
 * Downsample sorted time-series rows for chart rendering (min/max per bucket preserves spikes).
 */
export function downsampleTimeSeriesForChart<T extends { t: number }>(
  points: readonly T[],
  valueKeys?: readonly string[],
  maxPoints: number = CHART_RENDER_MAX_POINTS,
): T[] {
  const n = points.length;
  if (n <= maxPoints) return points as T[];

  const out: T[] = [];
  out.push(points[0]!);

  const inner = n - 2;
  const bucketCount = Math.max(1, Math.floor((maxPoints - 2) / 2));
  const bucketSize = inner / bucketCount;

  for (let b = 0; b < bucketCount; b++) {
    const start = 1 + Math.floor(b * bucketSize);
    const end = Math.min(n - 1, 1 + Math.floor((b + 1) * bucketSize));
    if (start >= end) continue;

    let minIdx = start;
    let maxIdx = start;
    let minMag = rowValueMagnitude(points[start] as Record<string, unknown>, valueKeys);
    let maxMag = minMag;

    for (let i = start + 1; i < end; i++) {
      const mag = rowValueMagnitude(points[i] as Record<string, unknown>, valueKeys);
      if (mag < minMag) {
        minMag = mag;
        minIdx = i;
      }
      if (mag > maxMag) {
        maxMag = mag;
        maxIdx = i;
      }
    }

    if (minIdx <= maxIdx) {
      out.push(points[minIdx]!);
      if (maxIdx !== minIdx) out.push(points[maxIdx]!);
    } else {
      out.push(points[maxIdx]!);
      if (maxIdx !== minIdx) out.push(points[minIdx]!);
    }
  }

  out.push(points[n - 1]!);
  return out;
}
