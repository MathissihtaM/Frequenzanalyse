import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";

import { getFirestoreDb } from "@/lib/firebase";
import {
  filterWords,
  firestoreTokens,
  matchesOperatorName,
  normalizeOperatorQuery,
} from "@/lib/mastr-operator-utils";

/** Ein Anlagen-Punkt für das Betreiber-Overlay. */
export type OperatorPlantPoint = {
  id: string;
  collectionId: string;
  energyType: string;
  lat: number;
  lon: number;
  name: string;
  bruttoleistungKw: number | null;
  /** Zusätzliche Felder für pmtiles-kompatibles GeoJSON (ThematicMap-Farbe/Größe). */
  extra?: Record<string, string | number | null>;
};

/** Maximale Anlagen pro Collection (Schutz vor sehr großen Abfragen). */
const MAX_PER_COLLECTION = 500;

/** Höheres Limit für die dedizierte Betreiber-Karte (Suchbegriff über alle Gesellschaften). */
const MAX_PER_COLLECTION_BY_QUERY = 2000;

/** Firestore `in`-Operator erlaubt höchstens 30 Werte pro Abfrage. */
const FIRESTORE_IN_MAX = 30;

/** Technologie-Collections mit zugehörigem energy_type. */
const COLLECTIONS: readonly { collectionId: string; energyType: string }[] = [
  { collectionId: "mastr_wind", energyType: "wind" },
  { collectionId: "mastr_pv", energyType: "pv" },
  { collectionId: "mastr_biomass", energyType: "biomass" },
  { collectionId: "mastr_hydro", energyType: "hydro" },
  { collectionId: "mastr_combustion", energyType: "combustion" },
  { collectionId: "mastr_storage", energyType: "storage" },
  { collectionId: "mastr_gsgk", energyType: "gsgk" },
  { collectionId: "mastr_nuclear", energyType: "nuclear" },
];

/**
 * Lädt alle Anlagen (≥ 100 kW, Firestore-Schwelle) eines Betreibers
 * über alle mastr_*-Collections.
 *
 * Gibt eine Liste von Punkten zurück, bereit für ein GeoJSON-Overlay.
 * Bei sehr großen Betreibern (> MAX_PER_COLLECTION pro Collection) wird
 * auf die Grenze gekappt; `capped` ist dann true.
 */
export async function loadOperatorPlants(
  betreiberMastrNummer: string,
): Promise<{ points: OperatorPlantPoint[]; capped: boolean }> {
  const db = getFirestoreDb();
  if (!db || !betreiberMastrNummer) return { points: [], capped: false };

  let capped = false;
  const tasks = COLLECTIONS.map(async ({ collectionId, energyType }) => {
    try {
      const snap = await getDocs(
        query(
          collection(db, collectionId),
          where("betreiberMastrNummer", "==", betreiberMastrNummer),
          limit(MAX_PER_COLLECTION),
        ),
      );
      const pts: OperatorPlantPoint[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const lat = typeof d.lat === "number" ? d.lat : Number(d.lat);
        const lon = typeof d.lon === "number" ? d.lon : Number(d.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const kw = typeof d.bruttoleistungKw === "number" ? d.bruttoleistungKw : null;
        pts.push({
          id: docSnap.id,
          collectionId,
          energyType,
          lat,
          lon,
          name: String(d.nameStromerzeugungseinheit ?? docSnap.id),
          bruttoleistungKw: kw,
        });
      });
      if (snap.size >= MAX_PER_COLLECTION) capped = true;
      return pts;
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[loadOperatorPlants] ${collectionId}`, err);
      }
      return [] as OperatorPlantPoint[];
    }
  });

  const nested = await Promise.all(tasks);
  const points = nested.flat();
  return { points, capped };
}

function plantFromDoc(
  docSnap: { id: string; data: () => Record<string, unknown> },
  collectionId: string,
  energyType: string,
): OperatorPlantPoint | null {
  const d = docSnap.data();
  const lat = typeof d.lat === "number" ? d.lat : Number(d.lat);
  const lon = typeof d.lon === "number" ? d.lon : Number(d.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const kw = typeof d.bruttoleistungKw === "number" ? d.bruttoleistungKw : null;

  const extra: Record<string, string | number | null> = {
    power_kw: kw,
    energy_type: energyType,
  };
  if (typeof d.inbetriebnahme === "string" && d.inbetriebnahme) {
    extra.commissioned = d.inbetriebnahme.slice(0, 10);
  }
  if (typeof d.bundeslandId === "number") extra.state_id = d.bundeslandId;
  if (typeof d.hersteller === "number") extra.manufacturer = d.hersteller;
  if (typeof d.nabenhoehe === "number") extra.hub_height = d.nabenhoehe;
  if (typeof d.rotordurchmesser === "number") extra.rotor_diam = d.rotordurchmesser;

  return {
    id: docSnap.id,
    collectionId,
    energyType,
    lat,
    lon,
    name: String(d.nameStromerzeugungseinheit ?? docSnap.id),
    bruttoleistungKw: kw,
    extra,
  };
}

/**
 * Lädt Anlagen für mehrere Betreiber-MaStR-Nummern (z. B. alle EnBW-Gesellschaften).
 * Nutzt gezielte `in`-Queries statt breiter Token-Suche — deutlich schneller.
 */
export async function loadOperatorPlantsByMastrNummern(
  mastrNummern: string[],
): Promise<{ points: OperatorPlantPoint[]; capped: boolean }> {
  const db = getFirestoreDb();
  const unique = [...new Set(mastrNummern.filter(Boolean))];
  if (!db || unique.length === 0) return { points: [], capped: false };

  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += FIRESTORE_IN_MAX) {
    batches.push(unique.slice(i, i + FIRESTORE_IN_MAX));
  }

  let capped = false;
  const tasks = COLLECTIONS.flatMap(({ collectionId, energyType }) =>
    batches.map(async (batch) => {
      try {
        const snap = await getDocs(
          query(
            collection(db, collectionId),
            where("betreiberMastrNummer", "in", batch),
            limit(MAX_PER_COLLECTION_BY_QUERY),
          ),
        );
        const pts: OperatorPlantPoint[] = [];
        snap.forEach((docSnap) => {
          const pt = plantFromDoc(docSnap, collectionId, energyType);
          if (pt) pts.push(pt);
        });
        if (snap.size >= MAX_PER_COLLECTION_BY_QUERY) capped = true;
        return pts;
      } catch (err) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[loadOperatorPlantsByMastrNummern] ${collectionId}`, err);
        }
        return [] as OperatorPlantPoint[];
      }
    }),
  );

  const nested = await Promise.all(tasks);
  return { points: nested.flat(), capped };
}

