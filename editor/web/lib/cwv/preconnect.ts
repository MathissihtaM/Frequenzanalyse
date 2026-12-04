/**
 * PR-CWV-1 (P0-4): DNS/TLS warmup for Firebase Storage (+ optional Firestore on dashboard).
 * Toggle levers independently — revert PR-CWV-1 by disabling flags here.
 */
export const CWV_PRECONNECT_STORAGE = true;
export const CWV_PRECONNECT_FIRESTORE_DASHBOARD = true;

export type PreconnectOrigin = {
  href: string;
  crossOrigin?: "anonymous";
  /** Also emit dns-prefetch fallback. */
  dnsPrefetch?: boolean;
};

/** Firebase Storage host used by PMTiles (map + mini-map). */
export function firebaseStoragePreconnectOrigin(): PreconnectOrigin {
  return {
    href: "https://firebasestorage.googleapis.com",
    crossOrigin: "anonymous",
    dnsPrefetch: true,
  };
}

/** Firestore REST/gRPC host — optional dashboard warm-up for statistics cache reads. */
export function firestorePreconnectOrigin(): PreconnectOrigin {
  return {
    href: "https://firestore.googleapis.com",
    dnsPrefetch: true,
  };
}

export function preconnectOriginsForRoute(route: "/dashboard" | "/map"): PreconnectOrigin[] {
  const origins: PreconnectOrigin[] = [];
  if (CWV_PRECONNECT_STORAGE) {
    origins.push(firebaseStoragePreconnectOrigin());
  }
  if (route === "/map") {
    // Start the default basemap's DNS/TLS handshake while the map bundle loads.
    origins.push({
      href: "https://basemaps.cartocdn.com",
      crossOrigin: "anonymous",
      dnsPrefetch: true,
    });
  }
  if (route === "/dashboard") {
    // Dashboard first-paint snapshots (public EU bucket), fetched by DashboardEarlyData.
    origins.push({ href: "https://storage.googleapis.com", crossOrigin: "anonymous" });
  }
  if (route === "/dashboard" && CWV_PRECONNECT_FIRESTORE_DASHBOARD) {
    origins.push(firestorePreconnectOrigin());
  }
  return origins;
}
