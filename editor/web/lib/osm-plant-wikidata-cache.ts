/** Runtime-Anreicherung aus dem Plant-Photo-Cache (OSM + MaStR-Index). */

export type OsmPlantWikidataEntry = {
  osm_id?: string;
  mastr_id?: string;
  wikidata?: string;
  wikipedia_url?: string;
  image_url?: string;
  image_credit?: string;
  image_license?: string;
  image_source_url?: string;
  image_license_url?: string;
  image_sha1?: string;
  photo_catalog_qid?: string;
  photo_catalog_plant_id?: string;
  photo_catalog_source_keys?: string[];
  image_provider?: string;
  image_kind?: string;
  image_acquired_at?: string;
  image_sha256?: string;
  image_review_run?: string;
  image_modifications?: string;
};

export type OsmPlantWikidataCacheFile = {
  version?: number;
  entries?: Record<string, OsmPlantWikidataEntry>;
  mastr_index?: Record<string, string>;
};

const CACHE_URL = "/data/osm-plant-wikidata-cache.json";

let cachePromise: Promise<LoadedPlantPhotoCache> | null = null;

export type LoadedPlantPhotoCache = {
  entries: Record<string, OsmPlantWikidataEntry>;
  mastrIndex: Record<string, string>;
};

type GridPlantPhotoIdentity = {
  entity_type: string;
  properties: Record<string, unknown>;
  admission?: { display_properties?: Record<string, unknown> | null } | null;
  observations: Array<{
    source_id: string;
    source_record_id: string;
    properties?: Record<string, unknown>;
  }>;
};

const GRID_PLANT_PHOTO_SOURCES = new Set([
  "world-gem-gipt-sites-2026-08",
  "world-wri-gppd",
]);

function explicitGridQid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^Q\d+$/i);
  return match ? match[0].toUpperCase() : null;
}

function httpUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function gridLicenseIsUsable(value: string): boolean {
  const license = value.trim();
  if (/(fair.?use|non.?free|copyrighted|all rights reserved|proprietary)/i.test(license)) return false;
  return /^(?:cc0(?:\s|$)|cc\s*by(?:\s*-\s*sa)?(?:\s|$)|public domain(?:\s|$)|pd(?:-|\s|$)|gfdl(?:\s|$)|free art license(?:\s|$)|fal(?:\s|$))/i.test(license);
}

