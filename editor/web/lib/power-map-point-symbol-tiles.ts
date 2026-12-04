import { VectorTileLayer } from "@mapbox/vector-tile";
import Pbf from "pbf";

const MARKER_LAYERS = new Set(["plants", "substations", "converters", "transformers", "towers"]);
const CABINETS = new Set(["cabinet", "cable_distribution_cabinet", "distribution_cabinet"]);
type Field = { number: number; wire: number; payload?: Uint8Array };

function fieldMessage(number: number, data: Uint8Array): Uint8Array {
  const out = new Pbf();
  out.writeBytesField(number, data);
  return out.finish();
}

/** Replace selected fields, retaining all other original bytes, even unknown fields. */
function spliceFields(data: Uint8Array, replace: (field: Field) => Uint8Array | undefined): Uint8Array {
  const reader = new Pbf(data);
  const parts: Uint8Array[] = [];
  let untouchedStart = 0, size = 0;
  while (reader.pos < reader.length) {
    const start = reader.pos, tag = reader.readVarint();
    const field: Field = { number: tag >>> 3, wire: tag & 7 };
    if (field.wire === 2) field.payload = reader.readBytes();
    else reader.skip(tag);
    const replacement = replace(field);
    if (replacement === undefined) continue;
    const untouched = data.subarray(untouchedStart, start);
    parts.push(untouched, replacement);
    size += untouched.byteLength + replacement.byteLength;
    untouchedStart = reader.pos;
  }
  if (!parts.length) return data;
  const tail = data.subarray(untouchedStart);
  const result = new Uint8Array(size + tail.byteLength);
  let offset = 0;
  for (const part of [...parts, tail]) { result.set(part, offset); offset += part.byteLength; }
  return result;
}

function layerName(data: Uint8Array): string {
  let name = "";
  const reader = new Pbf(data);
  reader.readFields((field) => { if (field === 1) name = reader.readString(); });
  return name;
}

function geometryType(data: Uint8Array): number {
  let type = 0;
  const reader = new Pbf(data);
  reader.readFields((field) => { if (field === 3) type = reader.readVarint(); });
  return type;
}

function representativePoint(rings: { x: number; y: number }[][]): { x: number; y: number } | null {
  let twiceArea = 0, weightedX = 0, weightedY = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index++) {
      const point = ring[index], next = ring[(index + 1) % ring.length];
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
      const cross = point.x * next.y - next.x * point.y;
      twiceArea += cross;
      weightedX += (point.x + next.x) * cross;
      weightedY += (point.y + next.y) * cross;
    }
  }
  if (!Number.isFinite(minX)) return null;
  let x = weightedX / (3 * twiceArea), y = weightedY / (3 * twiceArea);
  if (twiceArea === 0 || !Number.isFinite(x) || !Number.isFinite(y)) {
    x = (minX + maxX) / 2; y = (minY + maxY) / 2;
  }
  return { x: Math.round(x), y: Math.round(y) };
}

function pointFeature(data: Uint8Array, point: { x: number; y: number }): Uint8Array {
  const type = new Pbf(); type.writeVarintField(3, 1);
  const encodedType = type.finish();
  const geometry = new Pbf();
  geometry.writeVarint(9); // One MoveTo command, followed by signed x/y deltas.
  geometry.writeSVarint(point.x); geometry.writeSVarint(point.y);
  const encodedGeometry = fieldMessage(4, geometry.finish());
  return spliceFields(data, (field) => {
    if (field.number === 3 && field.wire === 0) return encodedType;
    if (field.number === 4 && field.wire === 2) return encodedGeometry;
    return undefined;
  });
}

function markerLayer(data: Uint8Array): Uint8Array {
  const name = layerName(data);
  const cabinetsOnly = name === "infrastructure_other";
  if (!cabinetsOnly && !MARKER_LAYERS.has(name) && !name.startsWith("gen_")) return data;
  let decoded: VectorTileLayer | undefined, index = 0;
  return spliceFields(data, (field) => {
    if (field.number !== 2 || field.wire !== 2 || !field.payload) return undefined;
    const featureIndex = index++;
    if (geometryType(field.payload) !== 3) return undefined;
    decoded ??= new VectorTileLayer(new Pbf(data));
    const feature = decoded.feature(featureIndex);
    if (cabinetsOnly && !CABINETS.has(String(feature.properties.entity_type ?? ""))) return undefined;
    const point = representativePoint(feature.loadGeometry());
    return point ? fieldMessage(2, pointFeature(field.payload, point)) : undefined;
  });
}

/** Render polygon markers once per tile feature; archive/detail geometry stays intact. */
export function normalizePowerPointSymbolTile(data: Uint8Array): Uint8Array {
  return spliceFields(data, (field) => {
    if (field.number !== 3 || field.wire !== 2 || !field.payload) return undefined;
    const layer = markerLayer(field.payload);
    return layer === field.payload ? undefined : fieldMessage(3, layer);
  });
}
