/** Merge Onshore / Offshore Ist-Erzeugung zu einer Zeitreihen-Tabelle für ein gemeinsames Diagramm. */

export type WindMergedRow = {
  t: number;
  onshore: number | null;
  offshore: number | null;
};

export function mergeWindActualSeries(
  onshore: { t: number; mw: number }[],
  offshore: { t: number; mw: number }[],
): WindMergedRow[] {
  const map = new Map<number, { onshore?: number; offshore?: number }>();
  for (const p of onshore) {
    const e = map.get(p.t) ?? {};
    e.onshore = p.mw;
    map.set(p.t, e);
  }
  for (const p of offshore) {
    const e = map.get(p.t) ?? {};
    e.offshore = p.mw;
    map.set(p.t, e);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([t, v]) => ({
      t,
      onshore: v.onshore ?? null,
      offshore: v.offshore ?? null,
    }));
}
