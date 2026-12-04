import { DASHBOARD_SNAPSHOT_BASE } from "@/lib/dashboard-snapshot";
import countryDefaultZones from "@/lib/zone/country-default-zones.json";
import { ZONE_STORAGE_KEY } from "@/lib/zone-labels";
import { DEFAULT_ZONE, SYNC_ZONE_CODES } from "@/lib/zone-registry.generated";

/**
 * React hoists async external scripts and executes them on client navigation too.
 * The small cacheable bootstrap starts snapshot downloads without waiting for hydration.
 */
export default function DashboardEarlyData() {
  const config = {
    base: DASHBOARD_SNAPSHOT_BASE,
    key: ZONE_STORAGE_KEY,
    zones: SYNC_ZONE_CODES,
    countries: countryDefaultZones,
    fallback: DEFAULT_ZONE,
  };
  return (
    <script
      async
      src="/dashboard-early-data.v1.js"
      data-dashboard-config={JSON.stringify(config)}
    />
  );
}
