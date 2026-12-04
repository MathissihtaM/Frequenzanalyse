import { flowArrowPathD } from "../figures/border-flow-geometry";

type Point = [number, number];
export type FlowKeepout = { left: number; top: number; right: number; bottom: number; kind?: "bar" | "caption" };
type Edge = { key: string; spine: Point[]; strokeWidth: number };
export type FlowBarGroup = {
  key: string; bars: FlowKeepout[]; offsets: Point[];
  penalties?: number[];
  calloutLabel?: FlowKeepout;
  fullSizeLabel?: FlowKeepout;
  origin?: Point;
  scales?: number[];
  zoneLabel?: { halfWidth: number; baselineOffset: number; topOffset: number };
  bounds?: FlowKeepout;
};
const maximumLayoutCache = new Map<string, Record<string, { offset: Point; scale: number; labelY: number }>>();
export function flowBarConflicts(edges: Edge[], bars: FlowKeepout[]): { edge: string; bar: number }[] {
  const arrows = edges.map(straightFlowEdge).map(e => ({ key: e.key, shape: arrowShape(e.spine, e.strokeWidth) }));
  return bars.flatMap((r, bar) => arrows.filter(a => intersects(a.shape, rectangle(r)))
    .map(a => ({ edge: a.key, bar })));
}
type Shape = { points: Point[]; bounds: FlowKeepout; outline: number };
export const COMPACT_FLOW_HEAD = 1.25;

function shape(points: Point[], outline = 0): Shape {
  return { points, outline, bounds: {
    left: Math.min(...points.map(p => p[0])) - outline, right: Math.max(...points.map(p => p[0])) + outline,
    top: Math.min(...points.map(p => p[1])) - outline, bottom: Math.max(...points.map(p => p[1])) + outline,
  } };
}

function cross(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function inside(p: Point, polygon: Point[]) {
  let yes = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) &&
      p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) yes = !yes;
  }
  return yes;
}

function pointSegmentDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function intersects(a: Shape, b: Shape) {
  if (!a.points.length || !b.points.length) return false;
  if (a.bounds.right < b.bounds.left || b.bounds.right < a.bounds.left ||
    a.bounds.bottom < b.bounds.top || b.bounds.bottom < a.bounds.top) return false;
  if (inside(a.points[0]!, b.points) || inside(b.points[0]!, a.points)) return true;
  for (let i = 0; i < a.points.length; i++) {
    const p = a.points[i]!, q = a.points[(i + 1) % a.points.length]!;
    for (let j = 0; j < b.points.length; j++) {
      const r = b.points[j]!, s = b.points[(j + 1) % b.points.length]!;
      const halo = a.outline + b.outline;
      if (Math.max(p[0], q[0]) + halo < Math.min(r[0], s[0]) ||
        Math.max(r[0], s[0]) + halo < Math.min(p[0], q[0]) ||
        Math.max(p[1], q[1]) + halo < Math.min(r[1], s[1]) ||
        Math.max(r[1], s[1]) + halo < Math.min(p[1], q[1])) continue;
      if (cross(p, q, r) * cross(p, q, s) <= 0 && cross(r, s, p) * cross(r, s, q) <= 0) return true;
      if (halo && Math.min(pointSegmentDistance(p, r, s), pointSegmentDistance(q, r, s),
        pointSegmentDistance(r, p, q), pointSegmentDistance(s, p, q)) <= halo) return true;
    }
  }
  return false;
}

