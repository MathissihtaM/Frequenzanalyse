import {
  buildFormulaSeries,
  intersectionTimestamps,
} from "@/lib/series-formula";
import type { SeriesPoint } from "@/lib/operator-registry";

/** Sentinel: x–y axis uses the evaluated formula series (`mw` over time). */
export const XY_AXIS_FORMULA = "__formula__" as const;

function filterTimeRange(
  pts: SeriesPoint[],
  startMs: number,
  endMs: number,
): SeriesPoint[] {
  return pts.filter((p) => p.t >= startMs && p.t <= endMs);
}

/** Kleinster/größter Skalarwert (`mw`) in der Serie (Zeitraum ist i. d. R. schon gefiltert). */
function minMaxMw(pts: SeriesPoint[]): { lo: number; hi: number } | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    const v = p.mw;
    if (v == null || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return { lo, hi };
}

/**
 * Wenn min === max: kurzes symmetrisches Intervall, damit Recharts eine Achse zeichnen kann.
 */
export function widenDegenerateAxisRange(lo: number, hi: number): readonly [number, number] {
  if (hi - lo >= 1e-12) return [lo, hi] as const;
  const m = Math.max(Math.abs(lo), Math.abs(hi), 1);
  const e = m * 1e-6;
  return [lo - e, hi + e] as const;
}

function resolveXYChannel(
  key: string,
  params: Pick<
    BuildXYPointsParams,
    | "processedByVariable"
    | "formula"
    | "formulaMode"
    | "variableNamesInOrder"
    | "startMs"
    | "endMs"
  >,
): SeriesPoint[] | null {
  const {
    processedByVariable,
    formula,
    formulaMode,
    variableNamesInOrder,
    startMs,
    endMs,
  } = params;
  if (key === XY_AXIS_FORMULA) {
    if (!formulaMode || !formula.trim()) return null;
    const pts = buildFormulaSeries(formula, processedByVariable, variableNamesInOrder);
    return filterTimeRange(pts, startMs, endMs);
  }
  const raw = processedByVariable[key];
  if (!raw) return null;
  return filterTimeRange(raw, startMs, endMs);
}

function mwLookupForSeries(pts: SeriesPoint[]): Map<number, number | null> {
  const m = new Map<number, number | null>();
  for (const p of pts) m.set(p.t, p.mw);
  return m;
}

export type BuildXYPointsParams = {
  axisX: string;
  axisY: string;
  processedByVariable: Record<string, SeriesPoint[]>;
  formula: string;
  formulaMode: boolean;
  variableNamesInOrder: readonly string[];
  startMs: number;
  endMs: number;
};

/**
 * Aligned (x, y) samples at timestamps common to both channels after time-window filtering.
 * Points are sorted by ascending `t` (stable order; displayed as a scatter plot).
 */
export function buildXYPoints(params: BuildXYPointsParams): { t: number; x: number; y: number }[] {
  const {
    axisX,
    axisY,
    processedByVariable,
    formula,
    formulaMode,
    variableNamesInOrder,
    startMs,
    endMs,
  } = params;

  if (axisX === axisY) return [];

  const base = {
    processedByVariable,
    formula,
    formulaMode,
    variableNamesInOrder,
    startMs,
    endMs,
  };
  const sX = resolveXYChannel(axisX, base);
  const sY = resolveXYChannel(axisY, base);
  if (!sX || !sY || sX.length === 0 || sY.length === 0) return [];

  const times = intersectionTimestamps({ _a: sX, _b: sY });
  const lookupX = mwLookupForSeries(sX);
  const lookupY = mwLookupForSeries(sY);
  const out: { t: number; x: number; y: number }[] = [];
  for (const t of times) {
    const x = lookupX.get(t) ?? null;
    const y = lookupY.get(t) ?? null;
    if (x != null && y != null && Number.isFinite(x) && Number.isFinite(y)) {
      out.push({ t, x, y });
    }
  }
  return out;
}

/**
 * Achsenbereiche für das x–y-Diagramm: je Achse min/max der **jeweiligen** Reihe (Formel oder Variable)
 * im gewählten Zeitfenster — unabhängig davon, ob zum selben Zeitpunkt auch die andere Achse einen Wert hat.
 */
export function buildXYAxisDomainExtents(
  params: BuildXYPointsParams,
): { xDomain: [number, number]; yDomain: [number, number] } | null {
  const {
    axisX,
    axisY,
    processedByVariable,
    formula,
    formulaMode,
    variableNamesInOrder,
    startMs,
    endMs,
  } = params;

  if (axisX === axisY) return null;

  const base = {
    processedByVariable,
    formula,
    formulaMode,
    variableNamesInOrder,
    startMs,
    endMs,
  };
  const sX = resolveXYChannel(axisX, base);
  const sY = resolveXYChannel(axisY, base);
  if (!sX?.length || !sY?.length) return null;

  const xMm = minMaxMw(sX);
  const yMm = minMaxMw(sY);
  if (!xMm || !yMm) return null;

  const [xd0, xd1] = widenDegenerateAxisRange(xMm.lo, xMm.hi);
  const [yd0, yd1] = widenDegenerateAxisRange(yMm.lo, yMm.hi);
  return {
    xDomain: [xd0, xd1],
    yDomain: [yd0, yd1],
  };
}