/**
 * Lädt Anlagen aller Gesellschaften, deren Betreibername zum Suchbegriff passt
 * (z. B. „Prokon“ → alle Prokon-Windpark-GmbHs).
 */
export async function loadOperatorPlantsByQuery(
  rawQuery: string,
): Promise<{ points: OperatorPlantPoint[]; capped: boolean }> {
  const q = rawQuery.trim();
  if (q.length < 2) return { points: [], capped: false };

  const db = getFirestoreDb();
  if (!db) return { points: [], capped: false };

  const tokens = firestoreTokens(q);
  const filterWs = filterWords(q);
  if (tokens.length === 0 && filterWs.length === 0) return { points: [], capped: false };

  let capped = false;
  const tasks = COLLECTIONS.map(async ({ collectionId, energyType }) => {
    try {
      if (tokens.length === 0) return [] as OperatorPlantPoint[];

      const snap = await getDocs(
        query(
          collection(db, collectionId),
          where("betreiberSearchTokens", "array-contains-any", tokens),
          limit(MAX_PER_COLLECTION_BY_QUERY),
        ),
      );
      const pts: OperatorPlantPoint[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const nameLower: string =
          typeof d.betreiberNameLower === "string" && d.betreiberNameLower
            ? d.betreiberNameLower
            : normalizeOperatorQuery(String(d.betreiberName ?? ""));
        if (!matchesOperatorName(nameLower, filterWs)) return;
        const pt = plantFromDoc(docSnap, collectionId, energyType);
        if (pt) pts.push(pt);
      });
      if (snap.size >= MAX_PER_COLLECTION_BY_QUERY) capped = true;
      return pts;
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[loadOperatorPlantsByQuery] ${collectionId}`, err);
      }
      return [] as OperatorPlantPoint[];
    }
  });

  const nested = await Promise.all(tasks);
  return { points: nested.flat(), capped };
}

/** Kurzzeit-Cache für wiederholte Betreiber-Karten-Aufrufe (z. B. Zurück aus Karte). */
const PLANTS_CACHE_TTL_MS = 5 * 60 * 1000;
const plantsCache = new Map<
  string,
  { at: number; result: { points: OperatorPlantPoint[]; capped: boolean } }
>();

/**
 * Primärer Lader für die Betreiber-Karte: Gruppe/MaStR-Nummern und Namens-Suche parallel.
 */
export async function loadOperatorPlantsForQuery(
  rawQuery: string,
): Promise<{ points: OperatorPlantPoint[]; capped: boolean }> {
  const q = rawQuery.trim();
  if (q.length < 2) return { points: [], capped: false };

  const cacheKey = normalizeOperatorQuery(q);
  const cached = plantsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < PLANTS_CACHE_TTL_MS) {
    return cached.result;
  }

  const { searchOperatorGroups } = await import("@/lib/mastr-operator-group");

  const byQueryPromise = loadOperatorPlantsByQuery(q);
  const byNrPromise = searchOperatorGroups(q).then((groups) => {
    const mastrNummern = groups.flatMap((g) => g.mastrNummern);
    if (mastrNummern.length === 0) {
      return { points: [] as OperatorPlantPoint[], capped: false };
    }
    return loadOperatorPlantsByMastrNummern(mastrNummern);
  });

  const [byQuery, byNr] = await Promise.all([byQueryPromise, byNrPromise]);
  const result = byNr.points.length > byQuery.points.length ? byNr : byQuery;

  plantsCache.set(cacheKey, { at: Date.now(), result });
  return result;
}

/**
 * Konvertiert Anlagen-Punkte in ein GeoJSON-FeatureCollection.
 * Properties verwenden pmtiles-kompatible Keys (power_kw, energy_type, …),
 * damit ThematicMap-Farb- und Größen-Expressions identisch anwendbar sind.
 */
export function operatorPlantsToGeoJSON(points: OperatorPlantPoint[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((pt) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [pt.lon, pt.lat] },
      properties: {
        id: pt.id,
        name: pt.name,
        energy_type: pt.energyType,
        power_kw: pt.bruttoleistungKw,
        // Legacy-Key für OperatorMap-Popup
        power: pt.bruttoleistungKw,
        ...(pt.extra ?? {}),
      },
    })),
  };
}

/** Berechnet die Bounding-Box einer Liste von Punkten. */
export function operatorPlantsBbox(
  points: OperatorPlantPoint[],
): [number, number, number, number] | null {
  if (!points.length) return null;
  let minLon = Infinity,
    minLat = Infinity,
    maxLon = -Infinity,
    maxLat = -Infinity;
  for (const pt of points) {
    if (pt.lon < minLon) minLon = pt.lon;
    if (pt.lon > maxLon) maxLon = pt.lon;
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
  }
  return [minLon, minLat, maxLon, maxLat];
}
