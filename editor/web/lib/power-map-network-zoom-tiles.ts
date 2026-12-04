import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import { fromVectorTileJs, type WritableFeature } from "vt-pbf";

type TileRequest = Parameters<Protocol["tilev4"]>[0];
type TileResponse = Awaited<ReturnType<Protocol["tilev4"]>>;
type TileLoader = (params: TileRequest, abortController: AbortController) => Promise<TileResponse>;
export type PowerNetworkChildLoader = (z: number, x: number, y: number, signal: AbortSignal) => Promise<{
  data: Uint8Array | ArrayBuffer;
} | undefined>;
type ChildLines = { extent: number; version: number; features: WritableFeature[] };
type OverviewGroup = { properties: Record<string, unknown>; geometry: { x: number; y: number }[][]; seen: Set<string> };
const OVERVIEW_FIELDS = ["voltage", "voltage_v", "source_ids", "source_count", "admission_status", "entity_type", "current_type", "frequency_hz"];

const NATIVE_ZOOM = 10;
const NETWORK_LAYER = "lines_lv";
const MAX_CHILDREN = 16;
const MAX_CHILD_BYTES = 64 * 1024 * 1024;
const MAX_CACHE_BYTES = 16 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 32;

function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Tile request aborted", "AbortError");
}

function createChildReadLimiter() {
  let active = 0;
  const pending: {
    signal: AbortSignal;
    resolve(release: () => void): void;
    reject(error: Error): void;
    abort(): void;
  }[] = [];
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
    if (active < 2) {
      active++;
      return Promise.resolve(release);
    }
    return new Promise((resolve, reject) => {
      const entry = {
        signal, resolve, reject,
        abort: () => {
          const index = pending.indexOf(entry);
          if (index >= 0) pending.splice(index, 1);
          reject(new DOMException("Tile request aborted", "AbortError"));
        },
      };
      pending.push(entry);
      signal.addEventListener("abort", entry.abort, { once: true });
    });
  };
}

// Shared across viewport requests and wrapper instances, including queued reads.
const acquireChildRead = createChildReadLimiter();

function pinnedLocation(url: string): { archive: string; z: number; x: number; y: number } | null {
  const match = /^pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
  if (!match) return null;
  try {
    const archive = new URL(match[1]);
    if (!["http:", "https:"].includes(archive.protocol)
      || archive.username || archive.password || archive.search || archive.hash
      || !/\/releases\/[A-Za-z0-9_-]+\/power\.pmtiles$/.test(archive.pathname)) return null;
    const [z, x, y] = match.slice(2).map(Number);
    if (![z, x, y].every(Number.isSafeInteger) || (z !== 8 && z !== 9)
      || x >= 2 ** z || y >= 2 ** z) return null;
    return { archive: match[1], z, x, y };
  } catch {
    return null;
  }
}

function bytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  return value instanceof ArrayBuffer ? new Uint8Array(value) : null;
}

// VectorTile omits empty layers, but even an empty native layer takes precedence.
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

function overviewProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const selected: Record<string, unknown> = { network_overview: true };
  for (const field of OVERVIEW_FIELDS) {
    if (Object.hasOwn(properties, field)) selected[field] = properties[field];
  }
  return selected;
}

function extractChildLines(data: Uint8Array, signal: AbortSignal, overview = false): ChildLines {
  if (data.byteLength > MAX_CHILD_BYTES) throw new Error("Power network zoom bridge exceeds its 64 MiB child-data limit");
  const layer = new VectorTile(new Pbf(data)).layers[NETWORK_LAYER];
  if (!layer) return { extent: 1, version: 2, features: [] };
  if (!Number.isSafeInteger(layer.extent) || layer.extent <= 0 || layer.extent > 65536) {
    throw new Error("Power network child tile has an invalid coordinate extent");
  }
  const features: WritableFeature[] = [];
  const groups = new Map<string, { properties: Record<string, unknown>; geometry: { x: number; y: number }[][] }>();
  for (let index = 0; index < layer.length; index++) {
    if (index % 1024 === 0) checkAbort(signal);
    const feature = layer.feature(index);
    if (feature.type !== 2) continue;
    // Copy geometry now: neither feature nor its backing Pbf/whole tile survives.
    const geometry = feature.loadGeometry().map((line) => line.map(({ x, y }) => ({ x, y })));
    if (overview) {
      const properties = overviewProperties(feature.properties);
      const key = JSON.stringify(properties);
      let group = groups.get(key);
      if (!group) {
        group = { properties, geometry: [] };
        groups.set(key, group);
        features.push({ type: 2, properties, loadGeometry: () => group!.geometry });
      }
      for (const line of geometry) group.geometry.push(line);
    } else {
      features.push({ id: feature.id, type: feature.type, properties: feature.properties, loadGeometry: () => geometry });
    }
  }
  return { extent: layer.extent, version: layer.version ?? 2, features };
}

