import {
  buildFormulaSeries,
  intersectionTimestamps,
} from "@/lib/series-formula";
import type { SeriesPoint } from "@/lib/operator-registry";
import { DEFAULT_LOESS_SPAN, LOESS_MIN_POINTS, widenDegenerateAxisRange } from "@/lib/explorer-xy";

export const XYZ_AXIS_FORMULA = "__formula__" as const;

export type ExplorerXYZFitMode = "plane" | "surface" | "loess";

export type BuildXYZPointsParams = {
  axisX: string;
  axisY: string;
  axisZ: string;
  processedByVariable: Record<string, SeriesPoint[]>;
  formula: string;
  formulaMode: boolean;
  variableNamesInOrder: readonly string[];
  startMs: number;
  endMs: number;
};

export type XYZPoint = { t: number; x: number; y: number; z: number };

export type SurfaceGrid = {
  xGrid: number[];
  yGrid: number[];
  zGrid: number[][];
};

export type BuildSurfaceGridResult = {
  grid: SurfaceGrid;
  /** Wall time for fitting + grid evaluation (ms). */
  computeMs: number;
};

export type XYZAxisDomains = {
  xDomain: [number, number];
  yDomain: [number, number];
  zDomain: [number, number];
};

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
 * Achsenbereiche für 3-D: min/max je Kanal im gewählten Zeitfenster (wie x–y-Diagramm).
 */
export function buildXYZAxisDomainExtents(
  params: BuildXYZPointsParams,
): XYZAxisDomains | null {
  const { axisX, axisY, axisZ } = params;
  if (axisX === axisY || axisX === axisZ || axisY === axisZ) return null;

  const base = {
    processedByVariable: params.processedByVariable,
    formula: params.formula,
    formulaMode: params.formulaMode,
    variableNamesInOrder: params.variableNamesInOrder,
    startMs: params.startMs,
    endMs: params.endMs,
  };
  const sX = resolveXYZChannel(axisX, base);
  const sY = resolveXYZChannel(axisY, base);
  const sZ = resolveXYZChannel(axisZ, base);
  if (!sX?.length || !sY?.length || !sZ?.length) return null;

  const xMm = minMaxMw(sX);
  const yMm = minMaxMw(sY);
  const zMm = minMaxMw(sZ);
  if (!xMm || !yMm || !zMm) return null;

  const [xd0, xd1] = widenDegenerateAxisRange(xMm.lo, xMm.hi);
  const [yd0, yd1] = widenDegenerateAxisRange(yMm.lo, yMm.hi);
  const [zd0, zd1] = widenDegenerateAxisRange(zMm.lo, zMm.hi);
  return {
    xDomain: [xd0, xd1],
    yDomain: [yd0, yd1],
    zDomain: [zd0, zd1],
  };
}

function filterTimeRange(
  pts: SeriesPoint[],
  startMs: number,
  endMs: number,
): SeriesPoint[] {
  return pts.filter((p) => p.t >= startMs && p.t <= endMs);
}

