import { operationText, type OperationKey } from "@/lib/i18n/operations";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { Geometry } from "geojson";
import type { ExpressionSpecification, FilterSpecification } from "maplibre-gl";
import { isRetiredMapEntity } from "./power-map-generation-visibility";
import { parsePowerMapRenderProfile, type NativePowerMapRenderProfile } from "./power-map-release-protocol";
import { fetchGridFirestorePayload, getGridFirestoreProjectId, gridFirestoreEntityUrl, type GridFirestoreContent } from "./grid-firestore-details";
import { gridTransportArchiveUrl } from "./grid-archive-url";
import { parseGridStaticSearchTransport, searchStaticGridEntities, type GridStaticSearchConfig } from "./grid-static-search";
import { registerGridNetworkGeometryTransport } from "./grid-network-geometry";

export type GridObservation = {
  source_id: string;
  source_record_id: string;
  source_name?: string;
  license?: unknown;
  attribution?: unknown;
  evidence_urls?: unknown[];
  raw?: unknown;
  properties?: Record<string, unknown>;
  geometry?: Geometry | null;
  observed_at?: string;
};

export type GridFieldAlternative = {
  value: unknown;
  source_id: string;
  source_record_id: string;
  context?: unknown;
  role?: string;
  raw_field?: string;
  raw_value?: unknown;
  selected: boolean;
};

export type GridDisplayProvenance = {
  value?: unknown;
  source_id?: string;
  source_record_id?: string;
  context?: unknown;
  selection_reason: string;
  alternatives: GridFieldAlternative[];
  conflict: boolean;
  context_difference?: boolean;
};

export type GridRelatedEntity = {
  canonical_id: string;
  name: string;
  entity_type: string;
  shared_identifiers: { namespace: string; value: string }[];
};

export type GridAdmission = {
  status: string;
  map_eligible: boolean;
  added_fields: Record<string, unknown>;
  conflicts: unknown[];
  reasons: unknown[];
  display_properties: Record<string, unknown> | null;
  display_provenance?: Record<string, GridDisplayProvenance>;
  policy_version?: string;
};

export type GridRenderGroup = {
  member_count: number;
  offset: number;
  limit: number;
  has_more: boolean;
  members: { canonical_id: string; name: string; power_kw: number; energy_type: string; source_ids: string[] }[];
  sources: { source_id: string; source_name?: string; license?: unknown; attribution?: unknown; evidence_urls?: unknown[] }[];
};

export type GridSiteParent = {
  canonical_id: string;
  name: string;
  power_kw: number;
  energy_type: string;
  relationship: string;
  source_coverage_scope: "parent_site_only";
  capacity_evidence: Record<string, unknown>;
  sources: GridRenderGroup["sources"];
};

export type GridEntity = {
  canonical_id: string;
  entity_type: string;
  name: string;
  geometry: Geometry | null;
  properties: Record<string, unknown>;
  observations: GridObservation[];
  matches: unknown[];
  quality_flags: unknown[];
  related_entities: GridRelatedEntity[];
  admission: GridAdmission | null;
  render_group?: GridRenderGroup;
  site_parents?: GridSiteParent[];
  detail_content?: GridFirestoreContent;
};

export type GridSearchHit = {
  canonical_id: string;
  name: string;
  entity_type: string;
  lon: number;
  lat: number;
  properties: Record<string, unknown>;
  source_ids: string[];
};

export type GridSourceFilterOption = { id: string; name: string; feature_count: number };
export type GridSourceCredit = { id: string; name: string; license?: unknown; attribution?: unknown; evidence_urls: unknown[]; observed_at?: string };

export type GridRelease = {
  release_id: string; tile_url: string; source_count: number | null; partial: boolean; stale_source_count: number;
  source_filters: GridSourceFilterOption[];
  source_registry: GridSourceCredit[];
  admission: { new_assets: number; enriched_entities: number; withheld_entities: number } | null;
  map_render_profile?: NativePowerMapRenderProfile;
};

