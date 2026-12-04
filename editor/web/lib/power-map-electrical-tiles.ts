import { VectorTileLayer } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Protocol } from "pmtiles";
import overrides from "./map-network-overrides.json";

type TileLoader = Protocol["tilev4"];
type TileResponse = Awaited<ReturnType<TileLoader>>;
export type PowerElectricalTileOptions = {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  waitForRetry?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
};

type Electrical = { voltage_v: number; current_type?: string; frequency_hz?: number; frequency_values_hz?: string };
type Field = { number: number; wire: number; payload?: Uint8Array; start: number; end: number };
type Job = { promise: Promise<Map<string, Electrical | null>>; controller: AbortController; users: Set<object>; done: boolean };
const HIGH_VOLTAGE_LAYERS = new Set(["lines_hvdc", "lines_hv_plus", "lines_hv", "lines_mv_high", "lines_mv"]);
const CID = /^g_[0-9a-f]{24}$/;
const TECHNICAL = ["voltage_v", "current_type", "frequency_hz", "frequency_values_hz"] as const;
const RELEASE_ID = overrides.release_id;
const INPUT_LIMIT = 64 * 1024 * 1024;
const GROWTH_LIMIT = 16 * 1024 * 1024;

function aborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Electrical tile request aborted", "AbortError");
}

function childReadLimiter() {
  let active = 0;
  const queue: { signal: AbortSignal; resolve(release: () => void): void; reject(error: Error): void; abort(): void }[] = [];
  const release = () => {
    active--;
    const next = queue.shift();
    if (next) { next.signal.removeEventListener("abort", next.abort); active++; next.resolve(release); }
  };
  return (signal: AbortSignal): Promise<() => void> => {
    aborted(signal);
    if (active < 2) { active++; return Promise.resolve(release); }
    return new Promise((resolve, reject) => {
      const entry = { signal, resolve, reject, abort: () => {
        const index = queue.indexOf(entry);
        if (index >= 0) queue.splice(index, 1);
        reject(new DOMException("Electrical tile request aborted", "AbortError"));
      } };
      queue.push(entry);
      signal.addEventListener("abort", entry.abort, { once: true });
    });
  };
}
const acquire = childReadLimiter();

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  aborted(signal);
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException("Electrical tile request aborted", "AbortError")); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

function location(url: string): URL | null {
  const match = /^pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
  if (!match || match[1].includes("?") || match[1].includes("#") || match[1] !== match[1].trim()) return null;
  try {
    const archive = new URL(match[1]);
    const [z, x, y] = match.slice(2).map(Number);
    if (!["http:", "https:"].includes(archive.protocol) || archive.username || archive.password
      || archive.pathname !== `/releases/${RELEASE_ID}/power.pmtiles`
      || ![z, x, y].every(Number.isSafeInteger) || z > 26 || x >= 2 ** z || y >= 2 ** z) return null;
    return archive;
  } catch { return null; }
}

function bytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  return value instanceof ArrayBuffer ? new Uint8Array(value) : null;
}

function frame(number: number, data: Uint8Array): Uint8Array {
  const writer = new Pbf(); writer.writeBytesField(number, data); return writer.finish();
}

function concatenate(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.byteLength; }
  return out;
}

function fields(data: Uint8Array, visit: (field: Field) => void): void {
  const reader = new Pbf(data);
  while (reader.pos < reader.length) {
    const start = reader.pos, tag = reader.readVarint(), wire = tag & 7;
    const payload = wire === 2 ? reader.readBytes() : undefined;
    if (wire !== 2) reader.skip(tag);
    visit({ number: tag >>> 3, wire, payload, start, end: reader.pos });
  }
}

function splice(data: Uint8Array, replace: (field: Field) => Uint8Array | undefined): Uint8Array {
  const parts: Uint8Array[] = [];
  let untouched = 0;
  fields(data, (field) => {
    const replacement = replace(field);
    if (replacement === undefined) return;
    parts.push(data.subarray(untouched, field.start), replacement);
    untouched = field.end;
  });
  if (!parts.length) return data;
  parts.push(data.subarray(untouched));
  return concatenate(parts);
}

