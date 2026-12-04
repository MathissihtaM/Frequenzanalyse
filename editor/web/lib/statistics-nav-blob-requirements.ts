import generated from "@/lib/statistics-nav-blob-requirements.generated.json";

export type StatisticsNavProbeSkip = { probe: "skip"; note?: string };

export type StatisticsNavBlobRequirement =
  | StatisticsNavProbeSkip
  | { kind: "scalar"; blobs: string[] }
  | { kind: "outage"; blobs: string[] }
  | { kind: "index"; blobs: string[] };

export const STATISTICS_NAV_BLOB_REQUIREMENTS: Record<string, StatisticsNavBlobRequirement> =
  generated as Record<string, StatisticsNavBlobRequirement>;

/** Firestore: öffentlich lesbar; Sync-Skript schreibt mit Admin SDK. */
export const STATISTICS_NAV_HIDDEN_FIRESTORE_DOC = {
  collectionId: "app_config",
  documentId: "statistics_nav_hidden_hrefs",
} as const;