function hasUsableGridPhotoMetadata(entry: OsmPlantWikidataEntry, explicitQid?: string, sourceKey?: string): boolean {
  if (entry.image_provider === "reviewed_geospatial_crop") {
    const reviewedLicenses = new Set([
      "CC BY 4.0", "Copernicus Sentinel data licence", "Public Domain with Attribution",
      "Datenlizenz Deutschland – Namensnennung 2.0", "Datenlizenz Deutschland – Zero 2.0",
      "Licence Ouverte / Open Licence 2.0", "Otvorena dozvola (Open License Croatia)",
      "Estonian Land and Spatial Development Board Open Data License",
      "Swiss federal geodata free reuse for all purposes with source attribution",
    ]);
    const plantId = entry.photo_catalog_plant_id ?? "";
    const qid = explicitGridQid(entry.wikidata);
    const plantQid = explicitGridQid(plantId);
    if (explicitQid && qid !== explicitQid) return false;
    if (plantQid && qid && plantQid !== qid) return false;
    if (!/^(?:Q\d+|osm:(?:node|way|relation)\/\d+|gem:L\d+|wri:[^\s:]+)$/.test(plantId)) return false;
    if (sourceKey && !entry.photo_catalog_source_keys?.includes(sourceKey)) return false;
    if (!sourceKey && !plantQid && !qid) return false;
    const sha = entry.image_sha256 ?? "";
    return entry.image_review_run === "plant-photo-expansion-20261018-round2"
      && /^[a-f0-9]{64}$/.test(sha)
      && [ `/data/plant-images-20261018-round2/${sha}.jpg`,
        `https://entsomonitor.web.app/data/plant-images-20261018-round2/${sha}.jpg` ].includes(entry.image_url ?? "")
      && ["aerial", "satellite"].includes(entry.image_kind ?? "")
      && reviewedLicenses.has(entry.image_license ?? "")
      && Boolean(entry.image_credit?.trim() && entry.image_license?.trim()
        && entry.image_modifications?.trim() && httpUrl(entry.image_source_url)
        && httpUrl(entry.image_license_url));
  }
  if (entry.image_provider === "copernicus_sentinel_2_l2a") {
    const sha1 = entry.image_sha1 ?? "";
    const plantId = entry.photo_catalog_plant_id ?? "";
    const qid = explicitGridQid(entry.wikidata);
    const catalogQid = explicitGridQid(plantId);
    if (catalogQid && qid && catalogQid !== qid) return false;
    if (explicitQid && qid !== explicitQid) return false;
    if (!/^(?:Q\d+|osm:(?:node|way|relation)\/\d+|gem:L\d+|wri:[^\s:]+)$/.test(plantId)) return false;
    if (sourceKey && !entry.photo_catalog_source_keys?.includes(sourceKey)) return false;
    if (!sourceKey && !explicitGridQid(plantId) && !qid) return false;
    const source = httpUrl(entry.image_source_url);
    const acquired = entry.image_acquired_at ?? "";
    return /^[a-f0-9]{40}$/.test(sha1)
      && entry.image_url === `/data/plant-images-20261017/${sha1}.jpg`
      && entry.image_kind === "satellite"
      && entry.image_license === "Copernicus Sentinel data licence"
      && entry.image_license_url === "https://cds.climate.copernicus.eu/licences/ec-sentinel"
      && /^\d{4}-\d{2}-\d{2}T/.test(acquired)
      && entry.image_credit === `Contains modified Copernicus Sentinel data ${acquired.slice(0, 4)}`
      && source?.hostname === "earth-search.aws.element84.com"
      && /^\/v1\/collections\/sentinel-2-l2a\/items\/S2[A-Z]_/.test(source.pathname);
  }
  if (typeof entry.image_url !== "string" || !httpUrl(entry.image_url)) return false;
  const catalogQid = explicitGridQid(entry.photo_catalog_qid);
  const entryQid = explicitGridQid(entry.wikidata);
  if (catalogQid && entryQid && catalogQid !== entryQid) return false;
  const identityQid = catalogQid ?? entryQid;
  if (explicitQid && identityQid && identityQid !== explicitQid) return false;
  const sha1 = typeof entry.image_sha1 === "string" ? entry.image_sha1.trim() : "";
  if (catalogQid && /^[a-f0-9]{40}$/i.test(sha1)) {
    return !explicitQid || catalogQid === explicitQid;
  }

  const sourceUrl = httpUrl(entry.image_source_url);
  const isCommonsFile = sourceUrl?.hostname === "commons.wikimedia.org"
    && /^\/wiki\/File(?::|%3a)/i.test(sourceUrl.pathname);
  const license = typeof entry.image_license === "string" ? entry.image_license.trim() : "";
  if (!isCommonsFile || !gridLicenseIsUsable(license)) {
    return false;
  }
  const licenseUrl = httpUrl(entry.image_license_url);
  return Boolean(licenseUrl || /^(public domain|pd(?:-[a-z0-9-]+)?|cc0)$/i.test(license));
}

/**
 * Resolve a grid plant photo only from a unique explicit Wikidata QID or an
 * exact record key for the two reviewed global plant sources. This deliberately
 * does not use proximity, names, or generic source aliases.
 */