function nameOf(data: Uint8Array): string {
  const reader = new Pbf(data); let name = "";
  reader.readFields((field) => { if (field === 1) name = reader.readString(); });
  return name;
}

function candidate(feature: { type: number; properties: Record<string, unknown> }): string | null {
  const props = feature.properties, cid = props.canonical_id;
  const voltage = Number(props.voltage ?? props.voltage_v);
  if (feature.type !== 2 || typeof cid !== "string" || !CID.test(cid)
    || !Number.isFinite(voltage) || voltage < 50000
    || (Object.hasOwn(props, "current_type") && Object.hasOwn(props, "frequency_hz"))) return null;
  // A mixed route deliberately has no scalar Hz in future exports.
  if (props.current_type === "mixed" && Object.hasOwn(props, "frequency_values_hz")) return null;
  return cid;
}

function validateEntry(value: unknown): Electrical | null {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid electrical entry");
  const entry = value as Record<string, unknown>;
  if (typeof entry.voltage_v !== "number" || !Number.isFinite(entry.voltage_v) || entry.voltage_v < 50000) {
    throw new Error("Invalid electrical voltage");
  }
  if (entry.current_type !== undefined && (typeof entry.current_type !== "string"
    || !["ac", "dc", "mixed", "unknown"].includes(entry.current_type))) throw new Error("Invalid electrical current type");
  const scalar = entry.frequency_hz;
  if (scalar !== undefined && (typeof scalar !== "number" || !Number.isFinite(scalar) || scalar < 0)) throw new Error("Invalid electrical frequency");
  let frequencies: number[] = [];
  if (entry.frequency_values_hz !== undefined) {
    if (typeof entry.frequency_values_hz !== "string" || entry.frequency_values_hz.length > 2048) throw new Error("Invalid electrical frequency list");
    let parsed: unknown;
    try { parsed = JSON.parse(entry.frequency_values_hz); }
    catch { throw new Error("Invalid electrical frequency list JSON"); }
    if (!Array.isArray(parsed) || !parsed.length || parsed.length > 64
      || parsed.some((item) => typeof item !== "number" || !Number.isFinite(item) || item < 0)) throw new Error("Invalid electrical frequency list");
    frequencies = parsed;
  }
  if ((entry.current_type === "dc" && (typeof scalar === "number" && scalar > 0 || frequencies.some((hz) => hz > 0)))
    || (entry.current_type === "ac" && (scalar === 0 || frequencies.includes(0)))
    || (entry.current_type === "mixed" && scalar !== undefined)
    || (scalar !== undefined && frequencies.some((hz) => hz !== scalar))) throw new Error("Conflicting electrical frequency evidence");
  const result: Electrical = { voltage_v: entry.voltage_v };
  if (entry.current_type !== undefined) result.current_type = entry.current_type as string;
  if (scalar !== undefined) result.frequency_hz = scalar as number;
  if (entry.frequency_values_hz !== undefined) result.frequency_values_hz = entry.frequency_values_hz as string;
  return result;
}

function compatible(props: Record<string, unknown>, entry: Electrical): boolean {
  const current = typeof props.current_type === "string" ? props.current_type.toLowerCase() : undefined;
  if (current && ["ac", "dc", "mixed"].includes(current) && entry.current_type
    && entry.current_type !== "unknown" && current !== entry.current_type) return false;
  const nativeHz = props.frequency_hz;
  if (typeof nativeHz === "number") {
    if (entry.frequency_hz !== undefined && nativeHz !== entry.frequency_hz) return false;
    if (entry.current_type === "mixed" || entry.current_type === "dc" && nativeHz > 0
      || entry.current_type === "ac" && nativeHz === 0) return false;
  }
  if (typeof props.frequency === "string") {
    const tokens = props.frequency.split(";").map((token) => /^\s*(\d+(?:\.\d*)?|\.\d+)\s*(?:Hz)?\s*$/i.exec(token));
    if (tokens.every(Boolean)) {
      const values = tokens.map((token) => Number(token![1]));
      if (entry.current_type === "dc" && values.some((hz) => hz > 0)
        || entry.current_type === "ac" && values.includes(0)
        || entry.frequency_hz !== undefined && values.some((hz) => hz !== entry.frequency_hz)) return false;
    }
  }
  if (Object.hasOwn(props, "frequency_values_hz")) {
    let values: unknown = props.frequency_values_hz;
    if (typeof values === "string") {
      try { values = JSON.parse(values); }
      catch { return false; }
    }
    if (!Array.isArray(values) || !values.length || values.length > 64
      || values.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0)) return false;
    if (entry.current_type === "dc" && values.some((hz) => hz > 0)
      || entry.current_type === "ac" && values.includes(0)
      || entry.frequency_hz !== undefined && values.some((hz) => hz !== entry.frequency_hz)) return false;
    if (entry.frequency_values_hz !== undefined) {
      const supplied = new Set<number>(JSON.parse(entry.frequency_values_hz));
      const native = new Set<number>(values);
      if (supplied.size !== native.size || [...native].some((hz) => !supplied.has(hz))) return false;
    }
  }
  return true;
}

