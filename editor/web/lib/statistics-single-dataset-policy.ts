/**
 * Statistik-UI zeigt vorübergehend nur Seiten mit einem Datensatz pro Chart
 * (keine kombinierten Multi-Serien- oder Multi-Quellen-Plots).
 */
import hiddenHrefs from "@/lib/statistics-multi-dataset-hrefs.generated.json";
import { DEFAULT_ZONE } from "@/lib/zone-labels";
import { STATISTICS_DISCOVERY_COMBINED_HREFS } from "@/lib/statistics-discovery";

export const STATISTICS_SINGLE_DATASET_ONLY = true;

/** Routen mit mehreren Serien/Datenquellen im Plot — aus Nav/Übersicht ausblenden. */
export const STATISTICS_MULTI_DATASET_HREFS: ReadonlySet<string> = new Set(hiddenHrefs);

function isInternationalStatisticsHref(href: string): boolean {
  return href === "/statistics/international" || href.startsWith("/statistics/international/");
}

/** Multi-Datensatz-Ausblendung; für DE_LU bleiben Internationale Seiten sichtbar. */
export function statisticsMultiDatasetHiddenHrefs(zone?: string): ReadonlySet<string> {
  if (!STATISTICS_SINGLE_DATASET_ONLY) return new Set();
  if (zone === DEFAULT_ZONE) {
    const out = new Set<string>();
    for (const href of STATISTICS_MULTI_DATASET_HREFS) {
      if (!isInternationalStatisticsHref(href) && !STATISTICS_DISCOVERY_COMBINED_HREFS.has(href)) out.add(href);
    }
    return out;
  }
  return new Set([...STATISTICS_MULTI_DATASET_HREFS].filter((href) => !STATISTICS_DISCOVERY_COMBINED_HREFS.has(href)));
}