/** Includes the enlarged hover silhouette and its light outline, not just the centerline. */
function arrowShape(spine: Point[], width: number) {
  const hoverWidth = width * 1.25;
  if (spine.length === 2) {
    const a = spine[0]!, b = spine[1]!;
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / distance, uy = (b[1] - a[1]) / distance;
    const head = Math.min(hoverWidth * COMPACT_FLOW_HEAD * 1.4, distance * 0.45);
    const step = distance / Math.max(2, Math.ceil(distance / 1.75));
    const bodyEnd = Math.floor((distance - head + 1e-6) / step) * step;
    const neck: Point = [b[0] - ux * head, b[1] - uy * head];
    const body: Point = [a[0] + ux * bodyEnd, a[1] + uy * bodyEnd];
    const side = (p: Point, w: number): Point => [p[0] - uy * w, p[1] + ux * w];
    // The SVG renderer rounds its sampled straight sides to .01px. The extra
    // .02px encloses that rounding without inventing a larger arrowhead.
    return shape([side(a, hoverWidth / 2), side(body, hoverWidth / 2),
      side(neck, hoverWidth * COMPACT_FLOW_HEAD * 0.85), b,
      side(neck, -hoverWidth * COMPACT_FLOW_HEAD * 0.85), side(body, -hoverWidth / 2), side(a, -hoverWidth / 2)], 1.12);
  }
  const numbers = flowArrowPathD(spine, hoverWidth, "shaft", COMPACT_FLOW_HEAD)
    .match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const points: Point[] = [];
  for (let i = 0; i < numbers.length; i += 2) {
    const p: Point = [numbers[i]!, numbers[i + 1]!];
    // Straight spines are densely sampled by the renderer. Remove redundant vertices.
    while (points.length > 1 && Math.abs(cross(points[points.length - 2]!, points[points.length - 1]!, p)) < 0.03) points.pop();
    points.push(p);
  }
  return shape(points, 1.1);
}

function rectangle(r: FlowKeepout) {
  return shape([[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]]);
}

function overlapArea(polygon: Point[], rect: FlowKeepout) {
  let points = polygon;
  for (const [axis, bound, sign] of [[0, rect.left, 1], [0, rect.right, -1],
    [1, rect.top, 1], [1, rect.bottom, -1]] as const) {
    const clipped: Point[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!, b = points[(i + 1) % points.length]!;
      const aIn = (a[axis] - bound) * sign >= 0, bIn = (b[axis] - bound) * sign >= 0;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (bound - a[axis]) / (b[axis] - a[axis]);
        clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    points = clipped;
  }
  return Math.abs(points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length]!;
    return sum + a[0] * b[1] - a[1] * b[0];
  }, 0)) / 2;
}

function length(spine: Point[]) {
  return spine.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - spine[i]![0], p[1] - spine[i]![1]), 0);
}

/** Move a bar group within caller-supplied land positions; routes remain anchored. */
export function placeFlowBars(
  edges: Edge[], bars: FlowKeepout[], offsets: Point[], otherBars: FlowKeepout[] = [],
): Point {
  const arrows = edges.map(straightFlowEdge).map(e => arrowShape(e.spine, e.strokeWidth));
  const neighbors = otherBars.map(rectangle);
  let best: Point = [0, 0], bestScore = Infinity;
  for (const offset of offsets) {
    const moved = bars.map(r => rectangle({ left: r.left + offset[0], right: r.right + offset[0],
      top: r.top + offset[1], bottom: r.bottom + offset[1] }));
    let score = Math.hypot(...offset) * 3;
    for (const bar of moved) {
      for (const arrow of arrows) if (intersects(arrow, bar)) {
        score += 100_000 + overlapArea(arrow.points, bar.bounds) * 100;
      }
      for (const neighbor of neighbors) if (intersects(neighbor, bar)) score += 200_000;
    }
    if (score < bestScore) { best = offset; bestScore = score; }
  }
  return best;
}