function patchTile(data: Uint8Array, evidence: Map<string, Electrical | null>, signal: AbortSignal): Uint8Array {
  let growth = 0;
  const account = (size: number) => { growth += size; if (growth > GROWTH_LIMIT) throw new Error("Electrical tile exceeds its 16 MiB additional-data limit"); };
  return splice(data, (tileField) => {
    if (tileField.number !== 3 || tileField.wire !== 2 || !tileField.payload || !HIGH_VOLTAGE_LAYERS.has(nameOf(tileField.payload))) return;
    const original = tileField.payload;
    const layer = new VectorTileLayer(new Pbf(original));
    const keyIndexes = new Map<string, number>();
    let keyCount = 0, valueCount = 0;
    fields(original, (field) => {
      if (field.number === 3 && field.wire === 2 && field.payload) {
        keyIndexes.set(new TextDecoder().decode(field.payload), keyCount++);
      } else if (field.number === 4 && field.wire === 2) valueCount++;
    });
    const dictionary: Uint8Array[] = [], newValues = new Map<string, number>();
    let index = 0;
    const patched = splice(original, (field) => {
      if (field.number !== 2 || field.wire !== 2 || !field.payload) return;
      if (index % 1024 === 0) aborted(signal);
      const feature = layer.feature(index++), cid = candidate(feature);
      const entry = cid ? evidence.get(cid) : undefined;
      if (!entry || !compatible(feature.properties, entry)) return;
      const tags = new Pbf();
      for (const name of TECHNICAL) {
        const value = entry[name];
        if (value === undefined || Object.hasOwn(feature.properties, name)) continue;
        let key = keyIndexes.get(name);
        if (key === undefined) {
          key = keyCount++; keyIndexes.set(name, key);
          const writer = new Pbf(); writer.writeStringField(3, name); dictionary.push(writer.finish());
        }
        const valueKey = JSON.stringify([typeof value, value]);
        let encodedValue = newValues.get(valueKey);
        if (encodedValue === undefined) {
          encodedValue = valueCount++; newValues.set(valueKey, encodedValue);
          const writer = new Pbf();
          if (typeof value === "number") writer.writeDoubleField(3, value);
          else writer.writeStringField(1, value);
          dictionary.push(frame(4, writer.finish()));
        }
        tags.writeVarint(key); tags.writeVarint(encodedValue);
      }
      if (!tags.pos) return;
      const augmented = frame(2, concatenate([field.payload, frame(2, tags.finish())]));
      account(augmented.byteLength - (field.end - field.start));
      return augmented;
    });
    if (patched === original) return;
    const extraDictionary = concatenate(dictionary);
    account(extraDictionary.byteLength);
    const result = frame(3, concatenate([patched, extraDictionary]));
    account(result.byteLength - (tileField.end - tileField.start) - (patched.byteLength - original.byteLength) - extraDictionary.byteLength);
    return result;
  });
}

