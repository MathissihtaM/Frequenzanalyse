/**
 * Shared SVG geometry for border-flow maps (DE-LU legacy + Europe).
 */

import { geoCentroid, geoInterpolate, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry, Polygon } from "geojson";
import type { GeoProjection } from "d3-geo";

export const SVG_RND = 2;
export const SVG_RND_STROKE = 3;

export function svgRound(n: number, d = SVG_RND): number {
  if (!Number.isFinite(n)) return n;
  return Math.round(n * 10 ** d) / 10 ** d;
}

export function normPathD(
  d: string | null | undefined,
  dDecimals = SVG_RND,
): string | undefined {
  if (d == null) return undefined;
  if (d === "") return "";
  return d.replace(/-?(?:\d+\.?\d*|\d*\.?\d+)(?:e[-+]?\d+)?/gi, (m) => {
    const v = parseFloat(m);
    if (!Number.isFinite(v)) return m;
    return String(svgRound(v, dDecimals));
  });
}

export function coordKeyLonLat(lon: number, lat: number): string {
  return `${lon.toFixed(5)},${lat.toFixed(5)}`;
}

export function collectRingVertices(feat: Feature): [number, number][] {
  const out: [number, number][] = [];
  const g = feat.geometry;
  if (g.type === "Polygon") {
    for (const ring of g.coordinates) {
      for (let i = 0; i < ring.length - 1; i++) {
        out.push([ring[i]![0], ring[i]![1]]);
      }
    }
  } else if (g.type === "MultiPolygon") {
    for (const poly of g.coordinates) {
      const ring = poly[0];
      if (!ring) continue;
      for (let i = 0; i < ring.length - 1; i++) {
        out.push([ring[i]![0], ring[i]![1]]);
      }
    }
  }
  return out;
}

export function sharedBorderMidpointLonLat(
  featA: Feature,
  featB: Feature,
): [number, number] | null {
  const nbPts = collectRingVertices(featB);
  const nbExact = new Set(nbPts.map(([lon, lat]) => coordKeyLonLat(lon, lat)));
  const matched: [number, number][] = [];
  for (const [lon, lat] of collectRingVertices(featA)) {
    if (nbExact.has(coordKeyLonLat(lon, lat))) matched.push([lon, lat]);
  }
  if (matched.length === 0) {
    const EPS = 0.003;
    for (const p of collectRingVertices(featA)) {
      for (const q of nbPts) {
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < EPS) {
          matched.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
          break;
        }
      }
    }
  }
  if (matched.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const m of matched) {
    sx += m[0];
    sy += m[1];
  }
  return [sx / matched.length, sy / matched.length];
}

export function outerRingLonLat(feat: Feature): [number, number][] {
  const g = feat.geometry;
  if (g.type === "Polygon") {
    const ring = g.coordinates[0];
    if (!ring) return [];
    return ring.slice(0, -1).map((c) => [c[0], c[1]]);
  }
  if (g.type === "MultiPolygon") {
    let best: [number, number][] = [];
    let bestLen = 0;
    for (const poly of g.coordinates) {
      const ring = poly[0];
      if (!ring || ring.length <= bestLen) continue;
      bestLen = ring.length;
      best = ring.slice(0, -1).map((c) => [c[0], c[1]]);
    }
    return best;
  }
  return [];
}

function vertexOnSharedBorder(
  lon: number,
  lat: number,
  nbFeat: Feature,
): [number, number] | null {
  const nbPts = collectRingVertices(nbFeat);
  const nbExact = new Set(nbPts.map(([lo, la]) => coordKeyLonLat(lo, la)));
  if (nbExact.has(coordKeyLonLat(lon, lat))) return [lon, lat];
  const EPS = 0.003;
  for (const q of nbPts) {
    if (Math.hypot(lon - q[0], lat - q[1]) < EPS) {
      return [(lon + q[0]) / 2, (lat + q[1]) / 2];
    }
  }
  return null;
}

export function orderedSharedBorderVertices(
  featA: Feature,
  featB: Feature,
): [number, number][] {
  const ring = outerRingLonLat(featA);
  if (ring.length === 0) return [];
  const onBorder = ring.map(([lon, lat]) => vertexOnSharedBorder(lon, lat, featB));
  const n = ring.length;
  const dbl = onBorder.concat(onBorder);
  let bestS = 0;
  let bestL = 0;
  let s = 0;
  while (s < 2 * n) {
    if (!dbl[s]) {
      s++;
      continue;
    }
    let e = s;
    while (e < 2 * n && dbl[e]) e++;
    const len = e - s;
    if (len > bestL) {
      bestL = len;
      bestS = s;
    }
    s = e;
  }
  if (bestL === 0) return [];
  const start = bestS % n;
  const len = Math.min(bestL, n);
  const out: [number, number][] = [];
  for (let i = 0; i < len; i++) {
    const p = onBorder[(start + i) % n];
    if (p) out.push(p);
  }
  return out;
}

export function polylineMidOnBorderPx(
  ptsLonLat: [number, number][],
  proj: (ll: [number, number]) => [number, number] | undefined | null,
): [number, number] | null {
  if (ptsLonLat.length < 2) return null;
  const projected: [number, number][] = [];
  for (const ll of ptsLonLat) {
    const p = proj(ll);
    if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
      projected.push([p[0], p[1]]);
    }
  }
  if (projected.length < 2) return null;

  let total = 0;
  for (let i = 1; i < projected.length; i++) {
    total += Math.hypot(
      projected[i]![0] - projected[i - 1]![0],
      projected[i]![1] - projected[i - 1]![1],
    );
  }
  if (!Number.isFinite(total) || total <= 0) return null;

  const target = total * 0.5;
  let acc = 0;
  for (let i = 1; i < projected.length; i++) {
    const dx = projected[i]![0] - projected[i - 1]![0];
    const dy = projected[i]![1] - projected[i - 1]![1];
    const segLen = Math.hypot(dx, dy);
    if (acc + segLen >= target || i === projected.length - 1) {
      const sl = segLen || 1;
      const t = Math.min(1, Math.max(0, (target - acc) / sl));
      return [
        projected[i - 1]![0] + dx * t,
        projected[i - 1]![1] + dy * t,
      ];
    }
    acc += segLen;
  }
  return null;
}

/** Head length/width vs shaft width (`w`) for border-flow arrows. */
export const ARROW_HEAD_SW = 2.1;

