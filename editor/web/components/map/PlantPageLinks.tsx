"use client";
import "@/lib/i18n/ns/map";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useTranslations } from "@/lib/i18n/locale-context";
import { loadPlantCoords, nearbyPlantUnits, type PlantCoord } from "@/lib/plant-map-link";

/** Links from a map plant to the ENTSO-E plant page (generation + outages) of units at that site. */
export default function PlantPageLinks({ lngLat, name, className = "" }: { lngLat: readonly [number, number]; name: string; className?: string }) {
  const t = useTranslations();
  const [coords, setCoords] = useState<Record<string, PlantCoord> | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadPlantCoords().then((c) => { if (!cancelled) setCoords(c); });
    return () => { cancelled = true; };
  }, []);
  const units = useMemo(() => (coords ? nearbyPlantUnits(coords, lngLat, name, 3).slice(0, 6) : []), [coords, lngLat, name]);
  if (!units.length) return null;
  return (
    <div className={`mt-2 border-t border-neutral-200/80 pt-2 pgm-dark:border-[var(--border-default)] ${className}`} data-testid="map-plant-page-links">
      <p className="text-[10px] uppercase tracking-wide text-neutral-500 pgm-dark:text-[var(--fg-subtle)]">{t("map.plantPageTitle")}</p>
      <ul className="mt-1 space-y-0.5">
        {units.map((u) => (
          <li key={u.eic}>
            <Link
              href={`/statistics/generation/per-plant?eic=${encodeURIComponent(u.eic)}`}
              className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[12px] font-medium text-neutral-800 hover:bg-neutral-100 pgm-dark:text-[var(--fg-strong)] pgm-dark:hover:bg-[var(--bg-hover)]"
            >
              <span className="truncate">{u.name}</span>
              <span aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
