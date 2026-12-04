import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";
import { normalizePowerPointSymbolTile } from "./power-map-point-symbol-tiles";

type TileRequest = Parameters<Protocol["tilev4"]>[0];
type TileResponse = Awaited<ReturnType<Protocol["tilev4"]>>;
const GAPS: Record<number, { layer: string; minimumPower: number }> = {
  4: { layer: "plants", minimumPower: 100000 },
  9: { layer: "gen_small", minimumPower: 500 },
};

function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Tile request aborted", "AbortError");
}

/** A shared limit avoids four extra simultaneous reads for every viewport tile. */
function createChildReadLimiter() {
  let active = 0;
  const pending: { signal: AbortSignal; resolve(release: () => void): void; reject(error: Error): void; abort(): void }[] = [];
  const release = () => {
    active--;
    const next = pending.shift();
    if (next) {
      next.signal.removeEventListener("abort", next.abort);
      active++;
      next.resolve(release);
    }
  };
  return (signal: AbortSignal): Promise<() => void> => {
    checkAbort(signal);
    if (active < 2) { active++; return Promise.resolve(release); }
    return new Promise((resolve, reject) => {
      const entry = { signal, resolve, reject, abort: () => {
        const index = pending.indexOf(entry);
        if (index >= 0) pending.splice(index, 1);
        reject(new DOMException("Tile request aborted", "AbortError"));
      } };
      pending.push(entry);
      signal.addEventListener("abort", entry.abort, { once: true });
    });
  };
}

function pinnedArchive(url: string): { archive: string; z: number; x: number; y: number } | null {
  const match = /^pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
  if (!match) return null;
  try {
    const archive = new URL(match[1]);
    if (!["http:", "https:"].includes(archive.protocol) || archive.username || archive.password || archive.search || archive.hash
      || !/\/releases\/[A-Za-z0-9_-]+\/power\.pmtiles$/.test(archive.pathname)) return null;
    const [z, x, y] = match.slice(2).map(Number);
    if (!Number.isSafeInteger(z) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)
      || z < 0 || z > 26 || x >= 2 ** z || y >= 2 ** z) return null;
    return { archive: match[1], z, x, y };
  } catch {
    return null;
  }
}

function bytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  return value instanceof ArrayBuffer ? new Uint8Array(value) : null;
}

function hasLayer(data: Uint8Array, name: string): boolean {
  let present = false;
  const tile = new Pbf(data);
  tile.readFields((tag) => {
    if (tag !== 3) return;
    const layer = new Pbf(tile.readBytes());
    layer.readFields((field) => {
      if (field === 1 && layer.readString() === name) present = true;
    });
  });
  return present;
}