/** Filled arrow silhouettes along a spine (placement stays border → inland). */
export type FlowArrowStyle = "shaft" | "dart" | "chevron" | "double";

function catmullRomPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number,
): [number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Resample a polyline spine into a smooth Catmull-Rom curve (endpoints fixed). */
export function smoothSpinePx(
  spine: [number, number][],
  samplesPerSegment = 8,
): [number, number][] {
  const pts = spine.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length <= 2) return expandShortSpine(pts);

  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= samplesPerSegment; s++) {
      out.push(catmullRomPoint(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }

  if (out.length >= 2) {
    out[0] = pts[0]!;
    out[out.length - 1] = pts[pts.length - 1]!;
  }
  return out;
}

/** Turn a 2-point chord into a sampled quadratic arc (border links). */
export function expandShortSpine(
  spine: [number, number][],
  bulgeFrac = 0.14,
): [number, number][] {
  if (spine.length !== 2) return spine;
  const a = spine[0]!;
  const b = spine[1]!;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 6) return spine;

  const mid = lerp2(a, b, 0.5);
  const nx = -dy / len;
  const ny = dx / len;
  const ctrl: [number, number] = [
    mid[0] + nx * len * bulgeFrac,
    mid[1] + ny * len * bulgeFrac,
  ];

  const out: [number, number][] = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const mt = 1 - t;
    out.push([
      mt * mt * a[0] + 2 * mt * t * ctrl[0] + t * t * b[0],
      mt * mt * a[1] + 2 * mt * t * ctrl[1] + t * t * b[1],
    ]);
  }
  return out;
}

function pointAtArcLengthPx(
  pts: [number, number][],
  target: number,
): [number, number] {
  if (pts.length === 0) return [0, 0];
  if (pts.length === 1) return pts[0]!;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i]![0] - pts[i - 1]![0];
    const dy = pts[i]![1] - pts[i - 1]![1];
    const segLen = Math.hypot(dx, dy);
    if (acc + segLen >= target || i === pts.length - 1) {
      const sl = segLen || 1;
      const t = Math.min(1, Math.max(0, (target - acc) / sl));
      return [
        pts[i - 1]![0] + dx * t,
        pts[i - 1]![1] + dy * t,
      ];
    }
    acc += segLen;
  }
  return pts[pts.length - 1]!;
}

/** Uniform arc-length samples along a spine (smoother arrow outline). */
export function resampleSpineByArcLengthPx(
  spine: [number, number][],
  stepPx = 2,
): [number, number][] {
  const pts = spine.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 2) return pts;
  const total = totalPolylineLengthPx(pts);
  if (total <= stepPx) return pts;
  const n = Math.max(2, Math.ceil(total / stepPx));
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    out.push(pointAtArcLengthPx(pts, (i / n) * total));
  }
  return out;
}

/** Spine for drawing: straight (border) or great-circle samples (remote) — no spline kinks. */
export function prepareArrowSpinePx(
  spine: [number, number][],
  stepPx = 2,
): [number, number][] {
  return resampleSpineByArcLengthPx(spine, stepPx);
}

function buildBorderSpinePx(
  tailPx: [number, number],
  tipPx: [number, number],
): [number, number][] {
  return [tailPx, tipPx];
}

function buildRemoteSpinePx(
  fromLonLat: [number, number],
  toLonLat: [number, number],
  projection: (ll: [number, number]) => [number, number] | null | undefined,
): [number, number][] {
  const interpolate = geoInterpolate(fromLonLat, toLonLat);
  const spinePx: [number, number][] = [];
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const p = interpolate(i / N);
    const xy = projection([p[0]!, p[1]!]);
    if (xy && Number.isFinite(xy[0]) && Number.isFinite(xy[1])) {
      spinePx.push([xy[0], xy[1]]);
    }
  }
  return spinePx;
}

function projectionInvert(
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  px: [number, number],
): [number, number] | null {
  const inv = (projection as { invert?: (xy: [number, number]) => [number, number] | null })
    .invert;
  if (!inv) return null;
  const ll = inv(px);
  if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return null;
  return [ll[0], ll[1]];
}

function bodyHalfWidth(style: FlowArrowStyle, w: number, t: number): number {
  const half = w / 2;
  switch (style) {
    case "chevron":
      return half * 0.22;
    case "dart":
      return half * (0.35 + 0.65 * t);
    case "double":
      return half * 0.3;
    case "shaft":
    default:
      return half;
  }
}

function headLengthPx(style: FlowArrowStyle, w: number, headSw: number, totalLen: number): number {
  switch (style) {
    case "chevron":
      return Math.min(w * headSw * 1.6, totalLen * 0.42);
    case "double":
      return Math.min(w * headSw * 1.1, totalLen * 0.28);
    case "shaft":
      return Math.min(w * headSw * 1.4, totalLen * 0.45);
    case "dart":
    default:
      return Math.min(w * headSw * 1.15, totalLen * 0.4);
  }
}

function headHalfWidth(style: FlowArrowStyle, w: number, headSw: number): number {
  switch (style) {
    case "chevron":
      return w * headSw * 0.62;
    case "dart":
      return w * headSw * 0.48;
    case "double":
      return w * headSw * 0.38;
    case "shaft":
      return w * headSw * 0.85;
    default:
      return w * headSw * 0.72;
  }
}

function arrowHeadPathD(
  headBase: [number, number],
  tip: [number, number],
  ux: number,
  uy: number,
  headHalfW: number,
): string {
  const nx = -uy;
  const ny = ux;
  const Hl: [number, number] = [headBase[0] + nx * headHalfW, headBase[1] + ny * headHalfW];
  const Hr: [number, number] = [headBase[0] - nx * headHalfW, headBase[1] - ny * headHalfW];
  const o = (p: [number, number]) => `${svgRound(p[0])} ${svgRound(p[1])}`;
  return `M ${o(Hl)} L ${o(tip)} L ${o(Hr)} Z`;
}

