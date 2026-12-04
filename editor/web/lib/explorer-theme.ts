/** Default stroke colors for explorer series (charts + modal palette). */
export const EXPLORER_SERIES_PALETTE = [
  "#ca8a04",
  "#15803d",
  "#0369a1",
  "#7c3aed",
  "#c026d3",
  "#dc2626",
  "#0891b2",
  "#65a30d",
] as const;

const HEX_COLOR = /^#([0-9a-f]{6})$/i;

function parseHexColor(hex: string): [number, number, number] | null {
  const m = HEX_COLOR.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseHexColor(a);
  const pb = parseHexColor(b);
  if (!pa || !pb) return a;
  return toHex(
    pa[0] + (pb[0] - pa[0]) * t,
    pa[1] + (pb[1] - pa[1]) * t,
    pa[2] + (pb[2] - pa[2]) * t,
  );
}

export function explorerColorAtIndex(i: number): string {
  return EXPLORER_SERIES_PALETTE[i % EXPLORER_SERIES_PALETTE.length]!;
}

/** Streupunkt-Deckkraft im x–y-Modus (Farbe = Y-Achse). */
export const EXPLORER_XY_SCATTER_OPACITY = 0.65;

/** Plotly-Farbskala für 3-D-Ausgleichsfläche aus der Z-Achsen-Serienfarbe. */
export function explorerSurfaceColorscale(baseHex: string, dark: boolean): [number, string][] {
  const base = parseHexColor(baseHex) ? baseHex : EXPLORER_SERIES_PALETTE[2]!;
  if (dark) {
    return [
      [0, mixHex(base, "#000000", 0.45)],
      [0.5, base],
      [1, mixHex(base, "#ffffff", 0.28)],
    ];
  }
  return [
    [0, mixHex(base, "#ffffff", 0.78)],
    [0.5, base],
    [1, mixHex(base, "#000000", 0.38)],
  ];
}
