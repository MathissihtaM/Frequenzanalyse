import type { ExpressionSpecification, FilterSpecification } from "maplibre-gl";
import type { MultiPolygon, Polygon, Position } from "geojson";

import landBufferGeometry from "@/lib/thematic-maps/data/deu_buffer_10km.json";
import offshoreZoneGeometry from "@/lib/thematic-maps/data/deu_offshore_zone.json";
import thematicDisplayGeometry from "@/lib/thematic-maps/data/deu_thematic_display.json";
import type { MastrEnergyType, ThematicMapConfig, WindLocationScope } from "@/lib/thematic-maps/types";
import { pmtilesProp } from "@/lib/thematic-maps/field-registry";

export const GERMANY_BUFFER_KM = 10;
export const OFFSHORE_COASTAL_NM = 12;
export const OFFSHORE_EEZ_NM = 200;

export const GERMANY_BUFFER_GEOMETRY = landBufferGeometry as Polygon | MultiPolygon;
export const OFFSHORE_ZONE_GEOMETRY = offshoreZoneGeometry as Polygon | MultiPolygon;
export const THEMATIC_DISPLAY_GEOMETRY = thematicDisplayGeometry as Polygon | MultiPolygon;

const WIND_LOC_FIELD = pmtilesProp("windAnLandOderAufSee");

function ringsFromGeometry(geom: Polygon | MultiPolygon): Position[][][] {
  if (geom.type === "Polygon") return [geom.coordinates];
  return geom.coordinates;
}

function pointInPolygonRings(lng: number, lat: number, rings: Position[][]): boolean {
  const outer = rings[0];
  if (!outer?.length || !pointInRing(lng, lat, outer)) return false;
  for (let i = 1; i < rings.length; i++) {
    const hole = rings[i];
    if (hole?.length && pointInRing(lng, lat, hole)) return false;
  }
  return true;
}

// A horizontal ray only intersects edges spanning its latitude. Reuse the
// index for the static land/offshore rings across every point in a viewport.
const edgesByLatitude = new WeakMap<Position[], Map<number, number[]>>();

function indexRing(ring: Position[]): Map<number, number[]> {
  const bands = new Map<number, number[]>();
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i]![1]!;
    const yj = ring[j]![1]!;
    if (yi === yj) continue;
    const last = Math.floor(Math.max(yi, yj) * 4);
    for (let band = Math.floor(Math.min(yi, yj) * 4); band <= last; band++) {
      const edges = bands.get(band);
      if (edges) edges.push(i);
      else bands.set(band, [i]);
    }
  }
  edgesByLatitude.set(ring, bands);
  return bands;
}