function appendOverviewLines(groups: Map<string, OverviewGroup>, child: ChildLines, dx: number, dy: number, factor: number, signal: AbortSignal): void {
  for (const feature of child.features) {
    const properties = overviewProperties(feature.properties);
    const key = JSON.stringify(properties);
    let group = groups.get(key);
    if (!group) {
      group = { properties, geometry: [], seen: new Set() };
      groups.set(key, group);
    }
    let index = 0;
    for (const nativeLine of feature.loadGeometry()) {
      if (index++ % 1024 === 0) checkAbort(signal);
      const line: { x: number; y: number }[] = [];
      for (const point of nativeLine) {
        const x = Math.round((point.x / child.extent + dx) * 4096 / factor);
        const y = Math.round((point.y / child.extent + dy) * 4096 / factor);
        const previous = line[line.length - 1];
        if (!previous || previous.x !== x || previous.y !== y) line.push({ x, y });
      }
      if (line.length < 2) continue;
      const coordinates = line.map(({ x, y }) => `${x},${y}`);
      const forward = coordinates.join(";"), reverse = coordinates.reverse().join(";");
      const fragment = forward < reverse ? forward : reverse;
      if (group.seen.has(fragment)) continue;
      group.seen.add(fragment);
      group.geometry.push(line);
    }
  }
}

function encodeLines(lines: ChildLines): Uint8Array {
  if (!lines.features.length) return new Uint8Array();
  return fromVectorTileJs({ layers: { [NETWORK_LAYER]: {
    name: NETWORK_LAYER, version: lines.version, extent: lines.extent, length: lines.features.length,
    feature: (index) => lines.features[index],
  } } });
}