function doubleChevronPathD(
  spine: [number, number][],
  w: number,
  headSw: number,
): string {
  const pts = prepareArrowSpinePx(spine, 10);
  if (pts.length < 2) return "";
  const totalLen = totalPolylineLengthPx(pts);
  if (totalLen < 6) return flowArrowPathD(spine, w, "chevron", headSw);

  const place = (frac: number): { p: [number, number]; ux: number; uy: number } | null => {
    const target = totalLen * frac;
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i]![0] - pts[i - 1]![0];
      const dy = pts[i]![1] - pts[i - 1]![1];
      const segLen = Math.hypot(dx, dy);
      if (acc + segLen >= target || i === pts.length - 1) {
        const sl = segLen || 1;
        const t = Math.min(1, Math.max(0, (target - acc) / sl));
        const p: [number, number] = [
          pts[i - 1]![0] + dx * t,
          pts[i - 1]![1] + dy * t,
        ];
        return { p, ux: dx / sl, uy: dy / sl };
      }
      acc += segLen;
    }
    return null;
  };

  const headLen = headLengthPx("double", w, headSw, totalLen);
  const headHalfW = headHalfWidth("double", w, headSw);
  const tip = pts[pts.length - 1]!;
  const [tux, tuy] = tangentAtSpineIndex(pts, pts.length - 1);
  const headBase: [number, number] = [tip[0] - tux * headLen, tip[1] - tuy * headLen];
  const rear = place(0.62);
  const parts = [arrowHeadPathD(headBase, tip, tux, tuy, headHalfW)];
  if (rear) {
    const rHeadLen = headLen * 0.72;
    const rBase: [number, number] = [
      rear.p[0] + rear.ux * rHeadLen * 0.35,
      rear.p[1] + rear.uy * rHeadLen * 0.35,
    ];
    const rTip: [number, number] = [
      rear.p[0] - rear.ux * rHeadLen * 0.65,
      rear.p[1] - rear.uy * rHeadLen * 0.65,
    ];
    parts.push(arrowHeadPathD(rBase, rTip, -rear.ux, -rear.uy, headHalfW * 0.72));
  }
  return parts.join(" ");
}

export function unifiedArrowPathD(
  tail: [number, number],
  tip: [number, number],
  w: number,
  headSw: number = ARROW_HEAD_SW,
): string {
  if (!Number.isFinite(w) || w <= 0) return "";
  const dx = tip[0] - tail[0];
  const dy = tip[1] - tail[1];
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 0.5) return "";
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const hLen = w * headSw;
  const wHead = w * headSw;
  const halfW = w / 2;
  const halfWHead = wHead / 2;
  const bx = tip[0] - ux * hLen;
  const by = tip[1] - uy * hLen;
  const Sl: [number, number] = [tail[0] - px * halfW, tail[1] - py * halfW];
  const Sr: [number, number] = [tail[0] + px * halfW, tail[1] + py * halfW];
  const Bl: [number, number] = [bx - px * halfW, by - py * halfW];
  const Br: [number, number] = [bx + px * halfW, by + py * halfW];
  const Hl: [number, number] = [bx - px * halfWHead, by - py * halfWHead];
  const Hr: [number, number] = [bx + px * halfWHead, by + py * halfWHead];
  const T: [number, number] = [tip[0], tip[1]];
  const o = (p: [number, number]) => `${svgRound(p[0])} ${svgRound(p[1])}`;
  return `M ${o(Sl)} L ${o(Bl)} L ${o(Hl)} L ${o(T)} L ${o(Hr)} L ${o(Br)} L ${o(Sr)} Z`;
}

export function strokeForValue(
  value: number,
  values: number[],
  minPx: number,
  maxPx: number,
): number {
  const s = values.map(Math.sqrt);
  const v = Math.sqrt(Math.max(0, value));
  const smin = Math.min(...s);
  const smax = Math.max(...s);
  if (smax === smin) return (minPx + maxPx) / 2;
  const t = (v - smin) / (smax - smin);
  return minPx + t * (maxPx - minPx);
}

/** Border-flow arrows are hidden when displayed MW rounds to zero. */
export function shouldShowFlowArrowMw(value: number): boolean {
  return Number.isFinite(value) && Math.round(Math.abs(value)) > 0;
}

/** Sum/center bars use the same visible-MW threshold as flow arrows. */
export function shouldShowCenterBarMw(value: number): boolean {
  return shouldShowFlowArrowMw(value);
}

export type CenterSumBarHitPathOptions = {
  leftX: number;
  rightX: number;
  barW: number;
  baselineY: number;
  hE: number;
  hI: number;
  showE: boolean;
  showI: boolean;
  pad?: number;
  /** Space below baseline for axis labels (px). */
  labelExtent?: number;
};

function centerSumHitRectPath(x: number, y: number, w: number, h: number): string {
  if (w <= 0 || h <= 0) return "";
  const x0 = svgRound(x);
  const y0 = svgRound(y);
  const w0 = svgRound(w);
  const h0 = svgRound(h);
  return `M ${x0} ${y0} h ${w0} v ${h0} h ${-w0} Z`;
}

/**
 * Pointer hit area for export/import sum bars: each bar (padded) plus the gap strip
 * between them from the shorter bar's top downward — no rectangle over the taller side's notch.
 */
export function centerSumBarHitPathD(options: CenterSumBarHitPathOptions): string {
  const pad = options.pad ?? 8;
  const labelExtent = options.labelExtent ?? 24;
  const { leftX, rightX, barW, baselineY, hE, hI, showE, showI } = options;
  const bottom = baselineY + labelExtent;
  const parts: string[] = [];

  if (showE && hE > 0) {
    const top = baselineY - hE;
    parts.push(centerSumHitRectPath(leftX - pad, top - pad, barW + 2 * pad, bottom - (top - pad)));
  }
  if (showI && hI > 0) {
    const top = baselineY - hI;
    parts.push(centerSumHitRectPath(rightX - pad, top - pad, barW + 2 * pad, bottom - (top - pad)));
  }
  if (showE && showI && hE > 0 && hI > 0) {
    const topE = baselineY - hE;
    const topI = baselineY - hI;
    const bridgeTop = Math.max(topE, topI) - pad;
    const gapLeft = leftX + barW - pad;
    const gapW = rightX - (leftX + barW) + 2 * pad;
    parts.push(centerSumHitRectPath(gapLeft, bridgeTop, gapW, bottom - bridgeTop));
  }

  return parts.filter(Boolean).join(" ");
}

/** Hover outline (parity with bidding-zone `outlineHover` on BorderFlowsMap). */
export const FLOW_MAP_HOVER_OUTLINE = "#27272a";
export const FLOW_MAP_HOVER_OUTLINE_WIDTH = 2;
export const FLOW_MAP_HOVER_ARROW_OUTLINE_WIDTH = 1.75;
const FLOW_MAP_BAR_SUBTLE_STROKE = "rgba(255,255,255,0.2)";

