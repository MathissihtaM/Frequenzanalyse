/** Fixed public delivery scope; no download tokens, mutable aliases or arbitrary provider URLs. */
export const GRID_ARCHIVE_BUCKET = "entsomonitor.firebasestorage.app";
const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/;
export type GridFirebaseTileTransport = { kind: "firebase-storage"; bucket: typeof GRID_ARCHIVE_BUCKET; object: string };

export function firebaseGridArchiveUrl(releaseId: string): string {
  if (!RELEASE.test(releaseId)) throw new Error("grid_archive_invalid_release");
  return `https://firebasestorage.googleapis.com/v0/b/${GRID_ARCHIVE_BUCKET}/o/${encodeURIComponent(`tiles/power-${releaseId}.pmtiles`)}?alt=media`;
}

export function firebaseGridArchiveReleaseId(value: string): string | undefined {
  const match = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/entsomonitor\.firebasestorage\.app\/o\/tiles%2Fpower-([A-Za-z0-9][A-Za-z0-9_-]{0,159})\.pmtiles\?alt=media$/.exec(value);
  return match && firebaseGridArchiveUrl(match[1]) === value ? match[1] : undefined;
}

/** A manifest must opt into exactly this one transport and its exact immutable object. */
export function gridTransportArchiveUrl(value: unknown, releaseId: string): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("grid_manifest_invalid_tile_transport");
  const transport = value as Record<string, unknown>;
  if (Object.keys(transport).length !== 3 || transport.kind !== "firebase-storage" || transport.bucket !== GRID_ARCHIVE_BUCKET ||
      transport.object !== `tiles/power-${releaseId}.pmtiles`) throw new Error("grid_manifest_invalid_tile_transport");
  return firebaseGridArchiveUrl(releaseId);
}

/** Clean legacy archives remain valid; only the exact Firebase media query is additionally allowed. */
export function immutableGridArchiveUrl(value: string, releaseId: string): string | null {
  if (!RELEASE.test(releaseId) || value !== value.trim()) return null;
  if (firebaseGridArchiveReleaseId(value) === releaseId) return value;
  if (value.includes("?") || value.includes("#")) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      url.pathname.endsWith(`/releases/${releaseId}/power.pmtiles`) ? url.href : null;
  } catch { return null; }
}

export function gridArchiveReleaseId(value: string): string | undefined {
  const firebase = firebaseGridArchiveReleaseId(value);
  if (firebase) return firebase;
  const match = /\/releases\/([A-Za-z0-9][A-Za-z0-9_-]{0,159})\/power\.pmtiles$/.exec(value);
  return match && immutableGridArchiveUrl(value, match[1]) ? match[1] : undefined;
}
