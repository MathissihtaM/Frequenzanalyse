/** Colour scales without UI copy (shared by thematic maps and the border-flow choropleth). */
export const PALETTES: Record<string, string[]> = {
  viridis: ["#440154", "#31688e", "#35b779", "#fde725"],
  ylorrd: ["#ffffb2", "#fecc5c", "#fd8d3c", "#f03b20", "#bd0026"],
  blues: ["#deebf7", "#9ecae1", "#4292c6", "#084594"],
  greens: ["#edf8e9", "#bae4b3", "#74c476", "#238b45"],
};

function parseHex(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function interpolateHexColor(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return `#${[r, g, bl].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export function colorsFromPaletteForCount(paletteId: string, count: number): string[] {
  const palette = PALETTES[paletteId] ?? PALETTES.viridis!;
  if (count <= 1) return [palette[0]!];
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1);
    const idx = t * (palette.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.min(palette.length - 1, lo + 1);
    const frac = idx - lo;
    return interpolateHexColor(palette[lo]!, palette[hi]!, frac);
  });
}