const SUPPLEMENT_FILTER: FilterSpecification = ["in", ["get", "admission_status"], ["literal", ["new_asset", "enriched"]]];
const SOURCE_FILTER_VARIABLE = "grid_selected_source_ids";
// At most four explicitly loaded immutable releases; ordinary backend search is unchanged.
const staticSearchConfigs = new Map<string, GridStaticSearchConfig>();

/** IDs are identifiers, never human labels or substring/prefix matches. */
export function gridSourceIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
    typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,255}$/.test(id)))].sort() : [];
}

export function parseGridSourceSelection(value: string | null): string[] {
  return gridSourceIds(value?.split(",") ?? []);
}

export function gridSourceMatches(sourceIds: readonly string[], selected: readonly string[]): boolean {
  return selected.length === 0 || selected.some((id) => sourceIds.includes(id));
}

/** MVT stores source_ids as a JSON-array string. Quoted tokens match exact IDs. */
export function gridSourceFilter(base: FilterSpecification | null | undefined, selected: readonly string[]): FilterSpecification | null {
  const strip = (filter: FilterSpecification): FilterSpecification | null => {
    if (Array.isArray(filter) && filter[0] === "let" && filter[1] === SOURCE_FILTER_VARIABLE) return null;
    if (!Array.isArray(filter) || filter[0] !== "all") return filter;
    const parts = (filter.slice(1) as FilterSpecification[]).map(strip).filter((part): part is FilterSpecification => part !== null);
    return parts.length === 0 ? null : parts.length === 1 ? parts[0] : ["all", ...parts] as FilterSpecification;
  };
  const retained = base == null ? null : strip(base);
  const ids = gridSourceIds(selected);
  if (!ids.length) return retained;
  const alternatives = ids.map((id): ExpressionSpecification => ["in", JSON.stringify(id), ["var", SOURCE_FILTER_VARIABLE]]);
  const predicate: FilterSpecification = ["let", SOURCE_FILTER_VARIABLE, ["string", ["get", "source_ids"], ""], ["any", ...alternatives]];
  return retained == null ? predicate : ["all", retained, predicate] as FilterSpecification;
}

export function isGridSupplement(status: unknown): boolean {
  return status === "new_asset" || status === "enriched";
}

/** Add/remove only our admission predicate; retain geometry, voltage and technology filters. */
export function gridSupplementFilter(base: FilterSpecification | null | undefined, onlySupplements: boolean): FilterSpecification | null {
  const strip = (filter: FilterSpecification): FilterSpecification | null => {
    if (JSON.stringify(filter) === JSON.stringify(SUPPLEMENT_FILTER)) return null;
    if (!Array.isArray(filter) || filter[0] !== "all") return filter;
    const parts = (filter.slice(1) as FilterSpecification[]).map(strip).filter((part): part is FilterSpecification => part !== null);
    return parts.length === 0 ? null : parts.length === 1 ? parts[0] : ["all", ...parts] as FilterSpecification;
  };
  const retained = base == null ? null : strip(base);
  return onlySupplements ? retained !== null ? ["all", retained, SUPPLEMENT_FILTER] as FilterSpecification : SUPPLEMENT_FILTER : retained;
}

export function gridEntityOrigins(entity: Pick<GridEntity, "observations" | "admission" | "render_group">): { id: string; label: string }[] {
  const origins = new Map<string, string>();
  for (const source of entity.render_group?.sources ?? []) origins.set(source.source_id, source.source_name || source.source_id);
  for (const observation of entity.observations) origins.set(observation.source_id, observation.source_name || observation.source_id);
  for (const entry of Object.values(entity.admission?.added_fields ?? {})) {
    if (isRecord(entry) && typeof entry.source_id === "string" && !origins.has(entry.source_id)) origins.set(entry.source_id, entry.source_id);
  }
  return [...origins].map(([id, label]) => ({ id, label }));
}