export function flowSumBarStroke(hovered: boolean): { stroke: string; strokeWidth: number } {
  return hovered
    ? { stroke: FLOW_MAP_HOVER_OUTLINE, strokeWidth: FLOW_MAP_HOVER_OUTLINE_WIDTH }
    : { stroke: FLOW_MAP_BAR_SUBTLE_STROKE, strokeWidth: 0.5 };
}

export function flowMiniBarStroke(hovered: boolean): { stroke: string; strokeWidth: number } {
  return hovered
    ? { stroke: FLOW_MAP_HOVER_OUTLINE, strokeWidth: FLOW_MAP_HOVER_OUTLINE_WIDTH }
    : { stroke: "none", strokeWidth: 0 };
}

export function flowArrowHoverStroke(active: boolean): {
  stroke: string;
  strokeWidth: number;
  paintOrder: "stroke fill";
} {
  return active
    ? {
        stroke: FLOW_MAP_HOVER_OUTLINE,
        strokeWidth: FLOW_MAP_HOVER_ARROW_OUTLINE_WIDTH,
        paintOrder: "stroke fill",
      }
    : { stroke: "none", strokeWidth: 0, paintOrder: "stroke fill" };
}

/** Extra padding around the visible arrow silhouette for pointer hits (0 = exact silhouette). */
export const FLOW_ARROW_HIT_EXTRA_PX = 0;
export const FLOW_ARROW_HOVER_STROKE_FACTOR = 1.25;

export function flowArrowVisualWidth(strokeWidth: number, hoverActive = false): number {
  return hoverActive ? strokeWidth * FLOW_ARROW_HOVER_STROKE_FACTOR : strokeWidth;
}

/** Filled hit path matching the rendered arrow silhouette (same width as on screen). */
export function flowArrowHitPathD(
  spine: [number, number][],
  strokeWidth: number,
  style: FlowArrowStyle = "shaft",
  hoverActive = false,
  extraPx = FLOW_ARROW_HIT_EXTRA_PX,
): string {
  const w = flowArrowVisualWidth(strokeWidth, hoverActive) + extraPx;
  return flowArrowPathD(spine, w, style);
}

/** Filled hit path for straight tail→tip arrows (Germany neighbor map). */
export function unifiedArrowHitPathD(
  tail: [number, number],
  tip: [number, number],
  strokeWidth: number,
  hoverActive = false,
  extraPx = FLOW_ARROW_HIT_EXTRA_PX,
  headSw: number = ARROW_HEAD_SW,
): string {
  const w = flowArrowVisualWidth(strokeWidth, hoverActive) + extraPx;
  return unifiedArrowPathD(tail, tip, w, headSw);
}

export function lerp2(
  a: [number, number],
  b: [number, number],
  t: number,
): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export const FALLBACK_EUROPE_VIEW: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [-11, 35],
      [-11, 72],
      [52, 72],
      [52, 35],
      [-11, 35],
    ],
  ],
};

/** Bounding box around lon/lat points for `geoMercator().fitExtent`. */
export function bboxFeatureCollection(
  points: [number, number][],
  padDeg = 4,
): FeatureCollection {
  const lons = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  const west = Math.min(...lons) - padDeg;
  const east = Math.max(...lons) + padDeg;
  const south = Math.min(...lats) - padDeg;
  const north = Math.max(...lats) + padDeg;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [west, south],
              [west, north],
              [east, north],
              [east, south],
              [west, south],
            ],
          ],
        },
      },
    ],
  };
}

/**
 * Mercator fit target for the Europe overview.
 * Caps extreme northern polygon reach (e.g. NO_4 at ~71°N) so central Europe fills the viewport.
 */
export function europeOverviewFitCollection(
  features: Feature[],
  options?: { maxNorthDeg?: number; padDeg?: number },
): FeatureCollection {
  return featureBoundsBBoxCollection(features, {
    padDeg: options?.padDeg ?? 1.5,
    maxNorthDeg: options?.maxNorthDeg ?? 62.5,
  });
}

/** Walk all coordinates in a GeoJSON geometry (winding-safe bounds). */
function visitGeometryCoordinates(
  coords: unknown,
  visit: (lon: number, lat: number) => void,
): void {
  if (!Array.isArray(coords)) return;
  if (coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
    visit(coords[0] as number, coords[1] as number);
    return;
  }
  for (const part of coords) visitGeometryCoordinates(part, visit);
}

function forEachGeometryCoordinate(
  geometry: Geometry,
  visit: (lon: number, lat: number) => void,
): void {
  if (geometry.type === "GeometryCollection") {
    for (const part of geometry.geometries) forEachGeometryCoordinate(part, visit);
    return;
  }
  visitGeometryCoordinates(geometry.coordinates, visit);
}

export function featureLonLatBounds(
  feature: Feature,
): { west: number; east: number; south: number; north: number } | null {
  if (!feature.geometry) return null;
  // The source GeoJSON uses both winding orders. Spherical geoBounds treats
  // counter-clockwise polygons as their complement (often the entire globe).
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  forEachGeometryCoordinate(feature.geometry, (lon, lat) => {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  });
  if (!Number.isFinite(west)) return null;
  return { west, east, south, north };
}

/** Lon/lat bounding box of rendered features for `geoMercator().fitExtent`. */
export function featureBoundsBBoxCollection(
  features: Feature[],
  options?: { padDeg?: number; maxNorthDeg?: number },
): FeatureCollection {
  if (features.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const f of features) {
    const b = featureLonLatBounds(f);
    if (!b) continue;
    west = Math.min(west, b.west);
    east = Math.max(east, b.east);
    south = Math.min(south, b.south);
    north = Math.max(north, b.north);
  }
  if (!Number.isFinite(west)) {
    return { type: "FeatureCollection", features: [] };
  }
  if (options?.maxNorthDeg != null) {
    north = Math.min(north, options.maxNorthDeg);
  }
  return bboxFeatureCollection(
    [
      [west, south],
      [east, north],
    ],
    options?.padDeg ?? 0.35,
  );
}

