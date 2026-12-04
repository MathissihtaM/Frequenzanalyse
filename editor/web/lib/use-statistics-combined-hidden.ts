"use client";

import { useMemo } from "react";

import { hiddenStatisticsHrefsForZone } from "@/lib/statistics-zone-availability";
import { statisticsMultiDatasetHiddenHrefs } from "@/lib/statistics-single-dataset-policy";
import { useStatisticsNavHiddenHrefs } from "@/lib/use-statistics-nav-hidden-hrefs";
import { useZone } from "@/lib/zone/zone-context";

/** Merges Firestore-hidden hrefs with zone-unavailable statistics pages. */
export function useStatisticsCombinedHiddenHrefs() {
  const { hidden, loaded } = useStatisticsNavHiddenHrefs();
  const { zone } = useZone();
  const zoneHidden = useMemo(() => hiddenStatisticsHrefsForZone(zone), [zone]);
  const multiDatasetHidden = useMemo(() => statisticsMultiDatasetHiddenHrefs(zone), [zone]);
  const combined = useMemo(() => {
    const out = new Set(hidden);
    for (const h of zoneHidden) out.add(h);
    for (const h of multiDatasetHidden) out.add(h);
    return out;
  }, [hidden, zoneHidden, multiDatasetHidden]);
  return { hidden: combined, loaded, zone };
}
