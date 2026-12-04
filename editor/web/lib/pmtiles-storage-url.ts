const DEFAULT_STORAGE_BUCKET = "entsomonitor.firebasestorage.app";

function storageBucket(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) {
    return process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  }
  return DEFAULT_STORAGE_BUCKET;
}

/** Öffentliche Firebase-Storage-URL für PMTiles (unterstützt Range-GET + CORS). */
export function firebaseStoragePmtilesUrl(objectPath: string): string {
  const encoded = encodeURIComponent(objectPath);
  return `https://firebasestorage.googleapis.com/v0/b/${storageBucket()}/o/${encoded}?alt=media`;
}
