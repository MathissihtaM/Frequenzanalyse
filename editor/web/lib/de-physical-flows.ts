/**
 * Client: physikalische Grenzflüsse für die Karte — gebündelter API-Endpunkt.
 */

import type { SyncZoneCode } from "@/lib/zone-labels";
import { fetchCurrentFlowBundle } from "@/lib/europe-flow-bundle";
import { zonePhysicalFlowsFromEurope } from "@/lib/physical-flows-aggregate";
import type {
  EuropePhysicalFlowsResult,
  GermanyNeighborPhysicalFlowsResult,
  MapStatMode,
  MapTimeMode,
  ZonePhysicalFlowsResult,
} from "@/lib/physical-flows-aggregate";

export type { GermanyNeighborPhysicalFlowsResult, MapStatMode, MapTimeMode };

export {
  ENTSO_NEIGHBOR_ZONE_GROUPS,
  blobPathPhysicalExport,
  blobPathPhysicalImport,
} from "@/lib/physical-flows-aggregate";

export type FetchGermanyMapOptions = {
  timeMode: MapTimeMode;
  from?: string;
  to?: string;
  stat?: MapStatMode;
  /** ISO timestamp: align „Aktuell“ flows with choropleth tRef. */
  at?: string;
};

export type FetchBorderMapOptions = FetchGermanyMapOptions & {
  scope?: "europe";
  zone?: SyncZoneCode;
};

const DEFAULT_STAT: MapStatMode = "mean";

async function parseMapResponse<T>(res: Response): Promise<T> {
  const json = (await res.json()) as T & { error?: string; hint?: string };
  if (!res.ok) {
    if (res.status === 503 && json.error === "server_misconfigured") {
      throw new Error(
        (json as { hint?: string }).hint ??
          "Server: ENTSOE_API_BASE_URL setzen (siehe web/.env.example).",
      );
    }
    throw new Error(
      typeof json.error === "string" ? json.error : `${res.status} ${res.statusText}`,
    );
  }
  return json;
}

function buildParams(options: FetchBorderMapOptions): URLSearchParams {
  const p = new URLSearchParams();
  if (options.scope === "europe") {
    p.set("scope", "europe");
  } else if (options.zone) {
    p.set("zone", options.zone);
  }
  p.set("time", options.timeMode);
  if (options.timeMode === "range") {
    if (options.from) p.set("from", options.from);
    if (options.to) p.set("to", options.to);
    p.set("stat", options.stat ?? DEFAULT_STAT);
  } else if (options.at?.trim()) {
    p.set("at", options.at.trim());
  }
  return p;
}

type FlowResult = ZonePhysicalFlowsResult | EuropePhysicalFlowsResult;
const responseCache = new Map<string, { expires: number; result: FlowResult }>();
const pendingRequests = new Map<string, Promise<FlowResult>>();

export async function fetchBorderPhysicalFlows(
  options: FetchBorderMapOptions,
): Promise<FlowResult> {
  const key = buildParams(options).toString();
  const cached = responseCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.result;
  const pending = pendingRequests.get(key);
  if (pending) return pending;
  const request = (async () => {
    const bundle = options.timeMode === "current" && !options.at
      ? await fetchCurrentFlowBundle() : null;
    let result: FlowResult;
    if (bundle && (options.scope === "europe" || options.zone)) {
      result = options.zone && options.scope !== "europe" ? zonePhysicalFlowsFromEurope(bundle, options.zone) : bundle;
    } else {
      const res = await fetch(`/api/entsoe/physical-flows-map?${key}`, { signal: AbortSignal.timeout(30_000) });
      result = await parseMapResponse<FlowResult>(res);
    }
    if (responseCache.size >= 16) responseCache.delete(responseCache.keys().next().value!);
    responseCache.set(key, { expires: Date.now() + 30_000, result });
    return result;
  })();
  pendingRequests.set(key, request);
  try { return await request; }
  finally { pendingRequests.delete(key); }
}

export async function fetchGermanyNeighborPhysicalFlows(
  options: FetchGermanyMapOptions,
): Promise<GermanyNeighborPhysicalFlowsResult> {
  const res = await fetch(`/api/entsoe/physical-flows-map?${buildParams(options).toString()}`);
  return parseMapResponse(res);
}

export async function fetchEuropeBorderPhysicalFlows(): Promise<EuropePhysicalFlowsResult> {
  return fetchBorderPhysicalFlows({ scope: "europe", timeMode: "current" }) as Promise<
    EuropePhysicalFlowsResult
  >;
}

export async function fetchZoneBorderPhysicalFlows(
  zone: SyncZoneCode,
  options: Omit<FetchGermanyMapOptions, "zone">,
): Promise<ZonePhysicalFlowsResult> {
  return fetchBorderPhysicalFlows({ ...options, zone }) as Promise<ZonePhysicalFlowsResult>;
}
