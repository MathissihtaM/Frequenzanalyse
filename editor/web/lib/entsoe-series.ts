/** Shape of JSON blobs under data/ produced by ENTSO-E sync (scalar series). */

import { localizeBlobTitle } from "@/lib/i18n/catalog-labels";
import type { SupportedLocale } from "@/lib/i18n/locales";

export type EntsoeScalarSeriesDoc = {
  title?: string;
  description?: string;
  data?: Record<string, number>;
  slope15PerMinute?: Record<string,number>;
  createdAt?: string;
  updatedAt?: string;
  /** Letzter erfolgreicher ENTSO-E-Abruf (auch ohne neue Punkte). */
  lastFetchedAt?: string;
  area?: string;
  [key: string]: unknown;
};

/** Non-empty `title` from a blob JSON object, or `null`. */
export function entsoeBlobTitle(doc: unknown): string | null {
  if (!doc || typeof doc !== "object") return null;
  const title = (doc as Record<string, unknown>).title;
  if (typeof title !== "string") return null;
  const s = title.trim();
  return s.length > 0 ? s : null;
}

/** Prefer Blob-`title` (localized), sonst `fallback`. */
export function entsoeLocalizedDisplayTitle(
  doc: unknown,
  fallback: string,
  locale: SupportedLocale,
): string {
  const blobTitle = entsoeBlobTitle(doc);
  if (blobTitle) return localizeBlobTitle(blobTitle, locale);
  return fallback;
}

/** Mehrere Blobs: lokalisierte `title`-Strings mit `sep` verbinden; sonst `fallback`. */
export function entsoeLocalizedDisplayTitlesJoined(
  docs: unknown[],
  sep: string,
  fallback: string,
  locale: SupportedLocale,
): string {
  const parts = docs
    .map((d) => entsoeBlobTitle(d))
    .filter((x): x is string => x != null)
    .map((p) => localizeBlobTitle(p, locale));
  if (parts.length === 0) return fallback;
  return parts.join(sep);
}

/** Prefer Blob-`title`, sonst `fallback`. */
export function entsoeDisplayTitle(doc: unknown, fallback: string): string {
  return entsoeBlobTitle(doc) ?? fallback;
}

/** Mehrere Blobs: vorhandene `title`-Strings mit `sep` verbinden; sonst `fallback`. */
export function entsoeDisplayTitlesJoined(docs: unknown[], sep: string, fallback: string): string {
  const parts = docs.map((d) => entsoeBlobTitle(d)).filter((x): x is string => x != null);
  if (parts.length === 0) return fallback;
  return parts.join(sep);
}

export function seriesPointsFromDoc(doc: EntsoeScalarSeriesDoc): { t: number; mw: number }[] {
  const raw = doc.data;
  if (!raw || typeof raw !== "object") return [];
  return Object.entries(raw)
    .map(([iso, v]: [string, unknown]) => ({
      t: new Date(iso).getTime(),
        slope15PerMinute: doc.slope15PerMinute?.[iso],
      mw: typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN,
    }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.mw))
    .sort((a, b) => a.t - b.t);
}

export function latestSeriesPoint(doc: EntsoeScalarSeriesDoc): { t: number; mw: number } | null {
  const pts = seriesPointsFromDoc(doc);
  if (!pts.length) return null;
  return pts[pts.length - 1] ?? null;
}