/** Direct env access is required for Next's NEXT_PUBLIC build-time substitution. */
export function getGridDataBaseUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_GRID_DATA_BASE_URL?.trim();
  if (!value) return null;
  if (/^\/map-data\/releases\/[A-Za-z0-9][A-Za-z0-9_-]{0,159}\/?$/.test(value)) return value.replace(/\/$/, "");
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("NEXT_PUBLIC_GRID_DATA_BASE_URL must be an HTTP(S) base URL without credentials, query or fragment.");
  }
  return url.href.replace(/\/+$/, "");
}

export function gridCanonicalId(properties: Record<string, unknown>): string | null {
  if (typeof properties.canonical_id === "string" && properties.canonical_id.trim()) {
    return properties.canonical_id.trim();
  }
  return typeof properties.id === "string" && properties.id.startsWith("grid:") && properties.id.length > 5
    ? properties.id.slice(5)
    : null;
}

export function gridEntityUrl(canonicalId: string, releaseId?: string): string | null {
  if (getGridFirestoreProjectId()) return gridFirestoreEntityUrl(canonicalId, releaseId);
  const base = getGridDataBaseUrl();
  const query = releaseId ? `?${new URLSearchParams({ release: releaseId })}` : "";
  return base ? `${base}/entities/${encodeURIComponent(canonicalId)}.json${query}` : null;
}

/** In Firestore mode ordinary network features need no document read, including no billed missing-document read. */
export function gridFeatureHasDetailDocument(properties: Record<string, unknown>): boolean {
  return properties.detail_document === true || properties.detail_document === 1 || properties.detail_document === "true" ||
    ["plant", "generator", "storage"].includes(String(properties.entity_type ?? "")) ||
    (properties.entity_type === "aggregate" && ["plant", "generator", "storage"].includes(String(properties.legacy_entity_type ?? ""))) ||
    /^rg_[a-f0-9]{64}$/.test(gridCanonicalId(properties) ?? "");
}

export function gridTileSourceCredits(properties: Record<string, unknown>, registry: readonly GridSourceCredit[]): GridSourceCredit[] {
  let ids: unknown = properties.source_ids;
  if (typeof ids === "string") {
    try { ids = JSON.parse(ids); } catch { ids = []; }
  }
  const sources = new Map(registry.map((source) => [source.id, source]));
  const selected = gridSourceIds(ids);
  // These are source-filter groups, not extra observations alongside their provider.
  const providerIds = selected.filter((id) => sources.has(id) ||
    !(id === "osm" && selected.some((other) => other.startsWith("osm-region-"))) &&
    !(id === "mastr" && selected.includes("de-mastr-full-public-export")));
  return providerIds.map((id) => sources.get(id) ?? { id, name: id, evidence_urls: [] });
}

function parseRenderGroup(value: unknown, canonicalId: string): GridRenderGroup | undefined {
  if (value == null) return undefined;
  const invalid = () => { throw new Error("grid_entity_invalid_render_group"); };
  if (!isRecord(value) || !/^rg_[a-f0-9]{64}$/.test(canonicalId)) return invalid();
  const count = nonnegativeCount(value.member_count), offset = nonnegativeCount(value.offset), limit = nonnegativeCount(value.limit);
  if (count === null || count < 2 || offset === null || offset > count || limit === null || limit < 1 || limit > 200 ||
    !Array.isArray(value.members) || value.members.length > limit || value.members.length !== Math.min(limit, count - offset) ||
    !Array.isArray(value.sources) || typeof value.has_more !== "boolean" || value.has_more !== (offset + value.members.length < count)) return invalid();
  const members: GridRenderGroup["members"] = [];
  for (const member of value.members) {
    if (!isRecord(member) || typeof member.canonical_id !== "string" || !member.canonical_id.trim() || member.canonical_id.startsWith("rg_") ||
      typeof member.power_kw !== "number" || !Number.isFinite(member.power_kw) || member.power_kw <= 0 || typeof member.energy_type !== "string") return invalid();
    if (members.some((other) => other.canonical_id === member.canonical_id)) return invalid();
    members.push({ canonical_id: member.canonical_id, name: typeof member.name === "string" ? member.name : member.canonical_id,
      power_kw: member.power_kw, energy_type: member.energy_type, source_ids: gridSourceIds(member.source_ids) });
  }
  const sources: GridRenderGroup["sources"] = [];
  for (const source of value.sources) {
    if (!isRecord(source) || gridSourceIds([source.source_id]).length !== 1) return invalid();
    sources.push({ source_id: source.source_id as string, ...(typeof source.source_name === "string" ? { source_name: source.source_name } : {}),
      ...(source.license !== undefined ? { license: source.license } : {}), ...(source.attribution !== undefined ? { attribution: source.attribution } : {}),
      ...(Array.isArray(source.evidence_urls) ? { evidence_urls: source.evidence_urls } : {}) });
  }
  return { member_count: count, offset, limit, has_more: value.has_more, members, sources };
}