/** Joint layout against independent maxima, including the full hover silhouettes. */
export function placeFlowBarLayouts(edges: Edge[], groups: FlowBarGroup[]): Record<string, { offset: Point; scale: number; labelY: number }> {
  const signature = JSON.stringify([edges, groups]);
  const cached = maximumLayoutCache.get(signature);
  if (cached) return cached;
  const arrows = edges.map(straightFlowEdge).map(e => arrowShape(e.spine, e.strokeWidth));
  const candidates = groups.map(group => {
    const [ox, oy] = group.origin ?? [0, 0];
    const radius = Math.max(0, ...group.offsets.map(p => Math.hypot(...p)));
    const reach = radius + Math.max(24, ...group.bars.flatMap(r => [Math.abs(r.left - ox), Math.abs(r.right - ox), Math.abs(r.top - oy), Math.abs(r.bottom - oy)])) + 24;
    const localArrows = arrows.filter(a => a.bounds.right >= ox - reach && a.bounds.left <= ox + reach && a.bounds.bottom >= oy - reach && a.bounds.top <= oy + reach);
    return { key: group.key,
    options: (group.scales ?? [1]).flatMap(scale => (group.zoneLabel ? [false, true] : [false]).flatMap(above => (group.offsets.length ? group.offsets : [[0, 0] as Point]).map((offset, i) => {
      const penalty = group.penalties?.[i] ?? 0;
      const rectangles = [...group.bars,
        ...(penalty > 0 && group.calloutLabel ? [group.calloutLabel] : []),
        ...(scale >= 0.95 && group.fullSizeLabel ? [group.fullSizeLabel] : [])];
      const [ox, oy] = group.origin ?? [0, 0];
      // Hover outlines and minimum 1px live bars do not shrink with the glyph.
      const pad = (1 - scale) * 3;
      const bars = rectangles.map(r => ({ left: ox + (r.left - ox) * scale + offset[0] - pad, right: ox + (r.right - ox) * scale + offset[0] + pad,
        top: oy + (r.top - oy) * scale + offset[1] - pad, bottom: oy + (r.bottom - oy) * scale + offset[1] + pad }));
      const labelY = group.zoneLabel ? (above ? group.zoneLabel.topOffset * scale - 4 : group.zoneLabel.baselineOffset * scale + 12) : 0;
      if (group.zoneLabel) bars.push({ left: ox + offset[0] - group.zoneLabel.halfWidth - 1.5,
        right: ox + offset[0] + group.zoneLabel.halfWidth + 1.5,
        top: oy + offset[1] + labelY - 9.5,
        bottom: oy + offset[1] + labelY + 4.5 });
      let cost = Math.hypot(...offset) * 5 + penalty + (1 - scale) * 250 + (above ? 10 : 0);
      if (group.bounds && bars.some(r => r.left < group.bounds!.left || r.top < group.bounds!.top ||
        r.right > group.bounds!.right || r.bottom > group.bounds!.bottom)) cost += 100_000_000;
      for (const bar of bars) {
        let barShape: Shape | undefined;
        for (const arrow of localArrows) {
          if (arrow.bounds.right < bar.left || arrow.bounds.left > bar.right || arrow.bounds.bottom < bar.top || arrow.bounds.top > bar.bottom) continue;
          barShape ??= rectangle(bar);
          if (intersects(arrow, barShape)) cost += 1_000_000 + overlapArea(arrow.points, bar) * 100;
        }
      }
      return { offset, scale, labelY, bars, cost };
    }))).sort((a, b) => a.cost - b.cost),
  }; }).map(g => {
    const free = g.options.filter(o => o.cost < 1_000_000);
    return { ...g, options: free.length ? free : g.options, available: free.length };
  })
    .sort((a, b) => a.available - b.available || a.key.localeCompare(b.key));
  type Option = (typeof candidates)[number]["options"][number];
  let chosen = new Map<string, Option>();
  let bestLayout = chosen, bestLayoutCost = Infinity;
  let priority = new Set<string>();
  for (let attempt = 0; attempt < 8; attempt++) {
    chosen = new Map();
    const order = [...candidates].sort((a, b) =>
      Number(priority.has(b.key)) - Number(priority.has(a.key)) ||
      a.available - b.available || a.key.localeCompare(b.key));
    for (let pass = 0; pass < 5; pass++) {
      let changed = false;
      for (const group of order) {
        let best = group.options[0]!, bestCost = Infinity;
        for (const candidate of group.options) {
          if (candidate.cost >= bestCost) break;
          let cost = candidate.cost;
          for (const [key, other] of chosen) {
            if (key === group.key) continue;
            for (const bar of candidate.bars) for (const neighbor of other.bars) {
              const width = Math.min(bar.right, neighbor.right) - Math.max(bar.left, neighbor.left);
              const height = Math.min(bar.bottom, neighbor.bottom) - Math.max(bar.top, neighbor.top);
              if (width >= 0 && height >= 0) cost += 1_000_000 + width * height * 100;
            }
            if (cost >= bestCost) break;
          }
          if (cost < bestCost) { best = candidate; bestCost = cost; }
        }
        changed ||= chosen.get(group.key) !== best;
        chosen.set(group.key, best);
      }
      if (!changed) break;
    }
    let cost = [...chosen.values()].reduce((sum, c) => sum + c.cost, 0);
    const conflicts = new Set<string>();
    const entries = [...chosen];
    for (let i = 0; i < entries.length; i++) for (let j = 0; j < i; j++) {
      for (const a of entries[i][1].bars) for (const b of entries[j][1].bars) {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w >= 0 && h >= 0) {
          cost += 1_000_000 + w * h * 100;
          conflicts.add(entries[i][0]); conflicts.add(entries[j][0]);
        }
      }
    }
    if (cost < bestLayoutCost) { bestLayout = new Map(chosen); bestLayoutCost = cost; }
    if (!conflicts.size) break;
    // Resolve crowded clusters together instead of leaving a local greedy dead end.
    priority = new Set([...priority, ...conflicts]);
    if (attempt % 2 === 1) {
      const blocked = [...conflicts].sort();
      priority = new Set(blocked.filter((_, i) => i % 2 === Math.floor(attempt / 2) % 2));
    }
  }
  chosen = bestLayout;
  const result = Object.fromEntries([...chosen].map(([key, value]) => [key, { offset: value.offset, scale: value.scale, labelY: value.labelY }]));
  maximumLayoutCache.set(signature, result);
  if (maximumLayoutCache.size > 3) maximumLayoutCache.delete(maximumLayoutCache.keys().next().value!);
  return result;
}

