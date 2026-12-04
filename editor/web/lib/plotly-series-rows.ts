export type PlotRow = { t: number; [key: string]: number | null | undefined };

/** Use each channel's own sampling grid; retain a break across missing native samples. */
export function plotlySeriesRows(rows: readonly PlotRow[], key: string): PlotRow[] {
  const samples = rows.filter(row => typeof row[key] === "number" && Number.isFinite(row[key]));
  const deltas = new Map<number, number>();
  for (let i = 1; i < samples.length; i++) {
    const delta = samples[i]!.t - samples[i - 1]!.t;
    if (delta > 0) deltas.set(delta, (deltas.get(delta) ?? 0) + 1);
  }
  const cadence = [...deltas].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  if (!cadence) return samples;
  return samples.flatMap((row, i) => i && row.t - samples[i - 1]!.t > cadence * 1.5
    ? [{ t: samples[i - 1]!.t + cadence, [key]: null }, row] : [row]);
}