function parseSiteParents(value: unknown, canonicalId: string): GridSiteParent[] {
  if (!Array.isArray(value)) throw new Error("grid_entity_invalid_site_parents");
  const parents: GridSiteParent[] = [];
  const seen = new Set<string>();
  for (const parent of value) {
    if (!isRecord(parent) || typeof parent.canonical_id !== "string" || !parent.canonical_id.trim() || parent.canonical_id === canonicalId ||
      seen.has(parent.canonical_id) || parent.source_coverage_scope !== "parent_site_only" ||
      typeof parent.power_kw !== "number" || !Number.isFinite(parent.power_kw) || parent.power_kw <= 0 ||
      !Array.isArray(parent.sources)) throw new Error("grid_entity_invalid_site_parents");
    const sources: GridRenderGroup["sources"] = parent.sources.map((source) => {
      if (!isRecord(source) || gridSourceIds([source.source_id]).length !== 1) throw new Error("grid_entity_invalid_site_parents");
      return { source_id: source.source_id as string, ...(typeof source.source_name === "string" ? { source_name: source.source_name } : {}),
        ...(source.license !== undefined ? { license: source.license } : {}),
        ...(source.attribution !== undefined ? { attribution: source.attribution } : {}),
        ...(Array.isArray(source.evidence_urls) ? { evidence_urls: source.evidence_urls } : {}) };
    });
    seen.add(parent.canonical_id);
    parents.push({ canonical_id: parent.canonical_id, name: typeof parent.name === "string" ? parent.name : parent.canonical_id,
      power_kw: parent.power_kw, energy_type: typeof parent.energy_type === "string" ? parent.energy_type : "",
      relationship: typeof parent.relationship === "string" ? parent.relationship : "",
      source_coverage_scope: "parent_site_only", capacity_evidence: isRecord(parent.capacity_evidence) ? parent.capacity_evidence : {}, sources });
  }
  return parents;
}

