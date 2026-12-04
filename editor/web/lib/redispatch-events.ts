/** Redispatch-Einzelmaßnahmen (Netztransparenz Format 5, strukturiert). */


export const REDISPATCH_EVENTS_DETAIL_PATH = "grid/redispatch/events_detail.json";

export type RedispatchEvent = {
  begin: string;
  end?: string | null;
  plant: string;
  direction: string;
  reason: string;
  meanMw?: number | null;
  maxMw?: number | null;
  energyMwh?: number | null;
  instructingTso?: string;
  requestingTso?: string;
  energyType?: string;
  /** Gleiche Maßnahme: begin|end|reason|TSOs (ohne Anlage). */
  measureKey?: string;
};

export type RedispatchEventsDoc = {
  data?: Record<string, RedispatchEvent | unknown>;
  details?: { data_schema?: string; latestEventBegin?: string };
  updatedAt?: string;
  lastFetchedAt?: string;
  source?: string;
};

export type RedispatchDirection = "increase" | "decrease" | "unknown";

export type RedispatchFetchResult =
  | { ok: true; events: RedispatchEvent[]; updatedAt?: string; latestEventBegin?: string; source?: string }
  | { ok: false; error: string; hint?: string };

const redispatchClientPending = new Map<string, Promise<RedispatchFetchResult>>();

/** Published measure mean; a peak is not a substitute for a missing mean. */
export function redispatchReportedMeanMw(event: RedispatchEvent): number | null {
  return typeof event.meanMw === "number" && Number.isFinite(event.meanMw) ? Math.abs(event.meanMw) : null;
}

export function parseRedispatchDirection(direction: string): RedispatchDirection {
  const d = direction.toLowerCase();
  if (d.includes("erhöh") || d.includes("erhoh") || d.includes("steiger")) return "increase";
  if (d.includes("reduz") || d.includes("senk") || d.includes("absenk")) return "decrease";
  return "unknown";
}

export function redispatchEventsFromDoc(doc: RedispatchEventsDoc): RedispatchEvent[] {
  const raw = doc.data;
  if (!raw || typeof raw !== "object") return [];
  const out: RedispatchEvent[] = [];
  for (const val of Object.values(raw)) {
    if (!val || typeof val !== "object") continue;
    const e = val as RedispatchEvent;
    if (typeof e.begin !== "string" || typeof e.plant !== "string") continue;
    out.push(e);
  }
  return out.sort((a, b) => a.begin.localeCompare(b.begin));
}

export function filterRedispatchEventsByRange(
  events: RedispatchEvent[],
  fromIso?: string,
  toIso?: string,
): RedispatchEvent[] {
  const fromMs = fromIso ? Date.parse(fromIso) : Number.NEGATIVE_INFINITY;
  const toMs = toIso ? Date.parse(toIso) : Number.POSITIVE_INFINITY;
  return events.filter((e) => {
    const t = Date.parse(e.begin);
    const end = e.end ? Date.parse(e.end) : t;
    // Keep measures crossing midnight or the beginning of a selected period.
    return Number.isFinite(t) && t < toMs && (Number.isFinite(end) && end > t ? end > fromMs : t >= fromMs);
  });
}

export async function fetchRedispatchEvents(options?: {
  from?: string;
  to?: string;
}): Promise<RedispatchFetchResult> {
  const cacheKey = `${options?.from ?? ""}\0${options?.to ?? ""}`;
  const pending = redispatchClientPending.get(cacheKey);
  if (pending) return pending;

  const request = fetchRedispatchEventsUncached(options);
  redispatchClientPending.set(cacheKey, request);
  try {
    return await request;
  } finally {
    redispatchClientPending.delete(cacheKey);
  }
}

async function fetchRedispatchEventsUncached(options?: { from?: string; to?: string }): Promise<RedispatchFetchResult> {
  const params = new URLSearchParams({ path: REDISPATCH_EVENTS_DETAIL_PATH });
  if (options?.from) params.set("from", options.from);
  if (options?.to) params.set("to", options.to);
  try {
    const response = await fetch(`/api/entsoe/blob?${params}`, { signal: AbortSignal.timeout(65_000) });
    if (!response.ok) return { ok: false, error: `redispatch_http_${response.status}` };
    const doc = await response.json() as RedispatchEventsDoc;
    const events = filterRedispatchEventsByRange(redispatchEventsFromDoc(doc), options?.from, options?.to);
    return { ok: true, events, updatedAt: doc.lastFetchedAt ?? doc.updatedAt, latestEventBegin: doc.details?.latestEventBegin ?? events.at(-1)?.begin, source: doc.source };
  } catch {
    return { ok: false, error: "redispatch_archive_unavailable" };
  }
}