function pointInRing(lng: number, lat: number, ring: Position[]): boolean {
  const bands = edgesByLatitude.get(ring) ?? indexRing(ring);
  const edges = bands.get(Math.floor(lat * 4));
  if (!edges) return false;
  let inside = false;
  for (const i of edges) {
    const j = i === 0 ? ring.length - 1 : i - 1;
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInGeometry(lng: number, lat: number, geom: Polygon | MultiPolygon): boolean {
  for (const rings of ringsFromGeometry(geom)) {
    if (pointInPolygonRings(lng, lat, rings)) return true;
  }
  return false;
}

export function normalizeWindLocationScope(
  scope: WindLocationScope | undefined,
  energyType: MastrEnergyType,
): WindLocationScope {
  if (energyType !== "wind") return "both";
  return scope ?? "both";
}

export function isOffshoreWindLoc(value: unknown): boolean {
  return String(value ?? "").trim() === "889";
}

export function isOnshoreWindLoc(value: unknown): boolean {
  return String(value ?? "").trim() === "888";
}

export function windLocFromProps(props: Record<string, unknown>): unknown {
  return props[WIND_LOC_FIELD] ?? props.windAnLandOderAufSee ?? props.wind_land_see;
}

export function passesWindLocationScope(
  props: Record<string, unknown>,
  scope: WindLocationScope,
  energyType: MastrEnergyType,
): boolean {
  if (energyType !== "wind" || scope === "both") return true;
  const loc = windLocFromProps(props);
  if (scope === "sea") return isOffshoreWindLoc(loc);
  if (scope === "land") return !isOffshoreWindLoc(loc);
  return true;
}

/** True wenn Punkt innerhalb DEU+LUX + 10 km Puffer liegt. */
export function isInsideGermanyBuffer(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  return pointInGeometry(lng, lat, GERMANY_BUFFER_GEOMETRY);
}

/** 12-Meilen-Küstenstreifen + EEZ-Ausschnitt Nord-/Ostsee. */
export function isInsideOffshoreZone(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  return pointInGeometry(lng, lat, OFFSHORE_ZONE_GEOMETRY);
}

/** Land + Offshore (Standard-Anzeigegeometrie). */
export function isInsideThematicDisplay(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  return pointInGeometry(lng, lat, THEMATIC_DISPLAY_GEOMETRY);
}

export function isInsideThematicArea(
  lng: number,
  lat: number,
  cfg: ThematicMapConfig,
  props?: Record<string, unknown>,
): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;

  const scope = normalizeWindLocationScope(cfg.windLocationScope, cfg.energyType);
  const windLoc = props ? windLocFromProps(props) : undefined;

  if (scope === "land") {
    return isInsideGermanyBuffer(lng, lat);
  }

  if (scope === "sea") {
    if (isInsideOffshoreZone(lng, lat)) return true;
    if (isOffshoreWindLoc(windLoc)) return isInsideThematicDisplay(lng, lat);
    return false;
  }

  if (isInsideGermanyBuffer(lng, lat)) return true;
  if (isInsideOffshoreZone(lng, lat)) return true;
  if (isOffshoreWindLoc(windLoc)) return isInsideThematicDisplay(lng, lat);
  return false;
}

function windLocEquals(code: "888" | "889"): ExpressionSpecification {
  return ["==", ["to-string", ["get", WIND_LOC_FIELD]], code] as ExpressionSpecification;
}

function displayGeometryForScope(scope: WindLocationScope): Polygon | MultiPolygon {
  if (scope === "land") return GERMANY_BUFFER_GEOMETRY;
  if (scope === "sea") return OFFSHORE_ZONE_GEOMETRY;
  return THEMATIC_DISPLAY_GEOMETRY;
}

/** MapLibre-Filter: Datensatz-Filter + Gebietsmaske + optional Land/See. */
export function withThematicSpatialFilter(
  existing: FilterSpecification | undefined,
  cfg: ThematicMapConfig,
): FilterSpecification {
  const scope = normalizeWindLocationScope(cfg.windLocationScope, cfg.energyType);
  const geometry = displayGeometryForScope(scope);
  const parts: FilterSpecification[] = [];

  if (existing) parts.push(existing);

  if (scope === "sea") {
    parts.push([
      "any",
      ["within", OFFSHORE_ZONE_GEOMETRY],
      ["all", windLocEquals("889"), ["within", THEMATIC_DISPLAY_GEOMETRY]],
    ] as FilterSpecification);
  } else {
    parts.push(["within", geometry] as FilterSpecification);
  }

  if (scope === "land") {
    parts.push(["!", windLocEquals("889")] as FilterSpecification);
  } else if (scope === "sea") {
    parts.push(windLocEquals("889") as FilterSpecification);
  }

  if (parts.length === 1) return parts[0]!;
  return ["all", ...parts] as FilterSpecification;
}

/** @deprecated Alias für bestehende Importe. */
export function withGermanyBufferFilter(
  existing: FilterSpecification | undefined,
  cfg?: ThematicMapConfig,
): FilterSpecification {
  return withThematicSpatialFilter(existing, cfg ?? { energyType: "pv", filterGroups: [], missingData: "hide" });
}