export type LinearRegressionYOnX = {
  /** Intercept a in y = a + b·x */
  a: number;
  /** Slope b */
  b: number;
  xMin: number;
  xMax: number;
};

/**
 * Ordinary least squares linear fit y ≈ a + b·x (Ausgleichsgerade).
 * Returns null if fewer than two points or no spread in x.
 */
export function linearRegressionYOnX(
  points: readonly { x: number; y: number }[],
): LinearRegressionYOnX | null {
  if (points.length < 2) return null;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  let xMin = Infinity;
  let xMax = -Infinity;
  const n = points.length;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXX += p.x * p.x;
    sumXY += p.x * p.y;
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (!Number.isFinite(denom) || Math.abs(denom) < 1e-18) return null;
  const b = (n * sumXY - sumX * sumY) / denom;
  const a = (sumY - b * sumX) / n;
  return { a, b, xMin, xMax };
}

/** Two endpoints for drawing the regression segment across the observed x-range. */
export function regressionLineSegment(reg: LinearRegressionYOnX): { x: number; y: number }[] {
  return [
    { x: reg.xMin, y: reg.a + reg.b * reg.xMin },
    { x: reg.xMax, y: reg.a + reg.b * reg.xMax },
  ];
}

type XYPoint = { x: number; y: number };
type XYDomain = readonly [number, number];

function normalizedDomain(domain: XYDomain): { min: number; max: number } {
  return domain[0] <= domain[1]
    ? { min: domain[0], max: domain[1] }
    : { min: domain[1], max: domain[0] };
}

const CLIP_EPS = 1e-12;

function regionCode(
  x: number,
  y: number,
  xR: { min: number; max: number },
  yR: { min: number; max: number },
): number {
  let code = 0;
  if (x < xR.min - CLIP_EPS) code |= 1;
  else if (x > xR.max + CLIP_EPS) code |= 2;
  if (y < yR.min - CLIP_EPS) code |= 4;
  else if (y > yR.max + CLIP_EPS) code |= 8;
  return code;
}

/**
 * Cohen–Sutherland clip of a segment to the axis-aligned plot rectangle.
 * Returns [] when fully outside, one point when degenerate inside, two points for a visible segment.
 */
export function clipSegmentToDomains(
  p0: XYPoint,
  p1: XYPoint,
  xDomain: XYDomain,
  yDomain: XYDomain,
): XYPoint[] {
  const xR = normalizedDomain(xDomain);
  const yR = normalizedDomain(yDomain);

  let x0 = p0.x;
  let y0 = p0.y;
  let x1 = p1.x;
  let y1 = p1.y;

  let c0 = regionCode(x0, y0, xR, yR);
  let c1 = regionCode(x1, y1, xR, yR);

  for (let guard = 0; guard < 32; guard++) {
    if (c0 === 0 && c1 === 0) {
      if (Math.abs(x0 - x1) < CLIP_EPS && Math.abs(y0 - y1) < CLIP_EPS) {
        return [{ x: x0, y: y0 }];
      }
      return [
        { x: x0, y: y0 },
        { x: x1, y: y1 },
      ];
    }
    if (c0 & c1) return [];

    const cOut = c0 !== 0 ? c0 : c1;
    let x = 0;
    let y = 0;

    if (cOut & 8) {
      if (Math.abs(y1 - y0) < CLIP_EPS) return [];
      x = x0 + ((x1 - x0) * (yR.max - y0)) / (y1 - y0);
      y = yR.max;
    } else if (cOut & 4) {
      if (Math.abs(y1 - y0) < CLIP_EPS) return [];
      x = x0 + ((x1 - x0) * (yR.min - y0)) / (y1 - y0);
      y = yR.min;
    } else if (cOut & 2) {
      if (Math.abs(x1 - x0) < CLIP_EPS) return [];
      y = y0 + ((y1 - y0) * (xR.max - x0)) / (x1 - x0);
      x = xR.max;
    } else {
      if (Math.abs(x1 - x0) < CLIP_EPS) return [];
      y = y0 + ((y1 - y0) * (xR.min - x0)) / (x1 - x0);
      x = xR.min;
    }

    if (cOut === c0) {
      x0 = x;
      y0 = y;
      c0 = regionCode(x0, y0, xR, yR);
    } else {
      x1 = x;
      y1 = y;
      c1 = regionCode(x1, y1, xR, yR);
    }
  }

  return [];
}

