import type { DataSourceInfo } from "@/lib/data-source-info";

/** The full provider name and link remain in the info popover. */
export function sourceProviderLabel(info: DataSourceInfo): string {
  const provider = info.sourceUrl ?? "";
  if (provider.includes("entsoe.eu")) return "ENTSO-E";
  if (provider.includes("smard.de")) return "SMARD";
  if (provider.includes("netztransparenz.de")) return "Netztransparenz";
  if (provider.includes("energy-charts.info")) return "Fraunhofer ISE";
  return info.source.split("|")[0]!.trim();
}
