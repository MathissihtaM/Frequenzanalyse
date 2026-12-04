/** Immutable, precomputed map details. No queries, listeners or application-server hop. */
export type GridFirestoreContent = {
  complete: boolean;
  encoding: "json" | "json_parts";
  payload_bytes: number;
  payload_sha256: string;
  part_count: number;
};

export type GridFirestorePayload = { value: unknown; content: GridFirestoreContent };

type Fields = Record<string, unknown>;
const RELEASE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/;
const CANONICAL_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/;
const MAX_PAYLOAD_BYTES = 256 * 1024 * 1024;
const MAX_PARTS = 512;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Direct access lets Next substitute only this explicitly public project ID. */
export function getGridFirestoreProjectId(): string | null {
  const id = process.env.NEXT_PUBLIC_GRID_FIRESTORE_PROJECT_ID?.trim();
  if (!id) return null;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id)) throw new Error("grid_firestore_invalid_project");
  return id;
}

export function gridFirestoreEntityUrl(canonicalId: string, releaseId?: string): string | null {
  const projectId = getGridFirestoreProjectId();
  if (!projectId) return null;
  if (!releaseId || !RELEASE_ID.test(releaseId)) throw new Error("grid_firestore_requires_pinned_release");
  if (!CANONICAL_ID.test(canonicalId)) throw new Error("grid_firestore_invalid_canonical_id");
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/map_detail_releases/${encodeURIComponent(releaseId)}/grid_map_entities/${encodeURIComponent(canonicalId)}`;
}

function stringField(fields: Fields, name: string): string {
  const value = fields[name];
  if (!record(value) || typeof value.stringValue !== "string") throw new Error(`grid_firestore_invalid_${name}`);
  return value.stringValue;
}

function integerField(fields: Fields, name: string): number {
  const value = fields[name];
  if (!record(value) || typeof value.integerValue !== "string" || !/^(0|[1-9][0-9]*)$/.test(value.integerValue)) {
    throw new Error(`grid_firestore_invalid_${name}`);
  }
  const number = Number(value.integerValue);
  if (!Number.isSafeInteger(number)) throw new Error(`grid_firestore_invalid_${name}`);
  return number;
}

async function documentFields(url: string, signal?: AbortSignal): Promise<Fields> {
  const response = await fetch(url, { signal, credentials: "omit", cache: "force-cache" });
  if (!response.ok) throw new Error(`grid_firestore_http_${response.status}`);
  const value: unknown = await response.json();
  if (!record(value) || !record(value.fields)) throw new Error("grid_firestore_invalid_document");
  return value.fields;
}

function checkIdentity(fields: Fields, canonicalId: string, releaseId: string): void {
  if (integerField(fields, "schema_version") !== 1 || stringField(fields, "canonical_id") !== canonicalId ||
      stringField(fields, "release_id") !== releaseId) throw new Error("grid_firestore_identity_mismatch");
}

function parsePayload(json: string, canonicalId: string): unknown {
  let value: unknown;
  try { value = JSON.parse(json); } catch { throw new Error("grid_firestore_invalid_json"); }
  if (!record(value) || value.canonical_id !== canonicalId) throw new Error("grid_firestore_payload_identity_mismatch");
  return value;
}

async function verifyContent(json: string, expectedBytes: number, expectedHash: string): Promise<void> {
  const bytes = new TextEncoder().encode(json);
  if (bytes.byteLength !== expectedBytes) throw new Error("grid_firestore_content_size_mismatch");
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== expectedHash) throw new Error("grid_firestore_content_hash_mismatch");
}

/** Oversized originals are fetched only after an explicit request for full details. */
export async function fetchGridFirestorePayload(
  canonicalId: string, releaseId: string | undefined, signal?: AbortSignal, complete = false,
): Promise<GridFirestorePayload> {
  const url = gridFirestoreEntityUrl(canonicalId, releaseId);
  if (!url) throw new Error("grid_firestore_not_configured");
  const fields = await documentFields(url, signal);
  checkIdentity(fields, canonicalId, releaseId!);
  const encoding = stringField(fields, "encoding");
  if (encoding !== "json" && encoding !== "json_parts") throw new Error("grid_firestore_invalid_encoding");
  const payloadBytes = integerField(fields, "payload_bytes");
  const payloadHash = stringField(fields, "payload_sha256");
  if (payloadBytes > MAX_PAYLOAD_BYTES || !/^[a-f0-9]{64}$/.test(payloadHash)) throw new Error("grid_firestore_invalid_content_manifest");
  const partCount = encoding === "json_parts" ? integerField(fields, "part_count") : 0;
  if (encoding === "json_parts" && (partCount < 1 || partCount > MAX_PARTS)) throw new Error("grid_firestore_invalid_part_count");
  const content: GridFirestoreContent = {
    complete: encoding === "json" || complete, encoding, payload_bytes: payloadBytes, payload_sha256: payloadHash, part_count: partCount,
  };
  if (encoding === "json") {
    const json = stringField(fields, "content_json");
    await verifyContent(json, payloadBytes, payloadHash);
    return { value: parsePayload(json, canonicalId), content };
  }
  if (!complete) return { value: parsePayload(stringField(fields, "summary_json"), canonicalId), content };
  const parts = new Array<string>(partCount);
  let next = 0;
  let downloadedBytes = 0;
  // A fixed bound avoids opening hundreds of parallel connections for a large original geometry.
  await Promise.all(Array.from({ length: Math.min(4, partCount) }, async () => {
    for (;;) {
      const index = next++;
      if (index >= partCount) return;
      signal?.throwIfAborted();
      const part = await documentFields(`${url}/grid_map_parts/${String(index).padStart(6, "0")}`, signal);
      checkIdentity(part, canonicalId, releaseId!);
      if (integerField(part, "index") !== index || integerField(part, "part_count") !== partCount) throw new Error("grid_firestore_part_identity_mismatch");
      const json = stringField(part, "content_json");
      const bytes = new TextEncoder().encode(json).byteLength;
      downloadedBytes += bytes;
      if (downloadedBytes > payloadBytes || bytes > 1024 * 1024) throw new Error("grid_firestore_content_size_mismatch");
      const hash = stringField(part, "sha256");
      if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("grid_firestore_invalid_part_hash");
      await verifyContent(json, bytes, hash);
      parts[index] = json;
    }
  }));
  const json = parts.join("");
  await verifyContent(json, payloadBytes, payloadHash);
  return { value: parsePayload(json, canonicalId), content };
}
