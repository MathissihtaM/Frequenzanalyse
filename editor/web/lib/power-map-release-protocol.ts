import type { Protocol } from "pmtiles";
import { firebaseGridArchiveReleaseId, immutableGridArchiveUrl } from "./grid-archive-url";

/** The exporter may publish this profile only after validating its native tiles. */
export type NativePowerMapRenderProfile = {
  version: 1;
  electrical: "native";
  point_symbols: "native";
  visibility: "native";
  areas: false;
  generation_unknown_power: false;
  substations_minzoom: 12 | 14;
  distribution_minzoom: 10;
};

const NATIVE_PROFILE: NativePowerMapRenderProfile = {
  version: 1, electrical: "native", point_symbols: "native", visibility: "native",
  areas: false, generation_unknown_power: false, substations_minzoom: 12, distribution_minzoom: 10,
};

/** Only validated profiles bypass compatibility, including retained zoom-12 releases. */
export function parsePowerMapRenderProfile(value: unknown): NativePowerMapRenderProfile | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const profile = value as Record<string, unknown>;
  const stationZoom = profile.substations_minzoom;
  if (!Object.hasOwn(profile, "substations_minzoom") || (stationZoom !== 12 && stationZoom !== 14)) return undefined;
  if (!Object.entries(NATIVE_PROFILE).every(([field, expected]) => field === "substations_minzoom"
    || (Object.hasOwn(profile, field) && profile[field] === expected))) return undefined;
  return { ...NATIVE_PROFILE, substations_minzoom: stationZoom };
}

type Release = { release_id: string; tile_url: string; map_render_profile?: unknown };
type TileLoader = Protocol["tilev4"];

function immutableArchive(tileUrl: string, releaseId: string): string | null {
  return immutableGridArchiveUrl(tileUrl, releaseId);
}

function requestArchive(params: Parameters<TileLoader>[0]): string | null {
  if (params.type === "json") {
    if (!params.url.startsWith("pmtiles://")) return null;
    const archive = params.url.slice("pmtiles://".length);
    if (firebaseGridArchiveReleaseId(archive)) return archive;
    if (archive !== archive.trim() || archive.includes("?") || archive.includes("#")) return null;
    try {
      const url = new URL(archive);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  if (params.type !== undefined && params.type !== "arrayBuffer") return null;
  const match = /^pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(params.url);
  if (!match) return null;
  const [z, x, y] = match.slice(2).map(Number);
  if (![z, x, y].every(Number.isSafeInteger) || z > 26 || x >= 2 ** z || y >= 2 ** z) return null;
  if (firebaseGridArchiveReleaseId(match[1])) return match[1];
  if (match[1].includes("?") || match[1].includes("#")) return null;
  try {
    const url = new URL(match[1]);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    return url.href;
  } catch { return null; }
}

/** Select by immutable archive, so old and native releases can coexist in one page. */
export function createPowerMapReleaseTileProtocol(protocol: Protocol, compatibility: TileLoader): {
  tile: TileLoader;
  registerRelease(release: Release): void;
} {
  const nativeArchives = new Set<string>();
  return {
    registerRelease(release) {
      const archive = immutableArchive(release.tile_url, release.release_id);
      if (!archive) return;
      if (parsePowerMapRenderProfile(release.map_render_profile)) nativeArchives.add(archive);
      else nativeArchives.delete(archive);
    },
    tile(params, abortController) {
      const archive = requestArchive(params);
      return archive && nativeArchives.has(archive)
        ? protocol.tilev4(params, abortController)
        : compatibility(params, abortController);
    },
  };
}