/** Make native distribution-network lines available at zoom 8/9 for this pinned archive. */
export function createPowerMapNetworkTileProtocol(protocol: Protocol, loadBase: TileLoader, { readChild, overview = false }: {
  readChild?: PowerNetworkChildLoader;
  overview?: boolean;
} = {}): TileLoader {
  // A single LRU budgets both additions and reusable lines-only child chunks.
  const additions = new Map<string, Uint8Array>();
  let cachedBytes = 0;
  const remember = (key: string, data: Uint8Array) => {
    if (data.byteLength > MAX_CACHE_BYTES) return;
    const previous = additions.get(key);
    if (previous !== undefined) cachedBytes -= previous.byteLength;
    additions.delete(key);
    additions.set(key, data);
    cachedBytes += data.byteLength;
    while (additions.size > MAX_CACHE_ENTRIES || cachedBytes > MAX_CACHE_BYTES) {
      const oldest = additions.keys().next().value;
      if (oldest === undefined) break;
      cachedBytes -= additions.get(oldest)!.byteLength;
      additions.delete(oldest);
    }
  };

  return async (params, abortController) => {
    const base = await loadBase(params, abortController);
    const location = params.type === "json" ? null : pinnedLocation(params.url);
    if (!location) return base;
    const { signal } = abortController;
    checkAbort(signal);
    const baseBytes = bytes(base.data);
    if (!baseBytes || hasLayer(baseBytes, NETWORK_LAYER)) return base;

    const extraKey = `parent:${params.url}`;
    let extra = additions.get(extraKey);
    if (extra !== undefined) {
      additions.delete(extraKey);
      additions.set(extraKey, extra);
    } else {
      const archive = readChild ? undefined : protocol.get(location.archive);
      if (!readChild && !archive) throw new Error("Pinned power archive is missing from the PMTiles protocol cache");
      const loadChild: PowerNetworkChildLoader = readChild ?? ((z, x, y, childSignal) => archive!.getZxy(z, x, y, childSignal));
      const factor = 2 ** (NATIVE_ZOOM - location.z);
      if (factor * factor > MAX_CHILDREN) throw new Error("Power network zoom bridge exceeds its child-tile limit");

      // Cancel remaining queued/active siblings on abort or a read/size failure.
      const childrenController = new AbortController();
      const abortChildren = () => childrenController.abort();
      signal.addEventListener("abort", abortChildren, { once: true });
      let childFailure: unknown;
      const overviewGroups = new Map<string, OverviewGroup>();
      const children: ({ dx: number; dy: number } & ChildLines)[] = [];
      try {
        checkAbort(signal);
        const loadChildAt = async (index: number) => {
          const dx = index % factor, dy = Math.floor(index / factor);
          const childSignal = childrenController.signal;
          const childX = location.x * factor + dx, childY = location.y * factor + dy;
          const childKey = `child:${location.archive}/${NATIVE_ZOOM}/${childX}/${childY}`;
          const finish = (extracted: ChildLines) => {
            if (!overview) return { dx, dy, ...extracted };
            appendOverviewLines(overviewGroups, extracted, dx, dy, factor, childSignal);
            // Keep only the compact parent geometry, not sixteen native child graphs.
            return { dx, dy, extent: extracted.extent, version: extracted.version, features: [] };
          };
          const cached = additions.get(childKey);
          if (cached !== undefined) {
            additions.delete(childKey);
            additions.set(childKey, cached);
            checkAbort(childSignal);
            return finish(extractChildLines(cached, childSignal, overview));
          }
          const release = await acquireChildRead(childSignal);
          try {
            checkAbort(childSignal);
            // A different parent may have populated this child while we queued.
            const queuedCached = additions.get(childKey);
            if (queuedCached !== undefined) {
              additions.delete(childKey);
              additions.set(childKey, queuedCached);
              return finish(extractChildLines(queuedCached, childSignal, overview));
            }
            const result = await loadChild(NATIVE_ZOOM, childX, childY, childSignal);
            checkAbort(childSignal);
            const extracted = result ? extractChildLines(bytes(result.data)!, childSignal, overview)
              : { extent: 1, version: 2, features: [] };
            const selected = encodeLines(extracted);
            if (selected.byteLength > MAX_CACHE_BYTES) throw new Error("Power network child lines exceed the 16 MiB output limit");
            remember(childKey, selected);
            return finish(extracted);
          } catch (error) {
            if (childFailure === undefined) childFailure = error;
            abortChildren();
            throw error;
          } finally {
            release();
          }
        };
        let next = 0;
        const worker = async () => {
          while (next < factor * factor) {
            const index = next++;
            children[index] = await loadChildAt(index);
          }
        };
        // Only two jobs per parent ever wait for the shared two-reader semaphore.
        await Promise.all([worker(), worker()]);
      } catch (error) {
        abortChildren();
        // Aborting queued siblings must not hide the original size/read failure.
        throw childFailure ?? error;
      } finally {
        signal.removeEventListener("abort", abortChildren);
      }
      checkAbort(signal);
      const layerChildren = children.filter((child) => child.features.length > 0);
      const extent = Math.max(1, ...layerChildren.map((child) => child.extent));
      if (!Number.isSafeInteger(extent) || extent > 65536
        || layerChildren.some((child) => extent % child.extent !== 0)) {
        throw new Error("Power network child tiles have incompatible coordinate extents");
      }

      const features: WritableFeature[] = [];
      if (overview) {
        for (const group of overviewGroups.values()) {
          if (group.geometry.length) features.push({ type: 2, properties: group.properties, loadGeometry: () => group.geometry });
        }
      }
      const fragments = new Set<string>();
      for (const child of layerChildren) {
        const { dx, dy } = child;
        const scale = extent / child.extent;
        for (let index = 0; index < child.features.length; index++) {
          if (index % 1024 === 0) checkAbort(signal);
          const feature = child.features[index];
          const geometry = feature.loadGeometry().map((line) => line.map((point) => ({
            x: point.x * scale + dx * extent,
            y: point.y * scale + dy * extent,
          })));
          const canonicalId = feature.properties.canonical_id;
          if (typeof canonicalId === "string" && canonicalId.length > 0) {
            // Clipped pieces of one line usually differ: keep them all. Only an
            // identical buffered boundary fragment with identical data is redundant.
            const key = JSON.stringify([canonicalId, feature.id, feature.properties, geometry]);
            if (fragments.has(key)) continue;
            fragments.add(key);
          }
          features.push({ id: feature.id, type: feature.type, properties: feature.properties, loadGeometry: () => geometry });
        }
      }
      extra = features.length ? fromVectorTileJs({ layers: { [NETWORK_LAYER]: {
        name: NETWORK_LAYER, version: 2, extent: overview ? 4096 : extent * factor, length: features.length,
        feature: (index) => features[index],
      } } }) : new Uint8Array();
      if (extra.byteLength > MAX_CACHE_BYTES) throw new Error("Power network zoom bridge exceeds its 16 MiB output limit");
      checkAbort(signal);
      remember(extraKey, extra);
    }

    checkAbort(signal);
    if (extra.byteLength === 0) return base;
    const data = new Uint8Array(baseBytes.byteLength + extra.byteLength);
    data.set(baseBytes);
    data.set(extra, baseBytes.byteLength);
    return { ...base, data };
  };
}