/** Fit zone/country polygons snugly inside the viewport (contain, equal pixel margin). */
export function mercatorFitZoneFeatures(
  projection: GeoProjection,
  features: Feature[],
  viewW: number,
  viewH: number,
  framePad: number,
  options?: {
    padDeg?: number;
    maxNorthDeg?: number;
    /** Per-edge pixel inset for fitExtent (defaults to framePad). */
    extentPad?: { top?: number; right?: number; bottom?: number; left?: number };
  },
): void {
  const target =
    features.length === 0
      ? FALLBACK_EUROPE_VIEW
      : featureBoundsBBoxCollection(features, options);
  // A geographic polygon's northern edge follows a great-circle arc. Across
  // Europe that arc bows well above the actual countries and wastes height.
  // Mercator extrema are determined by the bounding box's corner coordinates.
  const targetFeatures: Feature[] = target.type === "FeatureCollection" ? target.features : [{ type: "Feature", properties: {}, geometry: target }];
  const corners = targetFeatures.flatMap((feature) =>
    feature.geometry?.type === "Polygon" ? feature.geometry.coordinates[0] ?? [] : []);
  const fitTarget: Feature = { type: "Feature", properties: {}, geometry: { type: "MultiPoint", coordinates: corners } };
  const pad = options?.extentPad;
  const left = pad?.left ?? framePad;
  const top = pad?.top ?? framePad;
  const right = pad?.right ?? framePad;
  const bottom = pad?.bottom ?? framePad;
  projection.fitExtent(
    [
      [left, top],
      [viewW - right, viewH - bottom],
    ],
    corners.length ? fitTarget : target,
  );
}

/** Pan so a lon/lat point lands at a viewport pixel (after fit/zoom). */
export function mercatorCenterLonLatAt(
  projection: GeoProjection,
  lonLat: [number, number],
  cx: number,
  cy: number,
): void {
  const pxy = projection(lonLat);
  if (!pxy || !Number.isFinite(pxy[0]) || !Number.isFinite(pxy[1])) return;
  const t = projection.translate();
  projection.translate([t[0] + cx - pxy[0], t[1] + cy - pxy[1]]);
}

/** After `fitExtent`, scale up so the target fills the inner box (CSS `object-fit: cover`). */
export function mercatorCoverZoomFactor(
  projection: GeoProjection,
  target: FeatureCollection | Feature | Geometry,
  innerW: number,
  innerH: number,
  maxFactor = 1.75,
): number {
  const path = geoPath(projection);
  const [[x0, y0], [x1, y1]] = path.bounds(target);
  const gw = x1 - x0;
  const gh = y1 - y0;
  if (gw <= 0 || gh <= 0 || innerW <= 0 || innerH <= 0) return 1;
  const fitScale = Math.min(innerW / gw, innerH / gh);
  const coverScale = Math.max(innerW / gw, innerH / gh);
  const factor = coverScale / fitScale;
  return Math.min(maxFactor, Math.max(1, factor));
}

function mercatorZoomAroundPixel(
  projection: GeoProjection,
  factor: number,
  cx: number,
  cy: number,
): void {
  const lonLat = projection.invert?.([cx, cy]);
  if (
    !lonLat ||
    !Number.isFinite(lonLat[0]) ||
    !Number.isFinite(lonLat[1])
  ) {
    return;
  }
  projection.scale(projection.scale() * factor);
  const pxy = projection(lonLat as [number, number]);
  if (!pxy) return;
  const t = projection.translate();
  projection.translate([t[0] + cx - pxy[0], t[1] + cy - pxy[1]]);
}

export type FeaturePixelBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export function featurePixelBounds(
  projection: GeoProjection,
  features: Feature[],
): FeaturePixelBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const feat of features) {
    if (!feat.geometry) continue;
    forEachGeometryCoordinate(feat.geometry, (lon, lat) => {
      const p = projection([lon, lat]);
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
      minX = Math.min(minX, p[0]);
      minY = Math.min(minY, p[1]);
      maxX = Math.max(maxX, p[0]);
      maxY = Math.max(maxY, p[1]);
    });
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/** Pan so rendered features are centered in the viewport (pixel space). */
export function mercatorCenterOnFeatureBounds(
  projection: GeoProjection,
  features: Feature[],
  viewW: number,
  viewH: number,
): void {
  const bounds = featurePixelBounds(projection, features);
  if (!bounds) return;
  const t = projection.translate();
  projection.translate([
    t[0] + viewW / 2 - (bounds.minX + bounds.maxX) / 2,
    t[1] + viewH / 2 - (bounds.minY + bounds.maxY) / 2,
  ]);
}

/** Scale up when landmass bbox is smaller than the inner viewport (closes side gaps). */
export function mercatorFillViewportGaps(
  projection: GeoProjection,
  features: Feature[],
  viewW: number,
  viewH: number,
  framePad: number,
  maxFactor = 1.35,
): void {
  const innerW = viewW - 2 * framePad;
  const innerH = viewH - 2 * framePad;
  const bounds = featurePixelBounds(projection, features);
  if (!bounds || innerW <= 0 || innerH <= 0) return;
  const gw = bounds.maxX - bounds.minX;
  const gh = bounds.maxY - bounds.minY;
  if (gw <= 0 || gh <= 0) return;
  const factor = Math.min(
    maxFactor,
    Math.max(innerW / gw, innerH / gh),
  );
  if (factor <= 1.01) return;
  mercatorZoomAroundPixel(projection, factor, viewW / 2, viewH / 2);
  mercatorCenterOnFeatureBounds(projection, features, viewW, viewH);
}

export function pointInRing2D(
  x: number,
  y: number,
  ring: readonly (readonly number[])[],
): boolean {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0]!;
    const yi = ring[i]![1]!;
    const xj = ring[j]![0]!;
    const yj = ring[j]![1]!;
    const c =
      (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-20) + xi;
    if (c) inside = !inside;
  }
  return inside;
}