/** Fill native zoom gaps; optionally reduce multipart areas to a single map symbol. */
export function createPowerMapTileProtocol(protocol: Protocol, { pointSymbols = false }: { pointSymbols?: boolean } = {}): (params: TileRequest, abortController: AbortController) => Promise<TileResponse> {
  const acquire = createChildReadLimiter();
  // MapLibre caches loaded tiles; this small additional LRU also survives style reloads.
  const additions = new Map<string, Uint8Array>();
  let cachedBytes = 0;
  const cache = (key: string, data: Uint8Array) => {
    if (data.byteLength > 16 * 1024 * 1024) return;
    const previous = additions.get(key);
    if (previous) cachedBytes -= previous.byteLength;
    additions.delete(key);
    additions.set(key, data);
    cachedBytes += data.byteLength;
    while (additions.size > 32 || cachedBytes > 16 * 1024 * 1024) {
      const oldest = additions.keys().next().value;
      if (oldest === undefined) break;
      cachedBytes -= additions.get(oldest)!.byteLength;
      additions.delete(oldest);
    }
  };
  const withZoomGaps = async (params: TileRequest, abortController: AbortController): Promise<TileResponse> => {
    const location = params.type === "json" ? null : pinnedArchive(params.url);
    const gap = location ? GAPS[location.z] : undefined;
    const base = await protocol.tilev4(params, abortController);
    if (!location || !gap) return base;
    const { signal } = abortController;
    checkAbort(signal);
    const baseBytes = bytes(base.data);
    if (!baseBytes || hasLayer(baseBytes, gap.layer)) return base;
    let extra = additions.get(params.url);
    if (extra !== undefined) {
      additions.delete(params.url);
      additions.set(params.url, extra);
    } else {
      const archive = protocol.get(location.archive);
      if (!archive) throw new Error("Pinned power archive is missing from the PMTiles protocol cache");
      const children = await Promise.all([0, 1, 2, 3].map(async (index) => {
        const dx = index % 2, dy = Math.floor(index / 2);
        const release = await acquire(signal);
        try {
          checkAbort(signal);
          const result = await archive.getZxy(location.z + 1, location.x * 2 + dx, location.y * 2 + dy, signal);
          checkAbort(signal);
          return { dx, dy, layer: result ? new VectorTile(new Pbf(result.data)).layers[gap.layer] : undefined };
        } finally {
          release();
        }
      }));
      checkAbort(signal);
      const layerChildren = children.filter((child) => child.layer !== undefined);
      const extent = Math.max(1, ...layerChildren.map((child) => child.layer!.extent));
      if (!Number.isSafeInteger(extent) || extent > 65536 || layerChildren.some((child) => extent % child.layer!.extent !== 0)) {
        throw new Error("Power child tiles have incompatible coordinate extents");
      }
      const features: WritableFeature[] = [];
      const points = new Set<string>();
      for (const { dx, dy, layer } of layerChildren) {
        if (!layer) continue;
        const scale = extent / layer.extent;
        for (let index = 0; index < layer.length; index++) {
          const feature = layer.feature(index), power = feature.properties.power;
          if (typeof power !== "number" || !Number.isFinite(power) || power < gap.minimumPower) continue;
          const geometry = feature.loadGeometry().map((ring) => ring.map((point) => ({
            x: point.x * scale + dx * extent, y: point.y * scale + dy * extent,
          })));
          if (feature.type === 1 && typeof feature.properties.canonical_id === "string" && feature.properties.canonical_id.length > 0) {
            const key = JSON.stringify([feature.properties.canonical_id, geometry]);
            if (points.has(key)) continue;
            points.add(key);
          }
          // Polygon fragments share an ID across tile edges; retain every fragment.
          features.push({ id: feature.id, type: feature.type, properties: feature.properties, loadGeometry: () => geometry });
        }
      }
      extra = features.length ? fromVectorTileJs({ layers: { [gap.layer]: {
        name: gap.layer, version: 2, extent: extent * 2, length: features.length,
        feature: (index) => features[index],
      } } }) : new Uint8Array();
      cache(params.url, extra);
    }
    checkAbort(signal);
    if (!extra.byteLength) return base;
    const data = new Uint8Array(baseBytes.byteLength + extra.byteLength);
    data.set(baseBytes);
    data.set(extra, baseBytes.byteLength);
    return { ...base, data };
  };
  if (!pointSymbols) return withZoomGaps;
  const symbols = new Map<string, Uint8Array>();
  let symbolBytes = 0;
  return async (params, abortController) => {
    const result = await withZoomGaps(params, abortController);
    if (params.type === "json" || !pinnedArchive(params.url)) return result;
    checkAbort(abortController.signal);
    const original = bytes(result.data);
    if (!original) return result;
    let normalized = symbols.get(params.url);
    if (normalized) {
      symbols.delete(params.url);
      symbols.set(params.url, normalized);
    } else {
      normalized = normalizePowerPointSymbolTile(original);
      if (normalized !== original && normalized.byteLength <= 16 * 1024 * 1024) {
        symbols.set(params.url, normalized);
        symbolBytes += normalized.byteLength;
        while (symbols.size > 32 || symbolBytes > 16 * 1024 * 1024) {
          const oldest = symbols.keys().next().value;
          if (oldest === undefined) break;
          symbolBytes -= symbols.get(oldest)!.byteLength;
          symbols.delete(oldest);
        }
      }
    }
    checkAbort(abortController.signal);
    // MapLibre transfers this buffer to its worker, detaching it on the main
    // thread. The render cache must retain its own, nontransferred buffer.
    return normalized === original ? result : { ...result, data: normalized.slice() };
  };
}