function resolveXYZChannel(
  key: string,
  params: Pick<
    BuildXYZPointsParams,
    | "processedByVariable"
    | "formula"
    | "formulaMode"
    | "variableNamesInOrder"
    | "startMs"
    | "endMs"
  >,
): SeriesPoint[] | null {
  const { processedByVariable, formula, formulaMode, variableNamesInOrder, startMs, endMs } =
    params;
  if (key === XYZ_AXIS_FORMULA) {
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

/**
 * Aligned (x, y, z) samples at timestamps common to all three channels.
 */
export function buildXYZPoints(params: BuildXYZPointsParams): XYZPoint[] {
  const { axisX, axisY, axisZ } = params;

  if (axisX === axisY || axisX === axisZ || axisY === axisZ) return [];

  const base = {
    processedByVariable: params.processedByVariable,
    formula: params.formula,
    formulaMode: params.formulaMode,
    variableNamesInOrder: params.variableNamesInOrder,
    startMs: params.startMs,
    endMs: params.endMs,
  };
  const sX = resolveXYZChannel(axisX, base);
  const sY = resolveXYZChannel(axisY, base);
  const sZ = resolveXYZChannel(axisZ, base);
  if (!sX?.length || !sY?.length || !sZ?.length) return [];

  const times = intersectionTimestamps({ _a: sX, _b: sY, _c: sZ });
  const lookupX = mwLookupForSeries(sX);
  const lookupY = mwLookupForSeries(sY);
  const lookupZ = mwLookupForSeries(sZ);
  const out: XYZPoint[] = [];
  for (const t of times) {
    const x = lookupX.get(t) ?? null;
    const y = lookupY.get(t) ?? null;
    const z = lookupZ.get(t) ?? null;
    if (
      x != null &&
      y != null &&
      z != null &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(z)
    ) {
      out.push({ t, x, y, z });
    }
  }
  return out;
}

export type PlaneCoeffs = {
  /** Intercept */
  a: number;
  /** x coefficient */
  b: number;
  /** y coefficient */
  c: number;
};

/**
 * OLS plane fit: z = a + b·x + c·y.
 * Solves the 3×3 normal equations directly.
 */
export function multipleLinearRegressionPlane(
  pts: readonly XYZPoint[],
): PlaneCoeffs | null {
  const n = pts.length;
  if (n < 3) return null;

  let sumX = 0, sumY = 0, sumZ = 0;
  let sumXX = 0, sumXY = 0, sumXZ = 0;
  let sumYY = 0, sumYZ = 0;

  for (const p of pts) {
    sumX += p.x;
    sumY += p.y;
    sumZ += p.z;
    sumXX += p.x * p.x;
    sumXY += p.x * p.y;
    sumXZ += p.x * p.z;
    sumYY += p.y * p.y;
    sumYZ += p.y * p.z;
  }

  // Normal equations: [n, sumX, sumY; sumX, sumXX, sumXY; sumY, sumXY, sumYY] * [a; b; c] = [sumZ; sumXZ; sumYZ]
  const A = [
    [n,     sumX,  sumY ],
    [sumX,  sumXX, sumXY],
    [sumY,  sumXY, sumYY],
  ] as const;

  const rhs = [sumZ, sumXZ, sumYZ];

  const coeffs = solve3x3(A, rhs);
  if (!coeffs) return null;
  return { a: coeffs[0]!, b: coeffs[1]!, c: coeffs[2]! };
}

export type PolynomialSurfaceCoeffs = {
  /** Coefficients for [1, x, y, x², xy, y²] */
  beta: readonly [number, number, number, number, number, number];
};

/**
 * Degree-2 polynomial surface fit: z = a + b·x + c·y + d·x² + e·x·y + f·y².
 * Uses normal equations (AᵀA)·β = Aᵀz with 6-column design matrix.
 */
export function polynomial2dSurface(
  pts: readonly XYZPoint[],
): PolynomialSurfaceCoeffs | null {
  const n = pts.length;
  if (n < 6) return null;

  const K = 6;
  // Build AᵀA (6×6) and Aᵀz (6)
  const AtA: number[][] = Array.from({ length: K }, () => new Array<number>(K).fill(0));
  const Atz: number[] = new Array<number>(K).fill(0);

  for (const p of pts) {
    const row = [1, p.x, p.y, p.x * p.x, p.x * p.y, p.y * p.y];
    for (let i = 0; i < K; i++) {
      for (let j = 0; j < K; j++) {
        AtA[i]![j] += row[i]! * row[j]!;
      }
      Atz[i] += row[i]! * p.z;
    }
  }

  const beta = solveGaussElim(AtA, Atz);
  if (!beta) return null;

  return { beta: beta as [number, number, number, number, number, number] };
}

function evalPolynomialSurface(
  coeffs: PolynomialSurfaceCoeffs,
  x: number,
  y: number,
): number {
  const [a, b, c, d, e, f] = coeffs.beta;
  return a + b * x + c * y + d * x * x + e * x * y + f * y * y;
}

function evalPlane(coeffs: PlaneCoeffs, x: number, y: number): number {
  return coeffs.a + coeffs.b * x + coeffs.c * y;
}

/** Same kernel as 1D LOESS in explorer-xy.ts */
function tricubeWeight(u: number): number {
  if (u >= 1 || !Number.isFinite(u)) return 0;
  const t = 1 - u * u * u;
  return t * t * t;
}

/**
 * 2D LOESS: local linear fit z ~ β₀ + β₁(x−x₀) + β₂(y−y₀) at (x₀,y₀),
 * tricube weights by normalized elliptic distance (same span logic as 1D).
 */
export function loess2dPredictAt(
  pts: readonly XYZPoint[],
  x0: number,
  y0: number,
  xSpan: number,
  ySpan: number,
  span = DEFAULT_LOESS_SPAN,
): number | null {
  const hx = span * xSpan;
  const hy = span * ySpan;
  if (!(hx > 0) || !(hy > 0)) return null;

  let sumW = 0;
  let sumDX = 0;
  let sumDY = 0;
  let sumDX2 = 0;
  let sumDY2 = 0;
  let sumDXY = 0;
  let sumZ = 0;
  let sumDXZ = 0;
  let sumDYZ = 0;

  for (const p of pts) {
    const dx = p.x - x0;
    const dy = p.y - y0;
    const u = Math.sqrt((dx / hx) ** 2 + (dy / hy) ** 2);
    const w = tricubeWeight(u);
    if (w <= 0) continue;
    sumW += w;
    sumDX += w * dx;
    sumDY += w * dy;
    sumDX2 += w * dx * dx;
    sumDY2 += w * dy * dy;
    sumDXY += w * dx * dy;
    sumZ += w * p.z;
    sumDXZ += w * dx * p.z;
    sumDYZ += w * dy * p.z;
  }
  if (sumW < 1e-18) return null;

  const A = [
    [sumW, sumDX, sumDY],
    [sumDX, sumDX2, sumDXY],
    [sumDY, sumDXY, sumDY2],
  ] as const;
  const rhs = [sumZ, sumDXZ, sumDYZ];
  const sol = solve3x3(A, rhs);
  if (sol) return sol[0]!;
  return sumZ / sumW;
}

/**
 * Computes a regular (gridN × gridN) surface grid for Plotly.
 * Returns null when a fit cannot be computed (too few points, singular matrix).
 */
export function buildSurfaceGrid(
  pts: readonly XYZPoint[],
  fitMode: ExplorerXYZFitMode,
  gridN = 30,
  axisDomains?: XYZAxisDomains,
): BuildSurfaceGridResult | null {
  const t0 =
    typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : 0;

  if (pts.length === 0) return null;

  let xMin: number;
  let xMax: number;
  let yMin: number;
  let yMax: number;
  let zMin: number;
  let zMax: number;

  if (axisDomains) {
    [xMin, xMax] = axisDomains.xDomain;
    [yMin, yMax] = axisDomains.yDomain;
    [zMin, zMax] = axisDomains.zDomain;
    if (xMin > xMax) [xMin, xMax] = [xMax, xMin];
    if (yMin > yMax) [yMin, yMax] = [yMax, yMin];
    if (zMin > zMax) [zMin, zMax] = [zMax, zMin];
  } else {
    xMin = Infinity;
    xMax = -Infinity;
    yMin = Infinity;
    yMax = -Infinity;
    for (const p of pts) {
      if (p.x < xMin) xMin = p.x;
      if (p.x > xMax) xMax = p.x;
      if (p.y < yMin) yMin = p.y;
      if (p.y > yMax) yMax = p.y;
    }
    zMin = -Infinity;
    zMax = Infinity;
  }

  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) return null;

  // Widen degenerate range
  if (xMax - xMin < 1e-12) {
    const e = Math.max(Math.abs(xMin), 1) * 1e-4;
    xMin -= e;
    xMax += e;
  }
  if (yMax - yMin < 1e-12) {
    const e = Math.max(Math.abs(yMin), 1) * 1e-4;
    yMin -= e;
    yMax += e;
  }

  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;

  const N = Math.max(4, gridN);

  const xGrid: number[] = [];
  const yGrid: number[] = [];
  for (let j = 0; j <= N; j++) {
    xGrid.push(xMin + (j / N) * xSpan);
  }
  for (let i = 0; i <= N; i++) {
    yGrid.push(yMin + (i / N) * ySpan);
  }

  let evalFn: ((x: number, y: number) => number) | null = null;

  if (fitMode === "plane") {
    const coeffs = multipleLinearRegressionPlane(pts);
    if (!coeffs) return null;
    evalFn = (x, y) => evalPlane(coeffs, x, y);
  } else if (fitMode === "surface") {
    const poly = polynomial2dSurface(pts);
    if (poly) {
      evalFn = (x, y) => evalPolynomialSurface(poly, x, y);
    } else {
      const plane = multipleLinearRegressionPlane(pts);
      if (!plane) return null;
      evalFn = (x, y) => evalPlane(plane, x, y);
    }
  } else {
    // LOESS (2D): wie Ausgleichskurve im x–y-Diagramm; bei wenigen Punkten → Ebene
    const planeFb = multipleLinearRegressionPlane(pts);
    if (!planeFb) return null;

    if (pts.length < LOESS_MIN_POINTS) {
      evalFn = (x, y) => evalPlane(planeFb, x, y);
    } else {
      evalFn = (x, y) => {
        const zHat = loess2dPredictAt(pts, x, y, xSpan, ySpan, DEFAULT_LOESS_SPAN);
        if (zHat != null && Number.isFinite(zHat)) return zHat;
        return evalPlane(planeFb, x, y);
      };
    }
  }

  // zGrid[i][j] = z at (xGrid[j], yGrid[i]) — Plotly convention
  const zGrid: number[][] = [];
  const clipZ = axisDomains != null && Number.isFinite(zMin) && Number.isFinite(zMax);
  for (let i = 0; i <= N; i++) {
    const row: number[] = [];
    for (let j = 0; j <= N; j++) {
      const z = evalFn(xGrid[j]!, yGrid[i]!);
      if (clipZ && (!Number.isFinite(z) || z < zMin || z > zMax)) {
        row.push(Number.NaN);
      } else {
        row.push(z);
      }
    }
    zGrid.push(row);
  }

  const computeMs =
    typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now() - t0
      : 0;

  return {
    grid: { xGrid, yGrid, zGrid },
    computeMs,
  };
}

// ── Linear algebra helpers ──────────────────────────────────────────────────

/** Cramer's rule for 3×3 system. */
function solve3x3(
  A: readonly (readonly number[])[],
  b: readonly number[],
): [number, number, number] | null {
  const det = (m: number[][]): number =>
    m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) -
    m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) +
    m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);

  const D = det(A as number[][]);
  if (!Number.isFinite(D) || Math.abs(D) < 1e-18) return null;

  const sub = (col: number, vals: readonly number[]): number[][] =>
    (A as number[][]).map((row, i) =>
      row.map((v, j) => (j === col ? vals[i]! : v)),
    );

  return [
    det(sub(0, b)) / D,
    det(sub(1, b)) / D,
    det(sub(2, b)) / D,
  ];
}