export function lookupGridPlantPhoto(
  cache: LoadedPlantPhotoCache | null | undefined,
  entity: GridPlantPhotoIdentity,
): OsmPlantWikidataEntry | null {
  if (!cache || !["plant", "generator"].includes(entity.entity_type)) return null;

  const qids = new Set<string>();
  const propertySets = [entity.properties, entity.admission?.display_properties ?? {}];
  for (const observation of entity.observations) propertySets.push(observation.properties ?? {});
  for (const properties of propertySets) {
    for (const key of ["wikidata", "wikidata_qid"]) {
      const qid = explicitGridQid(properties[key]);
      if (qid) qids.add(qid);
    }
  }
  if (qids.size > 1) return null;

  const explicitQid = qids.values().next().value as string | undefined;
  if (explicitQid && cache.entries[explicitQid]
      && hasUsableGridPhotoMetadata(cache.entries[explicitQid], explicitQid)) {
    return cache.entries[explicitQid];
  }

  const sourceEntries = new Map<string, OsmPlantWikidataEntry>();
  for (const observation of entity.observations) {
    if (!GRID_PLANT_PHOTO_SOURCES.has(observation.source_id)) continue;
    const key = `${observation.source_id}:${observation.source_record_id}`;
    const entry = cache.entries[key];
    if (!entry) continue;
    const entryQid = explicitGridQid(entry.wikidata);
    if (explicitQid && entryQid && entryQid !== explicitQid) continue;
    if (!hasUsableGridPhotoMetadata(entry, explicitQid, key)) continue;
    sourceEntries.set(key, entry);
  }

  const uniqueEntries = new Map<string, OsmPlantWikidataEntry>();
  for (const entry of sourceEntries.values()) {
    const identity = `${entry.wikidata ?? ""}\u0000${entry.image_url ?? ""}`;
    uniqueEntries.set(identity, entry);
  }
  return uniqueEntries.size === 1 ? uniqueEntries.values().next().value ?? null : null;
}

export function osmIdFromTileProperty(rawId: unknown): string | null {
  if (rawId === null || rawId === undefined) return null;
  const s = String(rawId).trim();
  if (!s) return null;
  if (s.startsWith("osm:")) return s.slice(4);
  if (/^(node|way|relation)\/\d+$/i.test(s)) return s;
  return null;
}

export function mastrIdFromTileProperty(rawId: unknown): string | null {
  return mastrIdCandidatesFromTileProperty(rawId)[0] ?? null;
}

/**
 * Alle EinheitMastrNummern/PyPSA-IDs eines Tile-Feature-`id`. Bei Einzelanlagen
 * genau eine ID; bei Blöcke-Clustern (`c:`/`wf:`/`sf:` — mehrere Kraftwerksblöcke
 * am selben Standort) ALLE Block-IDs, da ein Foto-Link oft nur bei einem einzelnen
 * Block hinterlegt ist (Namens-/Geo-Match trifft nicht jeden Block gleich gut),
 * aber für den ganzen Standort gilt.
 */
export function mastrIdCandidatesFromTileProperty(rawId: unknown): string[] {
  if (rawId === null || rawId === undefined) return [];
  const s = String(rawId).trim();
  if (!s) return [];
  if (s.startsWith("SEE") || s.startsWith("ppm:")) return [s];
  if (s.startsWith("c:") || s.startsWith("wf:") || s.startsWith("sf:")) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of s.split(",")) {
      const id = part.replace(/^[^:]+:/, "").trim();
      if (id.startsWith("SEE") && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }
  return [];
}

function lookupEntry(
  cache: LoadedPlantPhotoCache,
  properties: Record<string, unknown>,
): OsmPlantWikidataEntry | null {
  // Legacy tiles can carry the same explicit global-source key as grid records.
  // Resolve only a full typed identity; never infer a plant from a bare number.
  const nativeId = typeof properties.id === "string" ? properties.id : "";
  const nativeKey = nativeId.startsWith("gem:L")
    ? `world-gem-gipt-sites-2026-08:${nativeId.slice(4)}`
    : nativeId.startsWith("wri:") ? `world-wri-gppd:${nativeId.slice(4)}` : nativeId;
  if (/^(?:world-gem-gipt-sites-2026-08:L\d+|world-wri-gppd:[^\s:]+)$/.test(nativeKey)) {
    const nativeEntry = cache.entries[nativeKey];
    if (nativeEntry && hasUsableGridPhotoMetadata(nativeEntry, undefined, nativeKey)) return nativeEntry;
  }
  const osmId = osmIdFromTileProperty(properties.id);
  if (osmId) {
    const direct = cache.entries[osmId];
    if (direct) return direct;
  }

  for (const mastrId of mastrIdCandidatesFromTileProperty(properties.id)) {
    const direct = cache.entries[mastrId];
    if (direct) return direct;
    const mappedOsm = cache.mastrIndex[mastrId];
    if (mappedOsm && cache.entries[mappedOsm]) return cache.entries[mappedOsm];
  }

  const wikidataRaw = properties.wikidata ?? properties.wikidata_qid;
  if (typeof wikidataRaw === "string" && wikidataRaw.trim()) {
    const qid = wikidataRaw.trim().toUpperCase().replace(/^Q?/, "Q");
    const byQid = cache.entries[qid];
    if (byQid) return byQid;
  }

  return null;
}

