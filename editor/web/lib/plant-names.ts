/**
 * Human-readable names for ENTSO-E generation units. The registry mixes styles:
 * "WALSUM_10", "DEFARGE____1_____", "KW Boxberg Block Q", "Niederaußem K (BoA 1)".
 * EIC-like names without letters-only parts stay as they are.
 */
const KEEP_UPPER = new Set(["GUD", "HKW", "KW", "GT", "BOA", "CHP", "KWK", "AG", "GKM", "GKB", "DT"]);
const KEEP_AS = new Map([["GUD", "GuD"], ["BOA", "BoA"]]);

function titleWord(word: string): string {
  if (!/^[A-ZÄÖÜ]+$/.test(word)) return word;
  if (KEEP_AS.has(word)) return KEEP_AS.get(word)!;
  if (KEEP_UPPER.has(word) || word.length <= 1) return word;
  return word[0] + word.slice(1).toLowerCase();
}

export function readablePlantName(raw: string): string {
  let name = raw.trim();
  if (!name) return raw;
  // EIC codes used as names (e.g. "11WD7LUNE2S--7-2") carry no readable name.
  if (/^\d{2}[A-Z0-9-]{14}$/.test(name)) return name;
  const underscoreCoded = /_/.test(name) && name === name.toUpperCase();
  if (underscoreCoded) {
    name = name.replace(/_+/g, " ").trim();
    // German registry prefix: "DEFARGE 1" -> "FARGE 1", "DESBR CHP" -> "SBR CHP".
    if (/^DE[A-Z]{3,}/.test(name)) name = name.slice(2);
    name = name.split(/\s+/).map(titleWord).join(" ");
  }
  // "KW Boxberg Block Q" -> "Boxberg, Block Q"
  const kw = /^(?:KW|Kraftwerk)\s+(.+?)\s+(Block\s+.+)$/i.exec(name);
  if (kw) return `${kw[1]}, ${kw[2]}`;
  return name.replace(/\s{2,}/g, " ");
}

/** "KW Mehrum (KWM)" → "Mehrum". */
export function plantSiteLabel(site: string): string {
  return site.replace(/\s*\([^)]*\)/g, "").replace(/^(?:KW|HKW|Kraftwerk)\s+/i, "").trim();
}

/**
 * List/profile name: "Neurath F" → "Neurath, Block F", "Block 3" + site "KW Mehrum (KWM)" → "Mehrum, Block 3",
 * "Kraftwerk Rostock" → "Rostock". Acronym suffixes ("Goldisthal PSS A") and Roman numerals stay as they are.
 */
export function plantDisplayName(raw: string, site?: string | null): string {
  const name = readablePlantName(raw).replace(/^Kraftwerk\s+/i, "");
  if (/^Block\b/i.test(name) && site) {
    const s = plantSiteLabel(site);
    if (s && !name.toLowerCase().includes(s.toLowerCase())) return `${s}, ${name}`;
  }
  const m = /^(.+?)\s+([A-HJ-UWYZ])$/.exec(name);
  if (m && !m[1]!.includes(",")) {
    const lastWord = m[1]!.split(/\s+/).pop() ?? "";
    if (!/^[A-ZÄÖÜ]{2,}$/.test(lastWord) && !/^Block$/i.test(lastWord)) return `${m[1]}, Block ${m[2]}`;
  }
  return name;
}

/** Lookup key shared with scripts/build-plant-meta.mjs: lower case, letters and digits only. */
export function plantMetaKey(name: string): string {
  return String(name).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export type PlantFuel = "lignite" | "hardCoal" | "gas" | "pumped" | "nuclear" | "oil" | "coalGas" | "hydro" | "waste" | "other";

/** Maps the ENTSO-E production type text ("Fossil Brown coal/Lignite", …) to a fuel group. */
export function plantFuel(type: string | null | undefined): PlantFuel {
  const t = String(type ?? "").toLowerCase();
  if (t.includes("lignite") || t.includes("brown coal")) return "lignite";
  if (t.includes("coal-derived")) return "coalGas";
  if (t.includes("hard coal")) return "hardCoal";
  if (t.includes("pumped")) return "pumped";
  if (t.includes("gas")) return "gas";
  if (t.includes("nuclear")) return "nuclear";
  if (t.includes("oil")) return "oil";
  if (t.includes("hydro")) return "hydro";
  if (t.includes("waste")) return "waste";
  return "other";
}

/** [startMs, endMs, "U" unplanned | "P" planned, available MW] */
export type PlantOutage = [number, number, "U" | "P", number | null];
export type PlantMeta = { name: string; type: string | null; nominal: number | null; site: string | null; outages: PlantOutage[] };
/** 30-day output of one unit (keyed by EIC); n = number of hourly values in the window. */
export type PlantStats = { name: string; n: number; mean?: number; max?: number; idle?: number };
export type PlantMetaDoc = {
  generatedAt: string;
  /** [startMs, endMs] of the stats window (ends at the latest published hour). */
  window?: [number, number] | null;
  plants: Record<string, PlantMeta>;
  stats?: Record<string, PlantStats>;
};

export type PlantSeriesStats = {
  meanMw: number;
  maxMw: number;
  energyMwh: number;
  idleShare: number;
  firstMs: number;
  lastMs: number;
  count: number;
};

/** Summary of a plant's points; energy integrates each value until the next point (max. one hour). */
export function plantSeriesStats(points: readonly { t: number; mw: number }[]): PlantSeriesStats | null {
  const valid = points.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.mw)).sort((a, b) => a.t - b.t);
  if (valid.length === 0) return null;
  let sum = 0;
  let max = -Infinity;
  let idle = 0;
  let energy = 0;
  valid.forEach((p, i) => {
    sum += p.mw;
    if (p.mw > max) max = p.mw;
    if (p.mw < 1) idle += 1;
    const next = valid[i + 1];
    const dtH = next ? Math.min(next.t - p.t, 3_600_000) / 3_600_000 : 1;
    energy += Math.max(0, p.mw) * dtH;
  });
  return {
    meanMw: sum / valid.length,
    maxMw: max,
    energyMwh: energy,
    idleShare: idle / valid.length,
    firstMs: valid[0]!.t,
    lastMs: valid[valid.length - 1]!.t,
    count: valid.length,
  };
}
