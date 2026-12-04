export type ScatterDomain = { x: readonly [number, number]; y: readonly [number, number] };

/** Zoom around a data coordinate while retaining the original extent. */
export function zoomScatterViewport(view: ScatterDomain, full: ScatterDomain, factor: number, anchor?: { x: number; y: number }): ScatterDomain {
  if (!Number.isFinite(factor) || factor <= 0) return view;
  function range(current: readonly [number, number], extent: readonly [number, number], at?: number): [number, number] {
    const span = current[1] - current[0];
    const total = extent[1] - extent[0];
    if (!(span > 0) || !(total > 0)) return [extent[0], extent[1]];
    const width = Math.min(total, Math.max(total * 1e-9, span * factor));
    const center = Math.min(current[1], Math.max(current[0], at ?? (current[0] + span / 2)));
    const lo = Math.max(extent[0], Math.min(extent[1] - width, center - (center - current[0]) / span * width));
    return [lo, lo + width];
  }
  return { x: range(view.x, full.x, anchor?.x), y: range(view.y, full.y, anchor?.y) };
}

export function selectScatterViewport(view: ScatterDomain, start: { x: number; y: number }, end: { x: number; y: number }): ScatterDomain | null {
  const x: [number, number] = [Math.max(view.x[0], Math.min(start.x, end.x)), Math.min(view.x[1], Math.max(start.x, end.x))];
  const y: [number, number] = [Math.max(view.y[0], Math.min(start.y, end.y)), Math.min(view.y[1], Math.max(start.y, end.y))];
  return x[1] > x[0] && y[1] > y[0] ? { x, y } : null;
}
