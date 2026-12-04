/**
 * ENTSO-E Unavailability Blobs (`data_schema: outage_events_by_mrid`).
 * Zeilen entsprechen den entsoe-py-Spalten `HEADERS_UNAVAIL_GEN` (A77 Produktion, A80 Erzeugung).
 */

import { OUTAGE_GENERATION_UNIT_INDEX_LINKS } from "@/lib/entsoe-outage-gen-unit-links";
import { normalizePlantName, type PlantNameMatch } from "@/lib/entsoe-plant";

/** A77 — Unavailability of Production Units (DE-LU). */
export const OUTAGE_PRODUCTION_BLOB_PATH = "generation/outages/production_units.json";

/** A80 — Unavailability of Generation Units. */
export const OUTAGE_GENERATION_BLOB_PATH = "generation/outages/generation_units.json";

/** Zurückgezogene Meldungen Erzeugungseinheiten. */
export const OUTAGE_WITHDRAWN_BLOB_PATH = "generation/outages/withdrawn_generation_units.json";

/**
 * Storage-Dokument: `data` ist `{ mRID: { … Felder … } }`.
 * @see entsoe/functions/entsoe_monitor/sync_fetch.py — `outages_df_to_mrid_dict`
 */
export type EntsoeOutageDoc = {
  data?: Record<string, Record<string, unknown>>;
  details?: { last_fetch_end?: string; data_schema?: string };
  updatedAt?: string;
  title?: string;
  description?: string;
};

/** Normalisierte Zeile für UI und Filter. */
export type ParsedOutageEvent = {
  mrid: string;
  fields: Record<string, unknown>;
  production_resource_id: string;
  production_resource_name: string;
  startMs: number | null;
  endMs: number | null;
  nominal_power: number | null;
  avail_qty: number | null;
  plant_type: string;
  biddingzone_domain: string;
};

function strField(o: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function numField(o: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim()) {
      const n = Number.parseFloat(v.replace(",", "."));
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function parseEntsoeTimeMs(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const t = Date.parse(v);
    if (Number.isFinite(t)) return t;
  }
  return null;
}

export function parseOutageEventsFromDoc(doc: EntsoeOutageDoc | null | undefined): ParsedOutageEvent[] {
  const data = doc?.data;
  if (!data || typeof data !== "object") return [];
  const out: ParsedOutageEvent[] = [];
  for (const [mrid, fields] of Object.entries(data)) {
    if (!fields || typeof fields !== "object") continue;
    const f = fields as Record<string, unknown>;
    out.push({
      mrid,
      fields: f,
      production_resource_id: strField(f, "production_resource_id"),
      production_resource_name: strField(f, "production_resource_name"),
      startMs: parseEntsoeTimeMs(f.start),
      endMs: parseEntsoeTimeMs(f.end),
      nominal_power: numField(f, "nominal_power"),
      avail_qty: numField(f, "avail_qty"),
      plant_type: strField(f, "plant_type"),
      biddingzone_domain: strField(f, "biddingzone_domain"),
    });
  }
  return out;
}

/** Liegt der Ausfallintervall zum Zeitpunkt `atMs` (inkl. Grenzen)? */
export function isOutageActiveAt(ev: ParsedOutageEvent, atMs: number): boolean {
  if (ev.startMs != null && atMs < ev.startMs) return false;
  if (ev.endMs != null && atMs > ev.endMs) return false;
  return true;
}

function normEic(s: string): string {
  return s.trim();
}

function trimEq(a: string, b: string): boolean {
  return a.trim() === b.trim();
}

/**
 * Explizite Zuordnung A80-Erzeugungseinheit → Per-Plant-Index (siehe `entsoe-outage-gen-unit-links.ts`).
 * @returns `true`/`false` wenn ein Eintrag existiert (dann kein Fallback), sonst `null`.
 */
function outageGenUnitIndexLinkMatches(
  ev: ParsedOutageEvent,
  opts: { pickedEic: string | null; matches: PlantNameMatch[] },
): boolean | null {
  const link = OUTAGE_GENERATION_UNIT_INDEX_LINKS[ev.production_resource_name];
  if (!link) return null;

  const selectedEics = new Set<string>();
  if (opts.pickedEic) selectedEics.add(normEic(opts.pickedEic));
  for (const m of opts.matches) selectedEics.add(normEic(m.eic));

  if (link.plantEics?.length) {
    for (const pe of link.plantEics) {
      if (selectedEics.has(normEic(pe))) return true;
    }
    return false;
  }

  if (link.plantNames?.length) {
    for (const m of opts.matches) {
      if (link.plantNames.some((pn) => trimEq(pn, m.plant_name))) return true;
    }
    return false;
  }

  return null;
}

/**
 * Meldungen zu einer Karteneinheit: EIC aus Per-Plant-Auswahl bzw. Match-Liste,
 * optional explizite A80→Per-Plant-Zuordnung, sonst bidirektionales Namens-Matching (`production_resource_name`).
 */
export function filterOutageEventsForPlant(
  events: ParsedOutageEvent[],
  opts: {
    pickedEic: string | null;
    matches: PlantNameMatch[];
    plantLabel: string;
  },
): ParsedOutageEvent[] {
  const eicSet = new Set<string>();
  if (opts.pickedEic) eicSet.add(normEic(opts.pickedEic));
  for (const m of opts.matches) eicSet.add(normEic(m.eic));

  const labelN = normalizePlantName(opts.plantLabel);

  return events.filter((ev) => {
    const rid = normEic(ev.production_resource_id);
    if (rid && eicSet.has(rid)) return true;

    const linked = outageGenUnitIndexLinkMatches(ev, {
      pickedEic: opts.pickedEic,
      matches: opts.matches,
    });
    if (linked === true) return true;
    if (linked === false) return false;

    const rn = normalizePlantName(ev.production_resource_name);
    if (rn.length >= 2 && labelN.length >= 2 && (rn.includes(labelN) || labelN.includes(rn))) {
      return true;
    }
    for (const m of opts.matches) {
      const pn = normalizePlantName(m.plant_name);
      if (pn.length >= 2 && rn.length >= 2 && (rn.includes(pn) || pn.includes(rn))) return true;
    }
    return false;
  });
}

export function sortOutageEventsByStartDesc(events: ParsedOutageEvent[]): ParsedOutageEvent[] {
  return [...events].sort((a, b) => {
    const as = a.startMs ?? 0;
    const bs = b.startMs ?? 0;
    return bs - as;
  });
}

export function searchOutageEvents(events: ParsedOutageEvent[], query: string): ParsedOutageEvent[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return events;
  return events.filter((ev) => {
    if (ev.mrid.toLowerCase().includes(q)) return true;
    if (ev.production_resource_id.toLowerCase().includes(q)) return true;
    if (ev.production_resource_name.toLowerCase().includes(q)) return true;
    if (ev.plant_type.toLowerCase().includes(q)) return true;
    if (ev.biddingzone_domain.toLowerCase().includes(q)) return true;
    return false;
  });
}