export function mergeOsmPlantWikidataCache(
  properties: Record<string, unknown>,
  cache: LoadedPlantPhotoCache | null | undefined,
): Record<string, unknown> {
  if (!cache) return properties;

  const entry = lookupEntry(cache, properties);
  if (!entry) return properties;

  const merged = { ...properties };
  const photoKeys = [
    "image_url",
    "image_credit",
    "image_license",
    "image_source_url",
    "image_license_url",
    "image_sha1",
    "photo_catalog_qid",
    "photo_catalog_plant_id",
    "photo_catalog_source_keys",
    "image_provider",
    "image_kind",
    "image_acquired_at",
    "image_sha256",
    "image_review_run",
    "image_modifications",
  ] as const;
  const existingImageUrl = typeof merged.image_url === "string" && merged.image_url
    ? merged.image_url
    : null;
  const cacheImageUrl = typeof entry.image_url === "string" && entry.image_url
    ? entry.image_url
    : null;

  if (cacheImageUrl && (!existingImageUrl || existingImageUrl === cacheImageUrl)) {
    const cacheSelectsPhoto = !existingImageUrl;
    if (cacheSelectsPhoto) {
      for (const key of photoKeys) delete merged[key];
    }
    for (const key of photoKeys) {
      const value = entry[key];
      if (value && (cacheSelectsPhoto || !merged[key])) merged[key] = value;
    }
  }

  for (const key of ["wikidata", "wikipedia_url"] as const) {
    const value = entry[key];
    if (value && !merged[key]) merged[key] = value;
  }
  return merged;
}

export function loadOsmPlantWikidataCache(): Promise<LoadedPlantPhotoCache> {
  if (!cachePromise) {
    cachePromise = fetch(CACHE_URL)
      .then(async (res) => {
        if (!res.ok) return { entries: {}, mastrIndex: {} };
        const data = (await res.json()) as OsmPlantWikidataCacheFile;
        return {
          entries: data.entries ?? {},
          mastrIndex: data.mastr_index ?? {},
        };
      })
      .catch(() => ({ entries: {}, mastrIndex: {} }));
  }
  return cachePromise;
}

const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const ALLOWED_LICENSE_RE =
  /(cc0|cc-?by|cc-?by-?sa|public domain|pd-|gfdl|free art license|fal)/i;
const BLOCKED_LICENSE_RE = /(fair.?use|non.?free|copyrighted|all rights reserved|proprietary)/i;

/** In-memory Cache pro Session — vermeidet Doppel-Requests bei erneutem Klick. */
const livePhotoCache = new Map<string, Promise<OsmPlantWikidataEntry | null>>();

function licenseAllowed(shortName: string, restrictions: string): boolean {
  const combined = `${shortName} ${restrictions}`.trim();
  if (!combined) return false;
  if (BLOCKED_LICENSE_RE.test(combined)) return false;
  return ALLOWED_LICENSE_RE.test(combined);
}

type WdEntity = {
  claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>>;
  sitelinks?: Record<string, { title?: string }>;
  labels?: Record<string, { value?: string }>;
};

function p18Filename(entity: WdEntity): string {
  const p18 = entity.claims?.P18?.[0];
  const value = p18?.mainsnak?.datavalue?.value;
  return typeof value === "string" ? value.trim() : "";
}

