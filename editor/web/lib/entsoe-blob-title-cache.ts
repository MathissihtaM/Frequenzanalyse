/**
 * Persistente clientseitige Zwischenspeicherung lesbarer Blob-Titel (`title` + `updatedAt`),
 * damit Explorer/Modal nicht auf leeren Katalog-Text zurückfallen, bevor Netz antwortet,
 * und damit bekannte Titel ohne erneutes Parsen aus dem großen JSON verfügbar sind.
 */

import { entsoeDisplayTitle } from "@/lib/entsoe-series";

const LS_KEY = "em_entsoe_blob_title_cache_v1";
const CACHE_VERSION = 1 as const;
const MAX_ENTRIES = 480;

export type EntsoeBlobTitleCacheRow = {
  title: string;
  /** `updatedAt` aus dem Storage-JSON, wenn aus einem Blob-Fetch übernommen. */
  docUpdatedAt?: string;
  /** Zeitpunkt des letzten Schreibens (LRU für Verdrängung). */
  cachedAtMs: number;
};

type StoreShape = {
  v: typeof CACHE_VERSION;
  entries: Record<string, EntsoeBlobTitleCacheRow>;
};

let memory: Record<string, EntsoeBlobTitleCacheRow> | null = null;

function parseIsoMs(iso: string | undefined): number {
  if (!iso?.trim()) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/** Neuere ISO-Zeit gewinnt; ohne Zeitstempel zählt geänderter Titel. */
function shouldReplaceTitle(
  prev: EntsoeBlobTitleCacheRow | undefined,
  nextTitle: string,
  nextDocUpdatedAt: string | undefined,
): boolean {
  if (!prev) return true;
  const nextMs = parseIsoMs(nextDocUpdatedAt);
  const prevMs = parseIsoMs(prev.docUpdatedAt);
  if (nextMs > prevMs) return true;
  if (nextMs < prevMs) return false;
  return nextTitle !== prev.title;
}

function trimToMax(entries: Record<string, EntsoeBlobTitleCacheRow>): Record<string, EntsoeBlobTitleCacheRow> {
  const keys = Object.keys(entries);
  if (keys.length <= MAX_ENTRIES) return entries;
  const sorted = keys.sort((a, b) => entries[a]!.cachedAtMs - entries[b]!.cachedAtMs);
  const drop = sorted.length - MAX_ENTRIES;
  const next = { ...entries };
  for (let i = 0; i < drop; i++) delete next[sorted[i]!];
  return next;
}

function persist(entries: Record<string, EntsoeBlobTitleCacheRow>): void {
  if (typeof window === "undefined") return;
  const trimmed = trimToMax(entries);
  memory = trimmed;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ v: CACHE_VERSION, entries: trimmed } satisfies StoreShape));
  } catch {
    /* quota / private mode */
  }
}

/** Einmalig pro Tab: localStorage → Speicher. */
export function ensureEntsoeTitleCacheLoaded(): void {
  if (typeof window === "undefined") return;
  if (memory !== null) return;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) {
      memory = {};
      return;
    }
    const p = JSON.parse(raw) as Partial<StoreShape>;
    if (p?.v === CACHE_VERSION && p.entries && typeof p.entries === "object" && !Array.isArray(p.entries)) {
      memory = p.entries;
    } else {
      memory = {};
    }
  } catch {
    memory = {};
  }
}

export function getEntsoeTitleForBlobPath(blobPath: string): string | null {
  ensureEntsoeTitleCacheLoaded();
  const row = memory?.[blobPath];
  const t = row?.title?.trim();
  return t && t.length > 0 ? t : null;
}

/** Nach erfolgreichem Blob-Fetch: Anzeigetitel + optional `updatedAt` sichern. */
export function upsertEntsoeTitleFromFetchedJson(
  blobPath: string,
  doc: unknown,
  fallbackShort: string,
): void {
  ensureEntsoeTitleCacheLoaded();
  if (!blobPath) return;
  const title = entsoeDisplayTitle(doc, fallbackShort).trim();
  if (!title) return;
  const docUpdatedAt =
    typeof (doc as { updatedAt?: unknown })?.updatedAt === "string"
      ? String((doc as { updatedAt: string }).updatedAt).trim() || undefined
      : undefined;
  const mem = memory ?? {};
  const prev = mem[blobPath];
  if (!shouldReplaceTitle(prev, title, docUpdatedAt)) return;
  const next: EntsoeBlobTitleCacheRow = {
    title,
    docUpdatedAt,
    cachedAtMs: Date.now(),
  };
  persist({ ...mem, [blobPath]: next });
}

/**
 * Katalog-Endpoint (`/catalog`): Titel ohne großen `data`-Download übernehmen.
 * Überschreibt keine Einträge, die schon aus einem Blob mit `docUpdatedAt` stammen.
 */
export function mergeEntsoeCatalogTitlesIntoCache(rows: readonly { blob_path: string; title: string }[]): void {
  ensureEntsoeTitleCacheLoaded();
  if (rows.length === 0) return;
  const mem = { ...(memory ?? {}) };
  let changed = false;
  const now = Date.now();
  for (const row of rows) {
    const path = typeof row.blob_path === "string" ? row.blob_path.trim() : "";
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!path || !title) continue;
    const prev = mem[path];
    if (prev?.docUpdatedAt) continue;
    if (prev?.title === title) continue;
    mem[path] = { title, cachedAtMs: now };
    changed = true;
  }
  if (changed) persist(mem);
}