export function safeGridSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonnegativeCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function parseAdmission(value: unknown): GridAdmission | null {
  if (!isRecord(value) || typeof value.status !== "string") return null;
  const details = isRecord(value.details) ? value.details : value;
  return {
    status: value.status, map_eligible: details.map_eligible === true,
    added_fields: isRecord(details.added_fields) ? details.added_fields : {},
    conflicts: Array.isArray(details.conflicts) ? details.conflicts : [],
    reasons: Array.isArray(details.reasons) ? details.reasons : [],
    display_properties: isRecord(details.display_properties) ? details.display_properties : null,
    ...(isRecord(details.display_provenance) ? { display_provenance: Object.fromEntries(
      Object.entries(details.display_provenance).flatMap(([field, entry]): [string, GridDisplayProvenance][] => {
        if (!isRecord(entry) || !Array.isArray(entry.alternatives)) return [];
        return [[field, {
          ...(Object.hasOwn(entry, "value") ? { value: entry.value } : {}),
          ...(typeof entry.source_id === "string" ? { source_id: entry.source_id } : {}),
          ...(typeof entry.source_record_id === "string" ? { source_record_id: entry.source_record_id } : {}),
          ...(Object.hasOwn(entry, "context") ? { context: entry.context } : {}),
          selection_reason: typeof entry.selection_reason === "string" ? entry.selection_reason : "",
          alternatives: entry.alternatives.flatMap((alternative): GridFieldAlternative[] => {
            if (!isRecord(alternative) || !Object.hasOwn(alternative, "value") || typeof alternative.source_id !== "string" || typeof alternative.source_record_id !== "string") return [];
            return [{ value: alternative.value, source_id: alternative.source_id, source_record_id: alternative.source_record_id,
              ...(Object.hasOwn(alternative, "context") ? { context: alternative.context } : {}),
              ...(typeof alternative.raw_field === "string" ? { raw_field: alternative.raw_field } : {}),
              ...(Object.hasOwn(alternative, "raw_value") ? { raw_value: alternative.raw_value } : {}),
              ...(typeof alternative.role === "string" ? { role: alternative.role } : {}), selected: alternative.selected === true }];
          }),
          conflict: entry.conflict === true,
          ...(typeof entry.context_difference === "boolean" ? { context_difference: entry.context_difference } : {}),
        }]];
      }),
    ) } : {}),
    ...(typeof details.policy_version === "string" ? { policy_version: details.policy_version } : {}),
  };
}

export function gridAdmissionLabel(status: string | undefined, locale: SupportedLocale): string {
  const labels: Record<string, OperationKey> = {
    baseline: "gridAdmissionBaseline",
    enriched: "gridAdmissionEnriched",
    new_asset: "gridAdmissionNewAsset",
    redundant: "gridAdmissionRedundant",
    review: "gridAdmissionReview",
    baseline_missing: "gridAdmissionBaselineMissing",
    unlocated: "gridAdmissionUnlocated",
  };
  return operationText(labels[status ?? ""] ?? "gridAdmissionUnknown", undefined, locale);
}

