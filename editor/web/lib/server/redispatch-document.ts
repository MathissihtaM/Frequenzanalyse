/** Server-side range reads for the public, structured Redispatch archive.
 * Its event IDs contain a #suffix, so scalar timestamp filtering cannot be used.
 * Keep the large archive on the server and send only the requested events.
 */
import { filterRedispatchEventsByRange, redispatchEventsFromDoc, type RedispatchEventsDoc } from "@/lib/redispatch-events";

const ARCHIVE_PATH = "data/grid/redispatch/events_detail/events_detail.json";
let cached: { expires: number; document: RedispatchEventsDoc } | undefined;
let pending: Promise<RedispatchEventsDoc> | undefined;

async function loadArchive(): Promise<RedispatchEventsDoc> {
  if (cached && cached.expires > Date.now()) return cached.document;
  if (pending) return pending;
  pending = (async () => {
    const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
    if (!bucket) throw new Error("storage_not_configured");
    const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(ARCHIVE_PATH)}?alt=media`;
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`redispatch_archive_${response.status}`);
    const document = await response.json() as RedispatchEventsDoc;
    if (!document.data || typeof document.data !== "object") throw new Error("invalid_redispatch_archive");
    cached = { document, expires: Date.now() + 5 * 60_000 };
    return document;
  })();
  try { return await pending; } finally { pending = undefined; }
}

export async function readRedispatchDocument(from?: string, to?: string): Promise<RedispatchEventsDoc> {
  const doc = await loadArchive();
  const events = filterRedispatchEventsByRange(redispatchEventsFromDoc(doc), from, to);
  return { ...doc, data: Object.fromEntries(events.map((event, index) => [`${event.begin}#${index}`, event])) };
}