export function placeFlowBarGroups(edges: Edge[], groups: FlowBarGroup[]): Record<string, Point> {
  return Object.fromEntries(Object.entries(placeFlowBarLayouts(edges, groups)).map(([key, value]) => [key, value.offset]));
}

/** Keep every arrow straight between its unchanged geographic anchors. */
export function placeFlowArrows<T extends Edge>(
  edges: T[], _keepouts: FlowKeepout[] = [], _mode: "europe" | "zone" = "europe",
): T[] {
  return edges.map(straightFlowEdge);
}

function straightFlowEdge<T extends Edge>(edge: T): T {
  const spine: Point[] = edge.spine.length >= 2
    ? [edge.spine[0]!, edge.spine[edge.spine.length - 1]!]
    : edge.spine;
  return { ...edge, spine, strokeWidth: Math.min(edge.strokeWidth, length(spine) / 6) };
}

export type LandFlowLink = {
  key: string; a: string; b: string; spine: [Point, Point]; forwardWidth: number; reverseWidth: number;
};
type RoutedLandFlowLink = { spine: [Point, Point]; widthScale: number };
const landRouteCache = new Map<string, Record<string, RoutedLandFlowLink>>();

/** Keep bars fixed. Move straight connector endpoints only to valid land in their own zones. */
export function routeAroundFixedBars(
  links: LandFlowLink[], keepouts: FlowKeepout[], onLand: (zone: string, point: Point) => boolean,
): Record<string, RoutedLandFlowLink> {
  const signature = JSON.stringify([links, keepouts]);
  const cached = landRouteCache.get(signature);
  if (cached) return cached;
  const obstacles = keepouts.map(rect => ({ shape: rectangle(rect), caption: rect.kind === "caption" }));
  const routes: Record<string, RoutedLandFlowLink> = {};
  const endpointCandidates = (zone: string, original: Point): Point[] => {
    const candidates: Point[] = [];
    const add = (p: Point) => {
      if (!onLand(zone, p) || keepouts.some(r => r.kind !== "caption" && p[0] >= r.left - 1 && p[0] <= r.right + 1 && p[1] >= r.top - 1 && p[1] <= r.bottom + 1)) return;
      if (candidates.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 2.5)) candidates.push(p);
    };
    add(original);
    for (const radius of [3, 6, 9, 13, 18, 25, 34]) {
      for (let angle = 0; angle < 16; angle++) add([original[0] + radius * Math.cos(angle * Math.PI / 8), original[1] + radius * Math.sin(angle * Math.PI / 8)]);
    }
    return candidates.length ? candidates : [original];
  };
  for (const link of links) {
    const [oldA, oldB] = link.spine;
    const dx = oldB[0] - oldA[0], dy = oldB[1] - oldA[1], oldLength = Math.hypot(dx, dy);
    let best: RoutedLandFlowLink = { spine: link.spine, widthScale: 1 }, bestScore = Infinity;
    const evaluate = (a: Point, b: Point, factor: number) => {
      const vx = b[0] - a[0], vy = b[1] - a[1], chord = Math.hypot(vx, vy);
      const cosine = (dx * vx + dy * vy) / (oldLength * chord || 1);
      if (chord < Math.max(5, oldLength * 0.65) || chord > oldLength * 1.5 + 8 || cosine < 0.65) return;
      let score = Math.hypot(a[0] - oldA[0], a[1] - oldA[1]) + Math.hypot(b[0] - oldB[0], b[1] - oldB[1])
        + Math.abs(chord - oldLength) * 0.4 + (1 - cosine) * 40 + (1 - factor) * 150;
      if (score >= bestScore) return;
      const spine: [Point, Point] = [a, b];
      for (const [width, path] of [[link.forwardWidth, spine], [link.reverseWidth, [b, a]]] as [number, Point[]][]) {
        if (!width) continue;
        const arrow = arrowShape(path, Math.min(Math.max(1.2, width * factor), width, chord / 6));
        for (const obstacle of obstacles) if (intersects(arrow, obstacle.shape)) {
          score += (obstacle.caption ? 100_000 : 100_000_000) + overlapArea(arrow.points, obstacle.shape.bounds) * 100;
          if (score >= bestScore) return;
        }
      }
      if (score < bestScore) { best = { spine, widthScale: factor }; bestScore = score; }
    };
    // Most existing links need no adjustment.
    if (onLand(link.a, oldA) && onLand(link.b, oldB)) evaluate(oldA, oldB, 1);
    if (bestScore > 0) {
      // Generate alternatives only when the original straight link actually
      // needs adjustment: every candidate requires an exact land-area check.
      const starts = endpointCandidates(link.a, oldA), ends = endpointCandidates(link.b, oldB);
      for (const factor of [1, 0.85, 0.7]) {
        for (const a of starts) for (const b of ends) evaluate(a, b, factor);
      }
    }
    routes[link.key] = best;
  }
  landRouteCache.set(signature, routes);
  if (landRouteCache.size > 4) landRouteCache.delete(landRouteCache.keys().next().value!);
  return routes;
}