export function pointInGeometryLonLat(lon: number, lat: number, g: Geometry): boolean {
  if (g.type === "Polygon") {
    if (g.coordinates.length < 1) return false;
    const outer = g.coordinates[0]!;
    if (outer.length < 3) return false;
    if (!pointInRing2D(lon, lat, outer)) return false;
    for (let k = 1; k < g.coordinates.length; k++) {
      const hole = g.coordinates[k]!;
      if (hole.length >= 3 && pointInRing2D(lon, lat, hole)) return false;
    }
    return true;
  }
  if (g.type === "MultiPolygon") {
    for (const poly of g.coordinates) {
      if (poly.length < 1) continue;
      const outer = poly[0]!;
      if (outer.length < 3) continue;
      if (!pointInRing2D(lon, lat, outer)) continue;
      let inHole = false;
      for (let k = 1; k < poly.length; k++) {
        const hole = poly[k]!;
        if (hole.length >= 3 && pointInRing2D(lon, lat, hole)) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
  }
  return false;
}

export function pointInFeatureLonLat(lon: number, lat: number, feat: Feature): boolean {
  return pointInGeometryLonLat(lon, lat, feat.geometry);
}

/** Keep only line segments whose midpoint lies on land (country outline). */
export function clipLineStringToLand(
  coords: [number, number][],
  country: Feature,
): [number, number][][] {
  if (coords.length < 2) return [];
  const segments: [number, number][][] = [];
  let run: [number, number][] = [];

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (pointInFeatureLonLat(mid[0], mid[1], country)) {
      if (run.length === 0) run.push(a);
      run.push(b);
    } else if (run.length >= 2) {
      segments.push(run);
      run = [];
    } else {
      run = [];
    }
  }
  if (run.length >= 2) segments.push(run);
  return segments;
}

export function projectRingCoords(
  ring: number[][],
  proj: (ll: [number, number]) => [number, number] | null | undefined,
): [number, number][] {
  const out: [number, number][] = [];
  for (const c of ring) {
    if (c.length < 2) continue;
    const p = proj([c[0] as number, c[1] as number]);
    if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
      out.push([p[0]!, p[1]!]);
    }
  }
  return out;
}

export function pointInProjectedFeatureGeometry(
  x: number,
  y: number,
  g: Geometry,
  proj: (ll: [number, number]) => [number, number] | null | undefined,
): boolean {
  if (g.type === "Polygon") {
    if (g.coordinates.length < 1) return false;
    const outer = projectRingCoords(g.coordinates[0] as number[][], proj);
    if (outer.length < 3) return false;
    if (!pointInRing2D(x, y, outer)) return false;
    for (let k = 1; k < g.coordinates.length; k++) {
      const hole = projectRingCoords(g.coordinates[k] as number[][], proj);
      if (hole.length >= 3 && pointInRing2D(x, y, hole)) return false;
    }
    return true;
  }
  if (g.type === "MultiPolygon") {
    for (const poly of g.coordinates) {
      if (poly.length < 1) continue;
      const outer = projectRingCoords(poly[0] as number[][], proj);
      if (outer.length < 3) continue;
      if (!pointInRing2D(x, y, outer)) continue;
      let inHole = false;
      for (let k = 1; k < poly.length; k++) {
        const hole = projectRingCoords(poly[k] as number[][], proj);
        if (hole.length >= 3 && pointInRing2D(x, y, hole)) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
  }
  return false;
}

/** Outline feature props from europe_countries_outline_110m.json */
export type CountryOutlineProps = {
  iso?: string;
  zones?: string[];
  role?: "core" | "neighbor";
};

function mergeFeatureGeometries(geoms: Geometry[]): Geometry {
  const polys: number[][][][] = [];
  for (const g of geoms) {
    if (g.type === "Polygon") polys.push(g.coordinates);
    else if (g.type === "MultiPolygon") polys.push(...g.coordinates);
  }
  if (polys.length === 0) return { type: "Polygon", coordinates: [] };
  if (polys.length === 1) return { type: "Polygon", coordinates: polys[0]! };
  return { type: "MultiPolygon", coordinates: polys };
}

/** Zone code → country outline (merged when a zone spans multiple ISO polygons). */
export function buildZoneCountryFeatureMap(
  outlineFeatures: Feature[],
): Map<string, Feature> {
  const byZone = new Map<string, Feature[]>();
  for (const feat of outlineFeatures) {
    const zones = (feat.properties as CountryOutlineProps).zones ?? [];
    for (const z of zones) {
      if (!byZone.has(z)) byZone.set(z, []);
      byZone.get(z)!.push(feat);
    }
  }
  const out = new Map<string, Feature>();
  for (const [zone, feats] of byZone) {
    if (feats.length === 1) {
      out.set(zone, feats[0]!);
      continue;
    }
    out.set(zone, {
      type: "Feature",
      properties: { ...feats[0]!.properties, zones: [zone] },
      geometry: mergeFeatureGeometries(feats.map((f) => f.geometry)),
    });
  }
  return out;
}

export function countryFeatureForZone(
  zone: string,
  zoneCountryMap: Map<string, Feature>,
): Feature | undefined {
  return zoneCountryMap.get(zone);
}

export function zoneFeatureForZone(
  zone: string,
  zoneFeatureMap: Map<string, Feature>,
): Feature | undefined {
  return zoneFeatureMap.get(zone);
}

/** Zone code → bidding-zone polygon from europe_zones_110m.json */
export function buildZoneFeatureMap(
  zoneFeatures: Feature[],
): Map<string, Feature> {
  const out = new Map<string, Feature>();
  for (const feat of zoneFeatures) {
    const zone = (feat.properties as { zone?: string }).zone;
    if (zone) out.set(zone, feat);
  }
  return out;
}

/** Shared borders between bidding zones inside multi-zone countries. */
export function internalZoneBoundaryFeatures(
  countries: Feature[],
  zoneFeatureMap: Map<string, Feature>,
): Feature[] {
  const out: Feature[] = [];
  const seen = new Set<string>();
  for (const country of countries) {
    const zones = (country.properties as CountryOutlineProps).zones ?? [];
    if (zones.length < 2) continue;
    for (let i = 0; i < zones.length; i++) {
      for (let j = i + 1; j < zones.length; j++) {
        const za = zones[i]!;
        const zb = zones[j]!;
        const pairKey = [za, zb].sort().join("|");
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        const featA = zoneFeatureMap.get(za);
        const featB = zoneFeatureMap.get(zb);
        if (!featA || !featB) continue;
        const shared = orderedSharedBorderVertices(featA, featB);
        if (shared.length < 2) continue;
        const landSegments = clipLineStringToLand(shared, country);
        for (const seg of landSegments) {
          if (seg.length < 2) continue;
          out.push({
            type: "Feature",
            properties: { zoneA: za, zoneB: zb },
            geometry: { type: "LineString", coordinates: seg },
          });
        }
      }
    }
  }
  return out;
}

/** Boundary point on *feat* facing *towardLonLat* (for remote / sea links). */
export function boundaryAnchorLonLat(
  feat: Feature,
  towardLonLat: [number, number],
): [number, number] | null {
  const ring = outerRingLonLat(feat);
  if (ring.length < 3) return null;

  const c = geoCentroid(feat);
  const cx = c[0]!;
  const cy = c[1]!;
  const tx = towardLonLat[0] - cx;
  const ty = towardLonLat[1] - cy;
  const tLen = Math.hypot(tx, ty);
  if (tLen < 1e-9) return null;
  const rdx = tx / tLen;
  const rdy = ty / tLen;

  let best: [number, number] | null = null;
  let bestDot = -Infinity;

  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p0 = ring[i]!;
    const p1 = ring[(i + 1) % n]!;
    const hit = raySegmentIntersectionLonLat(cx, cy, rdx, rdy, p0, p1);
    if (!hit) continue;
    const dot = (hit[0] - cx) * rdx + (hit[1] - cy) * rdy;
    if (dot > bestDot) {
      bestDot = dot;
      best = hit;
    }
  }

  if (best) return best;

  for (const [lon, lat] of ring) {
    const dot = (lon - cx) * rdx + (lat - cy) * rdy;
    if (dot > bestDot) {
      bestDot = dot;
      best = [lon, lat];
    }
  }
  return best;
}

function raySegmentIntersectionLonLat(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  p0: [number, number],
  p1: [number, number],
): [number, number] | null {
  const sx = p1[0] - p0[0];
  const sy = p1[1] - p0[1];
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-14) return null;
  const t = ((p0[0] - ox) * sy - (p0[1] - oy) * sx) / denom;
  const u = ((p0[0] - ox) * dy - (p0[1] - oy) * dx) / denom;
  if (t < 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return [ox + t * dx, oy + t * dy];
}

function totalPolylineLengthPx(pts: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  }
  return total;
}