function pointsNear(a: XYPoint, b: XYPoint): boolean {
  return Math.abs(a.x - b.x) < CLIP_EPS && Math.abs(a.y - b.y) < CLIP_EPS;
}

/** Clip a polyline to the visible x–y axis domains (may yield multiple disjoint segments). */
export function clipPolylineToDomains(
  points: readonly XYPoint[],
  xDomain: XYDomain,
  yDomain: XYDomain,
): XYPoint[][] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return clipSegmentToDomains(points[0], points[0], xDomain, yDomain).length > 0 ? [[points[0]]] : [];
  }

  const polylines: XYPoint[][] = [];
  let current: XYPoint[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const clipped = clipSegmentToDomains(points[i], points[i + 1], xDomain, yDomain);
    if (clipped.length === 0) {
      if (current.length > 0) {
        polylines.push(current);
        current = [];
      }
      continue;
    }

    const start = clipped[0];
    const end = clipped[clipped.length - 1];
    if (current.length === 0) {
      current.push(start);
      if (!pointsNear(start, end)) current.push(end);
    } else if (pointsNear(current[current.length - 1], start)) {
      if (!pointsNear(start, end)) current.push(end);
    } else {
      polylines.push(current);
      current = [start];
      if (!pointsNear(start, end)) current.push(end);
    }
  }

  if (current.length > 0) polylines.push(current);
  return polylines;
}

/** Clip Ausgleichsgerade / LOESS-Kurve an die sichtbaren Achsenbereiche. */
export function clipFitCurveToDomains(
  points: readonly XYPoint[],
  xDomain: XYDomain,
  yDomain: XYDomain,
): XYPoint[][] {
  return clipPolylineToDomains(points, xDomain, yDomain);
}

/** Minimum points to prefer LOESS over a simple global line. */
export const LOESS_MIN_POINTS = 5;

/** Default fraction of x-span used as LOESS bandwidth (Cleveland-style). */
export const DEFAULT_LOESS_SPAN = 0.4;

/**
 * Tricube kernel: u in [0,1] → weight; u ≥ 1 → 0.
 */
function tricubeWeight(u: number): number {
  if (u >= 1 || !Number.isFinite(u)) return 0;
  const t = 1 - u * u * u;
  return t * t * t;
}

/**
 * Local linear LOESS: at x0, weighted LS of y ~ β0 + β1·(x - x0); prediction at x0 is β0.
 */
function loessPredictAt(
  points: readonly { x: number; y: number }[],
  x0: number,
  bandwidth: number,
): number | null {
  if (bandwidth <= 0 || !Number.isFinite(bandwidth)) return null;
  let sumW = 0;
  let sumWZ = 0;
  let sumWZ2 = 0;
  let sumWY = 0;
  let sumWZY = 0;
  for (const p of points) {
    const z = p.x - x0;
    const u = Math.abs(z) / bandwidth;
    const w = tricubeWeight(u);
    if (w <= 0) continue;
    sumW += w;
    sumWZ += w * z;
    sumWZ2 += w * z * z;
    sumWY += w * p.y;
    sumWZY += w * z * p.y;
  }
  if (sumW < 1e-18) return null;
  const det = sumW * sumWZ2 - sumWZ * sumWZ;
  if (Math.abs(det) < 1e-22) {
    return sumWY / sumW;
  }
  const b0 = (sumWY * sumWZ2 - sumWZY * sumWZ) / det;
  return b0;
}

export type LoessCurveOptions = {
  /** Number of interior segments (output points = segments + 1). */
  gridSteps: number;
  /** Bandwidth as fraction of (xMax - xMin). */
  span: number;
};

/**
 * LOESS-style smooth curve: local linear fits with tricube weights on an x-grid.
 * Returns null if x has no spread or prediction fails everywhere.
 */
export function loessCurveSamples(
  points: readonly { x: number; y: number }[],
  opts?: Partial<LoessCurveOptions>,
): { x: number; y: number }[] | null {
  if (points.length < 2) return null;
  let xMin = Infinity;
  let xMax = -Infinity;
  for (const p of points) {
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
  }
  const xSpan = xMax - xMin;
  if (!Number.isFinite(xSpan) || xSpan < 1e-15) return null;

  const gridSteps = Math.max(8, Math.floor(opts?.gridSteps ?? 96));
  const span = typeof opts?.span === "number" && opts.span > 0 && opts.span <= 1 ? opts.span : DEFAULT_LOESS_SPAN;
  const bandwidth = span * xSpan;

  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= gridSteps; i++) {
    const t = gridSteps === 0 ? 0 : i / gridSteps;
    const x0 = xMin + t * xSpan;
    const yHat = loessPredictAt(points, x0, bandwidth);
    if (yHat == null || !Number.isFinite(yHat)) continue;
    out.push({ x: x0, y: yHat });
  }
  return out.length > 0 ? out : null;
}
