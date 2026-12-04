import { loadMapBundle, metricBundleUrl } from "@/lib/europe-zone-metric-bundle";
import type { EuropePhysicalFlowsResult } from "@/lib/physical-flows-aggregate";
import { isSyncZone } from "@/lib/zone-labels";

/** Recheck age at display time; publication time never becomes measurement time. */
export function currentFlowsFromBundle(raw: unknown, now = Date.now()): EuropePhysicalFlowsResult | null {
  if (!raw || typeof raw !== "object") return null;
  const bundle = raw as EuropePhysicalFlowsResult & { schemaVersion: number; generatedAt: string };
  const generatedAt = Date.parse(bundle.generatedAt);
  if (bundle.schemaVersion !== 1 || bundle.scope !== "europe" || bundle.referenceMode !== "latest_per_border"
    || !Number.isFinite(generatedAt) || now - generatedAt > 20 * 60_000 || generatedAt > now + 60_000
    || !Array.isArray(bundle.borders)) return null;
  const missingBorders = [...(bundle.missingBorders ?? [])];
  const borders: EuropePhysicalFlowsResult["borders"] = [];
  for (const border of bundle.borders) {
    if (!border || !isSyncZone(border.a) || !isSyncZone(border.b)
      || !Number.isFinite(border.netFlowAB) || !Number.isFinite(border.exportAB) || !Number.isFinite(border.importAB)) return null;
    const time = Date.parse(border.valueAt ?? "");
    if (!Number.isFinite(time)) return null;
    if (time > now || now - time > 2 * 3_600_000) {
      missingBorders.push(`${border.a}|${border.b}`);
      continue;
    }
    borders.push({ ...border, isStale: false });
  }
  const times = borders.map((border) => border.valueAt!).sort();
  const zoneTotals: EuropePhysicalFlowsResult["zoneTotals"] = {};
  for (const border of borders) {
    const net = border.netFlowAB!;
    const [source, target] = net >= 0 ? [border.a, border.b] : [border.b, border.a];
    zoneTotals[source] ??= { exportTotal: 0, importTotal: 0 };
    zoneTotals[target] ??= { exportTotal: 0, importTotal: 0 };
    zoneTotals[source]!.exportTotal += Math.abs(net);
    zoneTotals[target]!.importTotal += Math.abs(net);
  }
  return { scope: "europe", borders, zoneTotals,
    updatedAt: bundle.updatedAt, valueAt: times[times.length - 1],
    valueAtNewest: times[times.length - 1], valueAtOldest: times[0],
    referenceMode: "latest_per_border", staleBorders: 0,
    missingBorders: [...new Set(missingBorders)], warnings: bundle.warnings ?? [] };
}

export async function fetchCurrentFlowBundle(): Promise<EuropePhysicalFlowsResult | null> {
  try {
    return currentFlowsFromBundle(await loadMapBundle(metricBundleUrl("physical-flows.json")));
  } catch {
    return null;
  }
}