function midpointOnProjectedPolyline(pts: [number, number][]): [number, number] | null {
  if (pts.length < 2) return null;
  const total = totalPolylineLengthPx(pts);
  if (total <= 0) return pts[0] ?? null;
  const target = total * 0.5;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i]![0] - pts[i - 1]![0];
    const dy = pts[i]![1] - pts[i - 1]![1];
    const segLen = Math.hypot(dx, dy);
    if (acc + segLen >= target || i === pts.length - 1) {
      const sl = segLen || 1;
      const t = Math.min(1, Math.max(0, (target - acc) / sl));
      return [pts[i - 1]![0] + dx * t, pts[i - 1]![1] + dy * t];
    }
    acc += segLen;
  }
  return pts[pts.length - 1] ?? null;
}

function tangentOnProjectedPolyline(
  pts: [number, number][],
  fraction = 0.5,
): [number, number] {
  if (pts.length < 2) return [1, 0];
  const total = totalPolylineLengthPx(pts);
  if (total <= 0) return [1, 0];
  const target = total * fraction;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i]![0] - pts[i - 1]![0];
    const dy = pts[i]![1] - pts[i - 1]![1];
    const segLen = Math.hypot(dx, dy);
    if (acc + segLen >= target || i === pts.length - 1) {
      const sl = segLen || 1;
      return [dx / sl, dy / sl];
    }
    acc += segLen;
  }
  const last = pts.length - 1;
  const dx = pts[last]![0] - pts[last - 1]![0];
  const dy = pts[last]![1] - pts[last - 1]![1];
  const sl = Math.hypot(dx, dy) || 1;
  return [dx / sl, dy / sl];
}

export type FlowLinkKind = "border" | "remote";

export type FlowLinkGeometry = {
  kind: FlowLinkKind;
  /** Inland start (from country border toward source centroid). */
  tailPx: [number, number];
  /** Inland end (from country border toward destination centroid). */
  tipPx: [number, number];
  /** Spine for drawing — straight or great-circle in screen space. */
  spinePx: [number, number][];
  chordPx: number;
};

export type FlowDirection = "export" | "import";

const INLAND_OFFSET_MIN = 18;
const INLAND_OFFSET_MAX = 52;
const INLAND_OFFSET_FRAC = 0.11;

function inlandFromBorderPx(
  borderPx: [number, number],
  centroidPx: [number, number],
  chordPx: number,
): [number, number] {
  const offset = Math.min(INLAND_OFFSET_MAX, Math.max(INLAND_OFFSET_MIN, chordPx * INLAND_OFFSET_FRAC));
  const dx = centroidPx[0] - borderPx[0];
  const dy = centroidPx[1] - borderPx[1];
  const len = Math.hypot(dx, dy) || 1;
  return [borderPx[0] + (dx / len) * offset, borderPx[1] + (dy / len) * offset];
}

function roundPx(p: [number, number]): [number, number] {
  return [svgRound(p[0]), svgRound(p[1])];
}

/**
 * Resolve full arrow span: each country's border anchor → offset inland.
 * Oriented from featFrom / pxFrom toward featTo / pxTo.
 */
export function resolveFlowLink(
  featFrom: Feature,
  featTo: Feature,
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  pxFrom: [number, number],
  pxTo: [number, number],
): FlowLinkGeometry | null {
  const chordPx = Math.hypot(pxTo[0] - pxFrom[0], pxTo[1] - pxFrom[1]);
  if (!Number.isFinite(chordPx) || chordPx < 0.5) return null;

  const centTo = geoCentroid(featTo);
  const centFrom = geoCentroid(featFrom);
  const hasSharedBorder =
    orderedSharedBorderVertices(featFrom, featTo).length >= 1 ||
    sharedBorderMidpointLonLat(featFrom, featTo) !== null;

  const anchorFrom = boundaryAnchorLonLat(featFrom, [centTo[0]!, centTo[1]!]);
  const anchorTo = boundaryAnchorLonLat(featTo, [centFrom[0]!, centFrom[1]!]);

  if (!anchorFrom || !anchorTo) {
    const tailPx = roundPx(inlandFromBorderPx(lerp2(pxFrom, pxTo, 0.2), pxFrom, chordPx));
    const tipPx = roundPx(inlandFromBorderPx(lerp2(pxFrom, pxTo, 0.8), pxTo, chordPx));
    return {
      kind: hasSharedBorder ? "border" : "remote",
      tailPx,
      tipPx,
      spinePx: buildBorderSpinePx(tailPx, tipPx),
      chordPx,
    };
  }

  const borderFromPx = projection(anchorFrom);
  const borderToPx = projection(anchorTo);
  if (!borderFromPx || !borderToPx) return null;

  const tailPxRaw = inlandFromBorderPx(borderFromPx, pxFrom, chordPx);
  const tipPxRaw = inlandFromBorderPx(borderToPx, pxTo, chordPx);

  if (hasSharedBorder) {
    const tailPx = roundPx(tailPxRaw);
    const tipPx = roundPx(tipPxRaw);
    return {
      kind: "border",
      tailPx,
      tipPx,
      spinePx: buildBorderSpinePx(tailPx, tipPx),
      chordPx,
    };
  }

  const tailLonLat = projectionInvert(projection, tailPxRaw);
  const tipLonLat = projectionInvert(projection, tipPxRaw);
  let spinePx =
    tailLonLat && tipLonLat
      ? buildRemoteSpinePx(tailLonLat, tipLonLat, projection)
      : buildRemoteSpinePx(anchorFrom, anchorTo, projection);
  if (spinePx.length < 2) {
    spinePx = [roundPx(tailPxRaw), roundPx(tipPxRaw)];
  }
  const tailPx = roundPx(spinePx[0]!);
  const tipPx = roundPx(spinePx[spinePx.length - 1]!);
  spinePx[0] = tailPx;
  spinePx[spinePx.length - 1] = tipPx;
  const arcLen = totalPolylineLengthPx(spinePx);

  return {
    kind: "remote",
    tailPx,
    tipPx,
    spinePx,
    chordPx: Math.max(chordPx, arcLen),
  };
}

