import type { Feature } from "geojson";

import {
  resolveFlowLink,
  svgRound,
  type FlowLinkGeometry,
} from "@/figures/border-flow-geometry";
import layoutFile from "@/figures/data/border-flow-arrow-layout.json";
import type { SyncZoneCode } from "@/lib/zone-labels";

export type LonLat = [number, number];

export type BorderFlowArrowOverride = {
  /** Anchor near the lexicographically first zone in the pair key. */
  tailLonLat: LonLat;
  /** Anchor near the lexicographically second zone in the pair key. */
  tipLonLat: LonLat;
};

export type BorderFlowArrowLayoutFile = {
  version: number;
  overrides: Record<string, BorderFlowArrowOverride>;
};

export const BORDER_FLOW_ARROW_LAYOUT_PATH = "web/figures/data/border-flow-arrow-layout.json";

export function pairKey(a: SyncZoneCode, b: SyncZoneCode): string {
  return [a, b].sort().join("|");
}

export function parsePairKey(key: string): [SyncZoneCode, SyncZoneCode] | null {
  const parts = key.split("|");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return [parts[0] as SyncZoneCode, parts[1] as SyncZoneCode];
}

export function loadBorderFlowArrowLayout(): BorderFlowArrowLayoutFile {
  const raw = layoutFile as unknown as BorderFlowArrowLayoutFile;
  return {
    version: raw.version ?? 1,
    overrides: raw.overrides ?? {},
  };
}

function roundPx(p: [number, number]): [number, number] {
  return [svgRound(p[0]), svgRound(p[1])];
}

function projectionInvert(
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  px: [number, number],
): LonLat | null {
  const inv = (projection as { invert?: (xy: [number, number]) => [number, number] | null })
    .invert;
  if (!inv) return null;
  const ll = inv(px);
  if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return null;
  return [ll[0], ll[1]];
}

export function projectionInvertPxToLonLat(
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  px: [number, number],
): LonLat | null {
  return projectionInvert(projection, px);
}

function projectLonLat(
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  lonLat: LonLat,
): [number, number] | null {
  const px = projection(lonLat);
  if (!px || !Number.isFinite(px[0]) || !Number.isFinite(px[1])) return null;
  return px;
}

/** Orient override tail/tip for a directed flow from `fromZone` to `toZone`. */
export function directedOverrideLonLat(
  fromZone: SyncZoneCode,
  toZone: SyncZoneCode,
  override: BorderFlowArrowOverride,
): { tailLonLat: LonLat; tipLonLat: LonLat } {
  const [zoneA, zoneB] = parsePairKey(pairKey(fromZone, toZone))!;
  if (fromZone === zoneA) {
    return { tailLonLat: override.tailLonLat, tipLonLat: override.tipLonLat };
  }
  return { tailLonLat: override.tipLonLat, tipLonLat: override.tailLonLat };
}

export function flowLinkFromOverride(
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  tailLonLat: LonLat,
  tipLonLat: LonLat,
  chordPxHint = 0,
): FlowLinkGeometry | null {
  const tailRaw = projectLonLat(projection, tailLonLat);
  const tipRaw = projectLonLat(projection, tipLonLat);
  if (!tailRaw || !tipRaw) return null;
  const tailPx = roundPx(tailRaw);
  const tipPx = roundPx(tipRaw);
  const chordPx =
    chordPxHint > 0 ? chordPxHint : Math.hypot(tipPx[0] - tailPx[0], tipPx[1] - tailPx[1]);
  return {
    kind: "border",
    tailPx,
    tipPx,
    spinePx: [tailPx, tipPx],
    chordPx,
  };
}

export function resolveFlowLinkWithOverride(
  featFrom: Feature,
  featTo: Feature,
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  pxFrom: [number, number],
  pxTo: [number, number],
  fromZone: SyncZoneCode,
  toZone: SyncZoneCode,
  override?: BorderFlowArrowOverride | null,
): FlowLinkGeometry | null {
  if (override) {
    const directed = directedOverrideLonLat(fromZone, toZone, override);
    const chordPx = Math.hypot(pxTo[0] - pxFrom[0], pxTo[1] - pxFrom[1]);
    return flowLinkFromOverride(projection, directed.tailLonLat, directed.tipLonLat, chordPx);
  }
  return resolveFlowLink(featFrom, featTo, projection, pxFrom, pxTo);
}

/** Build override from auto placement (canonical: zoneA → zoneB sorted). */
export function overrideFromAutoLink(
  zoneA: SyncZoneCode,
  zoneB: SyncZoneCode,
  featA: Feature,
  featB: Feature,
  projection: (ll: [number, number]) => [number, number] | null | undefined,
  pxA: [number, number],
  pxB: [number, number],
): BorderFlowArrowOverride | null {
  const link = resolveFlowLink(featA, featB, projection, pxA, pxB);
  if (!link) return null;
  const tailLonLat = projectionInvert(projection, link.tailPx);
  const tipLonLat = projectionInvert(projection, link.tipPx);
  if (!tailLonLat || !tipLonLat) return null;
  return { tailLonLat, tipLonLat };
}

export function serializeBorderFlowArrowLayout(
  overrides: Record<string, BorderFlowArrowOverride>,
): string {
  const sortedKeys = Object.keys(overrides).sort();
  const sortedOverrides: Record<string, BorderFlowArrowOverride> = {};
  for (const key of sortedKeys) {
    const o = overrides[key];
    if (!o) continue;
    sortedOverrides[key] = {
      tailLonLat: [svgRound(o.tailLonLat[0], 5), svgRound(o.tailLonLat[1], 5)],
      tipLonLat: [svgRound(o.tipLonLat[0], 5), svgRound(o.tipLonLat[1], 5)],
    };
  }
  return `${JSON.stringify({ version: 1, overrides: sortedOverrides }, null, 2)}\n`;
}

export function downloadBorderFlowArrowLayout(
  overrides: Record<string, BorderFlowArrowOverride>,
  filename = "border-flow-arrow-layout.json",
): void {
  const blob = new Blob([serializeBorderFlowArrowLayout(overrides)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
