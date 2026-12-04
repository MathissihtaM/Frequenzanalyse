export type VectorAxis = {
  id: string;
  domain: readonly [number, number];
  label?: string;
  color?: string;
  side?: "left" | "right";
  format?: (value: number) => string;
};
export type VectorChartModel = {
  clipId?: string;
  width: number;
  height: number;
  plot: { left: number; top: number; width: number; height: number };
  x: { domain: readonly [number, number]; label?: string; color?: string; format?: (value: number) => string };
  axes: readonly VectorAxis[];
  series: readonly {
    label: string;
    color: string;
    axisId?: string;
    points: readonly { x: number; y: number | null }[];
    hidden?: boolean;
    kind?: "line" | "points";
    dash?: string;
    opacity?: number;
  }[];
  background?: string;
  foreground?: string;
  gridColor?: string;
};

export function escapeSvgText(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
}

export function vectorTicks(domain: readonly [number, number], count = 5): number[] {
  const [low, high] = domain;
  if (!Number.isFinite(low) || !Number.isFinite(high) || high <= low) return [];
  const divisions = Math.max(1, Math.min(12, Math.floor(count)));
  return Array.from({ length: divisions + 1 }, (_, index) => low + (high - low) * index / divisions);
}

function coord(value: number): string { return Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : "0"; }
const fallbackFormat = (value: number) => new Intl.NumberFormat("en", { maximumSignificantDigits: 5 }).format(value);

/** Native vector paths and text only: no embedded bitmap, even when display uses Canvas/WebGL. */
export function createVectorChartSvg(model: VectorChartModel): string {
  const { width, height, plot, x, axes, series } = model;
  if (!(width > 0 && height > 0 && plot.width > 0 && plot.height > 0) || !Number.isFinite(width + height)) throw new Error("Invalid vector chart size");
  const ink = escapeSvgText(model.foreground ?? "#737373");
  const grid = escapeSvgText(model.gridColor ?? "#d4d4d4");
  const xSpan = x.domain[1] - x.domain[0] || 1;
  const px = (value: number) => plot.left + (value - x.domain[0]) / xSpan * plot.width;
  const py = (value: number, axis: VectorAxis) => plot.top + (axis.domain[1] - value) / (axis.domain[1] - axis.domain[0] || 1) * plot.height;
  const text = (value: string, atX: number, atY: number, attrs = "") => `<text x="${coord(atX)}" y="${coord(atY)}" ${attrs}>${escapeSvgText(value)}</text>`;
  const clipId = (model.clipId ?? "pm-vector-plot").replace(/[^a-zA-Z0-9_-]/g, "_");
  const chunks = [`<svg xmlns="http://www.w3.org/2000/svg" width="${coord(width)}" height="${coord(height)}" viewBox="0 0 ${coord(width)} ${coord(height)}" role="img" aria-label="${escapeSvgText(series.filter((item) => !item.hidden).map((item) => item.label).join(", "))}">`, `<rect width="100%" height="100%" fill="${escapeSvgText(model.background ?? "#ffffff")}"/>`, `<defs><clipPath id="${clipId}"><rect x="${coord(plot.left)}" y="${coord(plot.top)}" width="${coord(plot.width)}" height="${coord(plot.height)}"/></clipPath></defs>`, `<g font-family="system-ui, sans-serif" font-size="11" fill="${ink}">`];
  const xTicks = vectorTicks(x.domain, Math.max(1, Math.min(6, Math.floor(plot.width / (x.label ? 90 : 145)))));
  for (const [index, value] of xTicks.entries()) {
    const at = px(value);
    chunks.push(`<path d="M${coord(at)} ${coord(plot.top)}V${coord(plot.top + plot.height)}" fill="none" stroke="${grid}"/>`);
    chunks.push(text((x.format ?? fallbackFormat)(value), at, plot.top + plot.height + 19, `fill="${escapeSvgText(x.color ?? model.foreground ?? "#737373")}" text-anchor="${index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"}"`));
  }
  let leftCount = 0, rightCount = 0;
  axes.forEach((axis, index) => {
    const right = axis.side === "right";
    const offset = (right ? rightCount++ : leftCount++) * 56;
    const at = right ? plot.left + plot.width + offset : plot.left - offset;
    const color = escapeSvgText(axis.color ?? model.foreground ?? "#737373");
    for (const value of vectorTicks(axis.domain, Math.max(1, Math.min(5, Math.floor(plot.height / 50))))) {
      const y = py(value, axis);
      if (index === 0) chunks.push(`<path d="M${coord(plot.left)} ${coord(y)}H${coord(plot.left + plot.width)}" fill="none" stroke="${grid}"/>`);
      chunks.push(text((axis.format ?? fallbackFormat)(value), at + (right ? 8 : -8), y + 4, `fill="${color}" text-anchor="${right ? "start" : "end"}"`));
    }
    if (axis.label) {
      const labelX = at + (right ? 48 : -48), labelY = plot.top + plot.height / 2;
      chunks.push(text(axis.label, labelX, labelY, `fill="${color}" text-anchor="middle" transform="rotate(${right ? 90 : -90} ${coord(labelX)} ${coord(labelY)})"`));
    }
  });
  if (x.label) chunks.push(text(x.label, plot.left + plot.width / 2, height - 8, `fill="${escapeSvgText(x.color ?? model.foreground ?? "#737373")}" text-anchor="middle"`));
  chunks.push(`</g><g clip-path="url(#${clipId})">`);
  for (const item of series) {
    if (item.hidden) continue;
    const axis = axes.find((candidate) => candidate.id === item.axisId) ?? axes[0];
    if (!axis) continue;
    const color = escapeSvgText(item.color);
    if (item.kind === "points") {
      chunks.push(`<g fill="${color}" fill-opacity="${coord(item.opacity ?? 0.4)}" aria-label="${escapeSvgText(item.label)}">`);
      for (const point of item.points) {
        if (!Number.isFinite(point.x) || point.y == null || !Number.isFinite(point.y) || point.x < x.domain[0] || point.x > x.domain[1] || point.y < axis.domain[0] || point.y > axis.domain[1]) continue;
        chunks.push(`<circle cx="${coord(px(point.x))}" cy="${coord(py(point.y, axis))}" r="1.5"/>`);
      }
      chunks.push('</g>');
    } else {
      const commands: string[] = []; let connected = false;
      for (const point of item.points) {
        if (!Number.isFinite(point.x) || point.y == null || !Number.isFinite(point.y)) { connected = false; continue; }
        commands.push(`${connected ? "L" : "M"}${coord(px(point.x))} ${coord(py(point.y, axis))}`); connected = true;
      }
      chunks.push(`<path d="${commands.join("")}" fill="none" stroke="${color}" stroke-width="1.5"${item.dash ? ` stroke-dasharray="${escapeSvgText(item.dash)}"` : ""} aria-label="${escapeSvgText(item.label)}"/>`);
    }
  }
  chunks.push('</g></svg>');
  return chunks.join("");
}