/** Resolve a single immutable tile archive before MapLibre starts range requests. */
export async function fetchGridRelease(signal?: AbortSignal): Promise<GridRelease> {
  const base = getGridDataBaseUrl();
  if (!base) throw new Error("grid_backend_not_configured");
  const response = await fetch(`${base}/manifest.json`, { signal, credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error(`grid_manifest_http_${response.status}`);
  const value: unknown = await response.json();
  if (!isRecord(value) || typeof value.release_id !== "string" || !/^[A-Za-z0-9_-]+$/.test(value.release_id)) {
    throw new Error("grid_manifest_invalid_release");
  }
  const baseUrl = new URL(base, typeof window === "undefined" ? "https://powermonitor.net" : window.location.origin);
  const staticRelease = /^\/map-data\/releases\/([A-Za-z0-9][A-Za-z0-9_-]{0,159})\/?$/.exec(baseUrl.pathname)?.[1];
  if (staticRelease && staticRelease !== value.release_id) throw new Error("grid_manifest_release_path_mismatch");
  const expectedSuffix = `/releases/${encodeURIComponent(value.release_id)}/power.pmtiles`;
  let tile: URL;
  if (value.tile_transport !== undefined) {
    const allowed = gridTransportArchiveUrl(value.tile_transport, value.release_id);
    if (value.tile_url !== undefined && value.tile_url !== allowed) throw new Error("grid_manifest_mutable_or_foreign_tile_url");
    tile = new URL(allowed);
  } else {
    tile = new URL(typeof value.tile_url === "string" ? value.tile_url : `${base}${expectedSuffix}`, `${baseUrl.href.replace(/\/$/, "")}/`);
    if (tile.origin !== baseUrl.origin || tile.username || tile.password || tile.href.includes("?") || tile.href.includes("#") || !tile.pathname.endsWith(expectedSuffix)) {
      throw new Error("grid_manifest_mutable_or_foreign_tile_url");
    }
  }
  const admission = isRecord(value.admission) ? value.admission : null;
  const statuses = admission && isRecord(admission.by_status) ? admission.by_status : null;
  const mapped = isRecord(value.counts) && isRecord(value.counts.map_by_admission_status) ? value.counts.map_by_admission_status : null;
  const withheld = isRecord(value.counts) ? nonnegativeCount(value.counts.withheld_entities) : null;
  const assessed = admission ? nonnegativeCount(admission.entities) : null;
  const eligible = admission ? nonnegativeCount(admission.map_eligible_entities) : null;
  const renderProfile = parsePowerMapRenderProfile(value.map_render_profile);
  if (value.search_transport !== undefined) {
    const config = parseGridStaticSearchTransport(value.search_transport, value.release_id, base);
    staticSearchConfigs.delete(base); staticSearchConfigs.set(base, config);
    while (staticSearchConfigs.size > 4) staticSearchConfigs.delete(staticSearchConfigs.keys().next().value!);
  } else staticSearchConfigs.delete(base);
  if (value.network_geometry_transport !== undefined) {
    registerGridNetworkGeometryTransport(value.release_id, base, value.network_geometry_transport);
  }
  return {
    release_id: value.release_id, tile_url: tile.href,
    ...(renderProfile ? { map_render_profile: renderProfile } : {}),
    source_filters: Array.isArray(value.source_filters) ? [...new Map(value.source_filters.flatMap((row): [string, GridSourceFilterOption][] => {
      if (!isRecord(row) || gridSourceIds([row.id]).length !== 1 || typeof row.name !== "string" || !row.name.trim()) return [];
      const count = nonnegativeCount(row.feature_count);
      return count === null ? [] : [[row.id as string, { id: row.id as string, name: row.name, feature_count: count }]];
    })).values()] : [],
    source_count: Array.isArray(value.sources) ? value.sources.length : null,
    source_registry: Array.isArray(value.sources) ? [...new Map(value.sources.flatMap((source): [string, GridSourceCredit][] => {
      if (!isRecord(source) || gridSourceIds([source.id]).length !== 1) return [];
      const id = source.id as string;
      return [[id, { id, name: typeof source.name === "string" && source.name.trim() ? source.name : id,
        ...(source.license !== undefined ? { license: source.license } : {}),
        ...(source.attribution !== undefined ? { attribution: source.attribution } : {}),
        ...(typeof source.observed_at === "string" ? { observed_at: source.observed_at } : {}),
        evidence_urls: Array.isArray(source.evidence_urls) ? source.evidence_urls : [] }]];
    })).values()] : [],
    partial: Array.isArray(value.sources) && value.sources.some((source) => isRecord(source) && source.partial === true),
    stale_source_count: Array.isArray(value.sources) ? value.sources.filter((source) => isRecord(source) && source.latest_attempt_failed === true).length : 0,
    admission: statuses ? {
      new_assets: nonnegativeCount((mapped ?? statuses).new_asset) ?? 0,
      enriched_entities: nonnegativeCount((mapped ?? statuses).enriched) ?? 0,
      withheld_entities: withheld ?? (assessed !== null && eligible !== null ? Math.max(0, assessed - eligible) : 0),
    } : null,
  };
}

export async function fetchGridEntity(canonicalId: string, signal?: AbortSignal, releaseId?: string, membersPage?: { offset: number; limit: number }, options?: { complete?: boolean }): Promise<GridEntity> {
  if (membersPage) {
    if (!Number.isSafeInteger(membersPage.offset) || membersPage.offset < 0 || !Number.isSafeInteger(membersPage.limit) || membersPage.limit < 1 || membersPage.limit > 200) throw new Error("grid_entity_invalid_members_page");
  }
  let value: unknown;
  let detailContent: GridFirestoreContent | undefined;
  if (getGridFirestoreProjectId()) {
    let payload = await fetchGridFirestorePayload(canonicalId, releaseId, signal, options?.complete);
    // Very large groups may have only their first members in the initial overview.
    // An explicit page request beyond that overview retrieves the preserved original.
    if (membersPage && !payload.content.complete && isRecord(payload.value) && isRecord(payload.value.render_group) &&
        Array.isArray(payload.value.render_group.members) &&
        membersPage.offset + membersPage.limit > payload.value.render_group.members.length &&
        payload.value.render_group.members.length < Number(payload.value.render_group.member_count)) {
      payload = await fetchGridFirestorePayload(canonicalId, releaseId, signal, true);
    }
    value = payload.value;
    detailContent = payload.content;
    // Stored groups contain the complete member list. Page it locally instead of issuing a query.
    if (isRecord(value) && isRecord(value.render_group) && Array.isArray(value.render_group.members)) {
      const group = value.render_group;
      const members = value.render_group.members;
      const offset = membersPage?.offset ?? 0, limit = membersPage?.limit ?? 100;
      const count = nonnegativeCount(group.member_count);
      if (count === null || count < 2 || members.length > count || (detailContent.complete && members.length !== count) || offset > count) throw new Error("grid_entity_invalid_render_group");
      value = { ...value, render_group: { ...group, offset, limit, members: members.slice(offset, offset + limit), has_more: offset + limit < count } };
    }
  } else {
    let url = gridEntityUrl(canonicalId, releaseId);
    if (!url) throw new Error("grid_backend_not_configured");
    if (membersPage) {
    const paginated = new URL(url);
    paginated.searchParams.set("members_offset", String(membersPage.offset));
    paginated.searchParams.set("members_limit", String(membersPage.limit));
    url = paginated.href;
    }
    // An explicit immutable release also pins the complete source/detail payload.
    const pinnedRelease = typeof releaseId === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/.test(releaseId);
    const response = await fetch(url, { signal, credentials: "omit", cache: pinnedRelease ? "force-cache" : "no-store" });
    if (!response.ok) throw new Error(`grid_entity_http_${response.status}`);
    value = await response.json();
  }
  if (!isRecord(value) || value.canonical_id !== canonicalId || !isRecord(value.properties) || !Array.isArray(value.observations)) {
    throw new Error("grid_entity_invalid_response");
  }
  if (!value.observations.every((o) => isRecord(o) && typeof o.source_id === "string" && typeof o.source_record_id === "string")) {
    throw new Error("grid_entity_invalid_observations");
  }
  return {
    canonical_id: canonicalId,
    name: typeof value.name === "string" ? value.name : canonicalId,
    entity_type: typeof value.entity_type === "string" ? value.entity_type : "",
    geometry: isRecord(value.geometry) ? value.geometry as unknown as Geometry : null,
    properties: value.properties,
    observations: value.observations as GridObservation[],
    matches: Array.isArray(value.matches) ? value.matches : [],
    quality_flags: Array.isArray(value.quality_flags) ? value.quality_flags : [],
    admission: parseAdmission(value.admission),
    ...(detailContent ? { detail_content: detailContent } : {}),
    ...(value.render_group !== undefined ? { render_group: parseRenderGroup(value.render_group, canonicalId) } : {}),
    ...(value.site_parents !== undefined ? { site_parents: parseSiteParents(value.site_parents, canonicalId) } : {}),
    related_entities: Array.isArray(value.related_entities) ? value.related_entities.flatMap((row): GridRelatedEntity[] => {
      if (!isRecord(row) || typeof row.canonical_id !== "string" || !row.canonical_id.trim() || row.canonical_id === canonicalId || !Array.isArray(row.shared_identifiers)) return [];
      const identifiers = row.shared_identifiers.flatMap((identifier): GridRelatedEntity["shared_identifiers"] =>
        isRecord(identifier) && typeof identifier.namespace === "string" && identifier.namespace.trim() && typeof identifier.value === "string" && identifier.value.trim()
          ? [{ namespace: identifier.namespace, value: identifier.value }] : []);
      if (!identifiers.length) return [];
      return [{ canonical_id: row.canonical_id, name: typeof row.name === "string" ? row.name : row.canonical_id,
        entity_type: typeof row.entity_type === "string" ? row.entity_type : "", shared_identifiers: identifiers }];
    }) : [],
  };
}

export async function searchGridEntities(query: string, signal?: AbortSignal, releaseId?: string, sourceIds: readonly string[] = []): Promise<GridSearchHit[]> {
  const base = getGridDataBaseUrl();
  if (!base || query.trim().length < 2) return [];
  const selected = gridSourceIds(sourceIds);
  const staticSearch = staticSearchConfigs.get(base);
  if (staticSearch) {
    if (releaseId && releaseId !== staticSearch.release_id) throw new Error("grid_search_release_not_registered");
    return (await searchStaticGridEntities(staticSearch, query, { signal, sourceIds: selected }))
      .filter((row) => !isRetiredMapEntity(row.canonical_id, staticSearch.release_id) && gridSourceMatches(row.source_ids, selected));
  }
  const params = new URLSearchParams({ q: query.trim(), limit: "20", ...(releaseId ? { release: releaseId } : {}) });
  for (const id of selected) params.append("source", id);
  const url = `${base}/search?${params}`;
  const response = await fetch(url, { signal, credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error(`grid_search_http_${response.status}`);
  const payload: unknown = await response.json();
  const rows = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.results) ? payload.results : [];
  return rows.flatMap((row): GridSearchHit[] => {
    if (!isRecord(row) || typeof row.canonical_id !== "string") return [];
    if (isRetiredMapEntity(row.canonical_id, releaseId)) return [];
    const origins = gridSourceIds(row.source_ids);
    // Also fail closed if an older backend ignores the requested source filter.
    if (!gridSourceMatches(origins, selected)) return [];
    const point = isRecord(row.geometry) && row.geometry.type === "Point" && Array.isArray(row.geometry.coordinates)
      ? row.geometry.coordinates : [row.lon, row.lat];
    const [lon, lat] = point;
    if (typeof lon !== "number" || typeof lat !== "number" || !Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return [];
    return [{
      canonical_id: row.canonical_id,
      name: typeof row.name === "string" ? row.name : row.canonical_id,
      entity_type: typeof row.entity_type === "string" ? row.entity_type : "",
      lon, lat,
      source_ids: origins,
      properties: { ...(isRecord(row.properties) ? row.properties : {}), ...(typeof row.admission_status === "string" ? { admission_status: row.admission_status } : {}) },
    }];
  });
}

/** Search selection only; actual tile layer assignment belongs to the backend. */
export function gridEntitySelectionLayer(entityType: string): string {
  if (entityType === "transformer") return "transformers";
  if (entityType === "substation") return "substations";
  if (entityType === "converter") return "converters";
  if (entityType === "tower" || entityType === "pole") return "towers";
  if (entityType.includes("line") || entityType === "cable") return "lines_lv";
  if (entityType === "plant" || entityType === "generator" || entityType === "storage") return "plants";
  if (entityType === "area" || entityType.includes("service_area")) return "areas";
  return "infrastructure_other";
}

export function gridEntityLabel(entityType: string, locale: SupportedLocale): string {
  const labels: Record<string, OperationKey> = {
    transformer: "gridEntityTransformer",
    substation: "gridEntitySubstation",
    cabinet: "gridEntityCabinet",
    switch: "gridEntitySwitch",
    switchgear: "gridEntitySwitchgear",
    compensator: "gridEntityCompensator",
    converter: "gridEntityConverter",
    tower: "gridEntityTower",
    pole: "gridEntityPole",
    line: "gridEntityLine",
    cable: "gridEntityCable",
    plant: "gridEntityPlant",
    generator: "gridEntityGenerator",
    storage: "gridEntityStorage",
    area: "gridEntityArea",
    service_area: "gridEntityServiceArea",
  };
  return operationText(labels[entityType] ?? "gridEntityUnknown", undefined, locale);
}
