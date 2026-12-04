"use client";
import "@/lib/i18n/ns/figures";

import Link from "next/link";
import { useMemo, useState } from "react";

import { FUEL_LABEL, metaForPlant } from "@/components/generation/PlantProfilePanels";
import { formatDecimal } from "@/lib/i18n/format";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { plantFuel, type PlantFuel, type PlantMetaDoc } from "@/lib/plant-names";
import { PLANT_DEFAULT_ZONE, plantLabel, plantZoneQuery } from "@/lib/plant-zones";

export type PlantListEntry = { eic: string; plant_name: string };

type FuelFilter = "all" | "more" | PlantFuel;
const DE_FUELS: PlantFuel[] = ["lignite", "hardCoal", "gas", "pumped"];
const EU_FUELS: PlantFuel[] = ["nuclear", "gas", "hardCoal", "lignite", "hydro", "pumped"];
type SortKey = "load" | "mean" | "nominal" | "name";
const PAGE = 25;

type Row = {
  eic: string;
  name: string;
  fuel: PlantFuel | null;
  nominal: number | null;
  mean: number | null;
  load: number | null;
};

/** All generation units with 30-day mean output and capacity factor (build-time snapshot). */
export default function PlantList({ plants, meta, zone = PLANT_DEFAULT_ZONE }: { plants: PlantListEntry[]; meta: PlantMetaDoc | null; zone?: string }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [query, setQuery] = useState("");
  const [fuel, setFuel] = useState<FuelFilter>("all");
  const [sort, setSort] = useState<SortKey>("load");
  const [all, setAll] = useState(false);

  // Chips for the fuels this country actually has; the rest is "more".
  const mainFuels = useMemo(() => {
    if (zone === PLANT_DEFAULT_ZONE) return DE_FUELS;
    const present = new Set(Object.values(meta?.plants ?? {}).map((m) => plantFuel(m.type)));
    return EU_FUELS.filter((f) => present.has(f));
  }, [zone, meta]);
  const rows = useMemo((): Row[] => plants.map((p) => {
    const m = metaForPlant(meta, p.plant_name);
    const s = meta?.stats?.[p.eic];
    const mean = s && s.n > 0 && s.mean != null ? s.mean : null;
    const nominal = m?.nominal ?? null;
    return {
      eic: p.eic,
      name: plantLabel(zone, p.plant_name, m?.site),
      fuel: m ? plantFuel(m.type) : null,
      nominal,
      mean,
      load: mean != null && nominal ? Math.min(1, mean / nominal) : null,
    };
  }), [plants, meta, zone]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((r) =>
      (!q || r.name.toLowerCase().includes(q) || r.eic.toLowerCase().includes(q))
      && (fuel === "all" || (fuel === "more" ? !r.fuel || !mainFuels.includes(r.fuel) : r.fuel === fuel)));
    const val = (r: Row) => (sort === "load" ? r.load : sort === "mean" ? r.mean : sort === "nominal" ? r.nominal : null);
    return filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, toBcp47(locale));
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return a.name.localeCompare(b.name, toBcp47(locale));
      if (va == null) return 1;
      if (vb == null) return -1;
      return vb - va;
    });
  }, [rows, query, fuel, sort, locale, mainFuels]);

  const shown = all ? visible : visible.slice(0, PAGE);
  const mw = (v: number | null) => (v == null ? "—" : `${formatDecimal(v, 0, locale)} MW`);

  return (
    <>
      <div className="pm-plants-tools">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("figures.plantSearch")}
          aria-label={t("figures.plantSearch")}
        />
        <div role="group" aria-label={t("figures.plantFuel")} className="pm-chips">
          {(["all", ...mainFuels, "more"] as FuelFilter[]).map((f) => (
            <button key={f} type="button" aria-pressed={fuel === f} onClick={() => setFuel(f)}>
              {f === "all" ? t("figures.fuelAll") : f === "more" ? t("figures.fuelMore") : t(FUEL_LABEL[f])}
            </button>
          ))}
        </div>
        <label className="pm-sort">
          <span className="sr-only">{t("figures.plantSort")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="load">{t("figures.plantLoad")}</option>
            <option value="mean">{t("figures.plantMean")}</option>
            <option value="nominal">{t("figures.plantNominal")}</option>
            <option value="name">{t("figures.plantName")}</option>
          </select>
        </label>
      </div>
      <section className="pm-card pm-plants-table" aria-label={t("common.navPowerPlants")}>
        <div className="pm-scroll-x">
          <table>
            <thead>
              <tr>
                <th scope="col">{t("figures.plantUnit")}</th>
                <th scope="col">{t("figures.plantFuel")}</th>
                <th scope="col" className="num">{t("figures.plantMean")}</th>
                <th scope="col" className="load">{t("figures.plantAvgLoad")}</th>
                <th scope="col" className="num">{t("figures.plantNominal")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.eic}>
                  <th scope="row"><Link href={`?eic=${encodeURIComponent(r.eic)}${plantZoneQuery(zone)}`}>{r.name}</Link></th>
                  <td>{r.fuel ? t(FUEL_LABEL[r.fuel]) : "—"}</td>
                  <td className="num strong">{mw(r.mean)}</td>
                  <td className="load">
                    {r.load != null ? (
                      <span className="pm-load">
                        <span aria-hidden><span style={{ width: `${Math.round(r.load * 100)}%` }} /></span>
                        <span>{formatDecimal(r.load * 100, 0, locale)} %</span>
                      </span>
                    ) : "—"}
                  </td>
                  <td className="num">{mw(r.nominal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pm-plants-foot">
          <span>{shown.length} / {visible.length}</span>
          {visible.length > PAGE ? (
            <button type="button" onClick={() => setAll((v) => !v)}>{all ? "−" : t("figures.fuelAll")}</button>
          ) : null}
        </div>
      </section>
    </>
  );
}