/** Add missing electrical facts to pinned MVT properties without decoding coordinates. */
export function createPowerMapElectricalTileProtocol(loadBase: TileLoader, {
  fetch: fetchData = globalThis.fetch, now = () => performance.now(), waitForRetry = wait,
}: PowerElectricalTileOptions = {}): TileLoader {
  const cache = new Map<string, Electrical | null>(), inflight = new Map<string, Job>();
  const finished = new Map<string, { response: TileResponse; data: Uint8Array }>();
  let finishedBytes = 0;
  const rememberTile = (key: string, response: TileResponse, data: Uint8Array) => {
    if (data.byteLength > INPUT_LIMIT) return;
    const previous = finished.get(key);
    if (previous) finishedBytes -= previous.data.byteLength;
    finished.delete(key);
    finished.set(key, { response: { ...response, data }, data });
    finishedBytes += data.byteLength;
    while (finished.size > 32 || finishedBytes > INPUT_LIMIT) {
      const oldest = finished.keys().next().value;
      if (oldest === undefined) break;
      finishedBytes -= finished.get(oldest)!.data.byteLength;
      finished.delete(oldest);
    }
  };
  const remember = (key: string, value: Electrical | null) => {
    cache.delete(key); cache.set(key, value);
    while (cache.size > 8192) cache.delete(cache.keys().next().value!);
  };
  const readBatch = async (archive: URL, ids: string[], signal: AbortSignal): Promise<Map<string, Electrical | null>> => {
    aborted(signal);
    const deadline = now() + 60_000, controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    let expired = false;
    const watchdog = setTimeout(() => { expired = true; abort(); }, 60_000);
    const timeout = () => new Error("Electrical lookup exceeded its 60-second retry deadline");
    const check = () => { aborted(signal); if (expired || now() >= deadline) { expired = true; abort(); throw timeout(); } };
    try {
      for (let attempt = 0; attempt < 24; attempt++) {
        check();
        const response = await fetchData(`${archive.origin}/releases/${RELEASE_ID}/line-electrical.json?ids=${ids.join(",")}`, {
          credentials: "omit", redirect: "error", signal: controller.signal,
        });
        check();
        if (response.ok) {
          const text = await response.text(); check();
          if (text.length > 1024 * 1024) throw new Error("Electrical lookup response exceeds its 1 MiB limit");
          const body: unknown = JSON.parse(text);
          if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid electrical response");
          const object = body as Record<string, unknown>, raw = object.entries;
          if (object.release_id !== RELEASE_ID || !raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Electrical response release/schema mismatch");
          const entries = raw as Record<string, unknown>, result = new Map<string, Electrical | null>();
          for (const cid of ids) {
            if (!Object.hasOwn(entries, cid)) throw new Error("Electrical response omits a requested ID");
            result.set(cid, validateEntry(entries[cid]));
          }
          return result;
        }
        await response.body?.cancel();
        if (![429, 503].includes(response.status) || attempt === 23) throw new Error(`Electrical lookup failed with HTTP ${response.status}`);
        check();
        const header = response.headers.get("Retry-After");
        const seconds = header === null || !header.trim() ? NaN : Number(header);
        const requested = Number.isFinite(seconds) ? seconds * 1000 : header ? Date.parse(header) - Date.now() : 0;
        const delay = Math.min(3000, Math.max(100 * 2 ** attempt, Number.isFinite(requested) ? requested : 0));
        await waitForRetry(Math.min(delay, deadline - now()), controller.signal);
      }
      throw new Error("Electrical lookup retry limit reached");
    } catch (error) {
      abort(); aborted(signal);
      if (expired || now() >= deadline) throw timeout();
      throw error;
    } finally {
      clearTimeout(watchdog); signal.removeEventListener("abort", abort);
    }
  };
  const startJob = (archive: URL, ids: string[]): Job => {
    const job: Job = { controller: new AbortController(), users: new Set(), done: false, promise: Promise.resolve(new Map()) };
    for (const cid of ids) inflight.set(`${archive.origin}/${cid}`, job);
    job.promise = (async () => {
      await Promise.resolve();
      let release: (() => void) | undefined;
      try {
        release = await acquire(job.controller.signal);
        const result = await readBatch(archive, ids, job.controller.signal);
        for (const [cid, value] of result) remember(`${archive.origin}/${cid}`, value);
        return result;
      } finally {
        release?.(); job.done = true;
        for (const cid of ids) { const key = `${archive.origin}/${cid}`; if (inflight.get(key) === job) inflight.delete(key); }
      }
    })();
    void job.promise.catch(() => {});
    return job;
  };
  const watchJob = (job: Job, signal: AbortSignal): Promise<Map<string, Electrical | null>> => {
    aborted(signal);
    const user = {}; job.users.add(user);
    return new Promise((resolve, reject) => {
      const detach = () => {
        signal.removeEventListener("abort", abort); job.users.delete(user);
        if (!job.done && !job.users.size) job.controller.abort();
      };
      const abort = () => { detach(); reject(new DOMException("Electrical tile request aborted", "AbortError")); };
      signal.addEventListener("abort", abort, { once: true });
      job.promise.then((result) => { detach(); resolve(result); }, (error) => { detach(); reject(error); });
    });
  };

  const buildTile: TileLoader = async (params, abortController) => {
    const base = await loadBase(params, abortController), archive = params.type === "json" ? null : location(params.url);
    if (!archive) return base;
    const signal = abortController.signal; aborted(signal);
    const data = bytes(base.data);
    if (!data) return base;
    if (data.byteLength > INPUT_LIMIT) throw new Error("Electrical tile exceeds its 64 MiB input limit");
    const ids = new Set<string>();
    fields(data, (field) => {
      if (field.number !== 3 || field.wire !== 2 || !field.payload || !HIGH_VOLTAGE_LAYERS.has(nameOf(field.payload))) return;
      const layer = new VectorTileLayer(new Pbf(field.payload));
      for (let index = 0; index < layer.length; index++) {
        if (index % 1024 === 0) aborted(signal);
        const cid = candidate(layer.feature(index)); if (cid) ids.add(cid);
      }
    });
    if (!ids.size) return base;
    const requested = [...ids], evidence = new Map<string, Electrical | null>();
    const lookupController = new AbortController(), abortLookup = () => lookupController.abort();
    signal.addEventListener("abort", abortLookup, { once: true });
    let next = 0;
    const worker = async () => {
      while (next < requested.length) {
        aborted(lookupController.signal);
        const batch = requested.slice(next, next += 256), jobs = new Set<Job>(), missing: string[] = [];
        for (const cid of batch) {
          const key = `${archive.origin}/${cid}`, cached = cache.get(key);
          if (cached !== undefined) { cache.delete(key); cache.set(key, cached); evidence.set(cid, cached); }
          else { const job = inflight.get(key); if (job) jobs.add(job); else missing.push(cid); }
        }
        if (missing.length) jobs.add(startJob(archive, missing));
        for (const result of await Promise.all([...jobs].map((job) => watchJob(job, lookupController.signal)))) {
          for (const cid of batch) if (result.has(cid)) evidence.set(cid, result.get(cid)!);
        }
      }
    };
    try { await Promise.all([worker(), worker()]); }
    catch (error) { abortLookup(); throw error; }
    finally { signal.removeEventListener("abort", abortLookup); }
    aborted(signal);
    if (![...evidence.values()].some((entry) => entry !== null)) return base;
    const augmented = patchTile(data, evidence, signal); aborted(signal);
    return augmented === data ? base : { ...base, data: augmented };
  };
  return async (params, abortController) => {
    // This release and its electrical read model are immutable. A finished tile
    // can skip the complete loader/normalization/evidence pipeline on reuse.
    const binary = params.type === undefined || params.type === "arrayBuffer";
    if (!binary || !location(params.url)) return buildTile(params, abortController);
    const signal = abortController.signal;
    aborted(signal);
    const cached = finished.get(params.url);
    if (cached) {
      finished.delete(params.url);
      finished.set(params.url, cached);
      const data = cached.data.slice();
      aborted(signal);
      return { ...cached.response, data };
    }
    const result = await buildTile(params, abortController);
    aborted(signal);
    const original = bytes(result.data);
    if (!original) return result;
    const data = new Uint8Array(original);
    const privateData = original.byteLength <= INPUT_LIMIT ? new Uint8Array(original) : undefined;
    aborted(signal);
    if (privateData) rememberTile(params.url, result, privateData);
    // A returned buffer is transferred/detached by MapLibre and is never the
    // provider's or cache's buffer, including on the first/no-attribute response.
    return { ...result, data };
  };
}