/** Flip endpoints for import (flow into focus zone). */
export function orientFlowLink(
  link: FlowLinkGeometry,
  direction: FlowDirection,
): { tailPx: [number, number]; tipPx: [number, number]; spinePx: [number, number][] } {
  if (direction === "export") {
    return { tailPx: link.tailPx, tipPx: link.tipPx, spinePx: link.spinePx };
  }
  return {
    tailPx: link.tipPx,
    tipPx: link.tailPx,
    spinePx: [...link.spinePx].reverse(),
  };
}

function tangentAtSpineIndex(spine: [number, number][], i: number): [number, number] {
  const n = spine.length;
  if (n < 2) return [1, 0];
  const span = n >= 8 ? 3 : 1;
  const i0 = Math.max(0, i - span);
  const i1 = Math.min(n - 1, i + span);
  const dx = spine[i1]![0] - spine[i0]![0];
  const dy = spine[i1]![1] - spine[i0]![1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

/**
 * Single filled arrow along *spine* (smooth Catmull-Rom centerline).
 * @param style `shaft` = constant body + head (default), `dart` = tapered, `chevron` = slim + wide head, `double` = twin chevrons
 */
export function flowArrowPathD(
  spine: [number, number][],
  w: number,
  style: FlowArrowStyle = "shaft",
  headSw: number = ARROW_HEAD_SW,
): string {
  if (style === "double") return doubleChevronPathD(spine, w, headSw);

  const pts = prepareArrowSpinePx(spine, 1.75);
  if (pts.length < 2 || !Number.isFinite(w) || w <= 0) return "";

  const totalLen = totalPolylineLengthPx(pts);
  if (totalLen < 1) return "";

  const headLen = headLengthPx(style, w, headSw, totalLen);
  const tip = pts[pts.length - 1]!;
  const [tux, tuy] = tangentAtSpineIndex(pts, pts.length - 1);
  const headBase: [number, number] = [
    tip[0] - tux * headLen,
    tip[1] - tuy * headLen,
  ];

  const left: [number, number][] = [];
  const right: [number, number][] = [];
  let acc = 0;
  const bodyEnd = Math.max(0, totalLen - headLen);
  const halfBody = bodyHalfWidth(style, w, 1);

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (i > 0) {
      acc += Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]);
    }
    if (acc > bodyEnd + 1e-6) break;

    const [ux, uy] = tangentAtSpineIndex(pts, i);
    const nx = -uy;
    const ny = ux;
    const t = bodyEnd > 0 ? Math.min(1, acc / bodyEnd) : 1;
    const halfW = style === "shaft" ? halfBody : bodyHalfWidth(style, w, t);

    left.push([p[0] + nx * halfW, p[1] + ny * halfW]);
    right.push([p[0] - nx * halfW, p[1] - ny * halfW]);
  }

  if (left.length < 1) {
    return unifiedArrowPathD(pts[0]!, tip, w, headSw);
  }

  const headHalfW = headHalfWidth(style, w, headSw);
  const nx = -tuy;
  const ny = tux;
  const Hl: [number, number] = [headBase[0] + nx * headHalfW, headBase[1] + ny * headHalfW];
  const Hr: [number, number] = [headBase[0] - nx * headHalfW, headBase[1] - ny * headHalfW];

  const o = (p: [number, number]) => `${svgRound(p[0])} ${svgRound(p[1])}`;
  const parts = [`M ${o(left[0]!)}`];
  for (let i = 1; i < left.length; i++) parts.push(`L ${o(left[i]!)}`);
  parts.push(`L ${o(Hl)}`, `L ${o(tip)}`, `L ${o(Hr)}`);
  for (let i = right.length - 1; i >= 0; i--) parts.push(`L ${o(right[i]!)}`);
  parts.push("Z");
  return parts.join(" ");
}

export type MapClipRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/**
 * Centroid of the visible (clipped) land area in projected pixels.
 * Moved from GermanyNeighborFlowsMap for reuse.
 */
export function visibleIntersectionsCentroidInClip(
  feat: Feature,
  path: { bounds: (f: Feature) => [[number, number], [number, number]]; centroid: (f: Feature) => [number, number] },
  proj: (ll: [number, number]) => [number, number] | null | undefined,
  clip: MapClipRect,
): [number, number] | null {
  const b = path.bounds(feat);
  const x0 = Math.max(b[0][0], clip.left);
  const y0 = Math.max(b[0][1], clip.top);
  const x1 = Math.min(b[1][0], clip.right);
  const y1 = Math.min(b[1][1], clip.bottom);
  if (x0 >= x1 - 0.25 || y0 >= y1 - 0.25) return null;

  const w = x1 - x0;
  const h = y1 - y0;
  const step = Math.max(2, Math.min(6, Math.min(w, h) / 32));
  let sumX = 0;
  let sumY = 0;
  let n = 0;
  for (let x = x0 + step * 0.5; x < x1; x += step) {
    for (let y = y0 + step * 0.5; y < y1; y += step) {
      if (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom) continue;
      if (pointInProjectedFeatureGeometry(x, y, feat.geometry, proj)) {
        sumX += x;
        sumY += y;
        n += 1;
      }
    }
  }
  if (n > 0) return [sumX / n, sumY / n];
  const c = path.centroid(feat);
  if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
    return [
      Math.min(clip.right, Math.max(clip.left, c[0]!)),
      Math.min(clip.bottom, Math.max(clip.top, c[1]!)),
    ];
  }
  return null;
}