export type FixedBarCaption = { key: string; left: number; right: number; top: number; bottom: number; halfWidth: number };

/** Labels may change sides; the centered bars themselves never move. */
export function placeFixedBarCaptions(groups: FixedBarCaption[], edges: Edge[], bars: FlowKeepout[], bounds: FlowKeepout): Record<string, Point> {
  const arrows = edges.map(straightFlowEdge).map(e => arrowShape(e.spine, e.strokeWidth));
  const candidates = groups.map(g => {
    const x = (g.left + g.right) / 2, y = (g.top + g.bottom) / 2;
    const points: Point[] = [[x, g.bottom + 12], [x, g.top - 5],
      [g.left - g.halfWidth - 3, y + 3], [g.right + g.halfWidth + 3, y + 3],
      [x - g.halfWidth / 2, g.top - 5], [x + g.halfWidth / 2, g.top - 5],
      [x - g.halfWidth / 2, g.bottom + 12], [x + g.halfWidth / 2, g.bottom + 12]];
    return { key: g.key, options: points.map((point, i) => {
      const rect = { left: point[0] - g.halfWidth, right: point[0] + g.halfWidth, top: point[1] - 8, bottom: point[1] + 3 };
      const polygon = rectangle(rect);
      let cost = i * 2;
      if (rect.left < bounds.left || rect.top < bounds.top || rect.right > bounds.right || rect.bottom > bounds.bottom) cost += 100_000_000;
      for (const arrow of arrows) if (intersects(arrow, polygon)) cost += 100_000;
      for (const bar of bars) if (intersects(rectangle(bar), polygon)) cost += 1_000_000;
      return { point, rect, cost };
    }).sort((a, b) => a.cost - b.cost) };
  }).sort((a, b) => b.options[0]!.cost - a.options[0]!.cost || a.key.localeCompare(b.key));
  const chosen = new Map<string, (typeof candidates)[number]["options"][number]>();
  for (let pass = 0; pass < 5; pass++) for (const group of candidates) {
    let best = group.options[0]!, bestCost = Infinity;
    for (const option of group.options) {
      let cost = option.cost;
      for (const [key, other] of chosen) if (key !== group.key && intersects(rectangle(option.rect), rectangle(other.rect))) cost += 1_000_000;
      if (cost < bestCost) { best = option; bestCost = cost; }
    }
    chosen.set(group.key, best);
  }
  return Object.fromEntries([...chosen].map(([key, option]) => [key, option.point]));
}