/** Gaussian elimination with partial pivoting for K×K system. */
function solveGaussElim(A: number[][], b: number[]): number[] | null {
  const K = b.length;
  // Augmented matrix [A | b]
  const M: number[][] = A.map((row, i) => [...row, b[i]!]);

  for (let col = 0; col < K; col++) {
    // Partial pivot
    let maxRow = col;
    let maxVal = Math.abs(M[col]![col]!);
    for (let row = col + 1; row < K; row++) {
      if (Math.abs(M[row]![col]!) > maxVal) {
        maxVal = Math.abs(M[row]![col]!);
        maxRow = row;
      }
    }
    if (maxVal < 1e-18) return null;
    [M[col], M[maxRow]] = [M[maxRow]!, M[col]!];

    const pivot = M[col]![col]!;
    for (let row = col + 1; row < K; row++) {
      const factor = M[row]![col]! / pivot;
      for (let j = col; j <= K; j++) {
        M[row]![j] -= factor * M[col]![j]!;
      }
    }
  }

  // Back substitution
  const x = new Array<number>(K).fill(0);
  for (let i = K - 1; i >= 0; i--) {
    let s = M[i]![K]!;
    for (let j = i + 1; j < K; j++) {
      s -= M[i]![j]! * x[j]!;
    }
    const diag = M[i]![i]!;
    if (!Number.isFinite(diag) || Math.abs(diag) < 1e-18) return null;
    x[i] = s / diag;
  }
  return x;
}