function pickWikipedia(entity: WdEntity): { lang: string; title: string } | null {
  const sitelinks = entity.sitelinks ?? {};
  for (const [key, link] of Object.entries(sitelinks)) {
    if (key.endsWith("wiki") && key !== "commonswiki" && link.title) {
      return { lang: key.slice(0, -4), title: link.title };
    }
  }
  return null;
}

async function commonsThumb(filename: string): Promise<Partial<OsmPlantWikidataEntry> | null> {
  const title = filename.startsWith("File:") ? filename : `File:${filename}`;
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    prop: "imageinfo",
    titles: title,
    iiprop: "url|extmetadata",
    iiurlwidth: "800",
  });
  const res = await fetch(`${COMMONS_API}?${params}`);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    query?: { pages?: Record<string, { imageinfo?: Array<Record<string, unknown>> }> };
  };
  const pages = data.query?.pages ?? {};
  for (const page of Object.values(pages)) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const meta = (info.extmetadata ?? {}) as Record<string, { value?: string }>;
    const licenseShort = meta.LicenseShortName?.value ?? "";
    const restrictions = meta.Restrictions?.value ?? "";
    if (!licenseAllowed(licenseShort, restrictions)) return null;
    const thumb = String(info.thumburl ?? info.url ?? "");
    if (!thumb) return null;
    const artist = String(meta.Artist?.value ?? "")
      .replace(/<[^>]+>/g, "")
      .trim();
    const sourceUrl = String(info.descriptionurl ?? "").trim();
    const licenseUrl = String(meta.LicenseUrl?.value ?? "").trim();
    return {
      image_url: thumb,
      image_credit: (artist || "Wikimedia Commons").slice(0, 240),
      image_license: licenseShort.slice(0, 120),
      image_source_url:
        sourceUrl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
      ...(licenseUrl ? { image_license_url: licenseUrl } : {}),
    };
  }
  return null;
}

/**
 * Löst ein Wikidata-QID direkt im Browser zu Bild/Wikipedia-Link auf — ohne eigenen
 * Server-Proxy. Die MediaWiki-API (Wikidata + Commons) unterstützt CORS via `origin=*`,
 * daher funktioniert das auch im statischen Export (`output: "export"`), anders als eine
 * eigene Next-API-Route (die dort keine dynamischen Segmente rendern kann).
 */
async function fetchWikidataPhotoLiveUncached(qid: string): Promise<OsmPlantWikidataEntry | null> {
  try {
    const entityParams = new URLSearchParams({
      action: "wbgetentities",
      format: "json",
      origin: "*",
      props: "claims|sitelinks|labels",
      ids: qid,
    });
    const res = await fetch(`${WIKIDATA_API}?${entityParams}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { entities?: Record<string, WdEntity & { missing?: unknown }> };
    const entity = data.entities?.[qid];
    if (!entity || entity.missing !== undefined) return null;

    const wiki = pickWikipedia(entity);
    const wikipedia_url = wiki
      ? `https://${wiki.lang}.wikipedia.org/wiki/${encodeURIComponent(wiki.title.replace(/ /g, "_"))}`
      : "";

    const filename = p18Filename(entity);
    const image = filename ? await commonsThumb(filename).catch(() => null) : null;

    const entry: OsmPlantWikidataEntry = { wikidata: qid, wikipedia_url };
    if (image) Object.assign(entry, image);
    return entry;
  } catch {
    return null;
  }
}

export function fetchWikidataPhotoLive(qid: string): Promise<OsmPlantWikidataEntry | null> {
  const normalized = qid.trim().toUpperCase().replace(/^Q?/, "Q");
  if (!/^Q\d+$/.test(normalized)) return Promise.resolve(null);
  let cached = livePhotoCache.get(normalized);
  if (!cached) {
    cached = fetchWikidataPhotoLiveUncached(normalized);
    livePhotoCache.set(normalized, cached);
  }
  return cached;
}

export function wikidataQidFromProperties(properties: Record<string, unknown>): string | null {
  const raw = properties.wikidata ?? properties.wikidata_qid;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const qid = raw.trim().toUpperCase().replace(/^Q?/, "Q");
  return /^Q\d+$/.test(qid) ? qid : null;
}
