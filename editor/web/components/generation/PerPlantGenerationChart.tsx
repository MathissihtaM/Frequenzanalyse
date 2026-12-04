"use client";
import "@/lib/i18n/ns/explorer";
import "@/lib/i18n/ns/figures";
import "@/lib/i18n/ns/statistics";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { CHART_ERROR_BANNER_CLASS } from "@/components/charts/ChartTooltip";
import FavoriteButton from "@/components/FavoriteButton";
import PlantProfileChart from "@/components/generation/PlantProfileChart";
import StatPageVisitRecorder from "@/components/statistics/StatPageVisitRecorder";
import { localizedSectionLabel } from "@/lib/i18n/translate-nav";
import { sectionHubHref, sectionLabel } from "@/lib/statistics-sidebar-nav";
import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import { formatDecimal } from "@/lib/i18n/format";
import { plantFuel, plantSeriesStats, plantSiteLabel } from "@/lib/plant-names";
import { PLANT_DEFAULT_ZONE, coercePlantZone, loadPlantZones, plantBlobPath, plantLabel, plantZoneLabel, plantZoneQuery, type PlantZone } from "@/lib/plant-zones";
import PlantList from "@/components/generation/PlantList";
import {
  FUEL_LABEL,
  PlantOutageList,
  PlantRedispatch,
  metaForPlant,
  redispatchSums,
  usePlantMeta,
  usePlantRedispatch,
} from "@/components/generation/PlantProfilePanels";
import { parseRedispatchDirection } from "@/lib/redispatch-events";
import { localizeBlobTitle } from "@/lib/i18n/catalog-labels";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { EntsoeScalarSeriesDoc } from "@/lib/entsoe-series";
import { entsoeBlobTitle, seriesPointsFromDoc } from "@/lib/entsoe-series";
import {
  MS_DAY,
  type RangePresetId,
  toDatetimeLocalValue,
  useTimeRangeFilter,
} from "@/lib/time-range-filter";
import {
  aggregateToHourlyMw,
  fetchPlantIndex,
  type HourlyMwPoint,
  type PlantIndexDoc,
  type PlantIndexMeta,
} from "@/lib/entsoe-plant";
import { formatDeLocalDateTimeMediumShort } from "@/lib/format-local-datetime";
import { buildMapFlyToUrl } from "@/lib/map-fly-to-url";
import { searchMastrPlants } from "@/lib/mastr-plant-search";
import { loadPlantCoords, pickPlantMapHit, plantMapQuery } from "@/lib/plant-map-link";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";

function coerceRangePreset(v: string | null | undefined): RangePresetId | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (s === "24h" || s === "7d" || s === "30d" || s === "90d" || s === "all" || s === "custom") {
    return s as RangePresetId;
  }
  return null;
}

type PlantEntry = { eic: string; plant_name: string; last_seen?: string };

function buildPlantList(indexDoc: PlantIndexDoc): PlantEntry[] {
  const raw = indexDoc.data;
  if (!raw || typeof raw !== "object") return [];
  const plants: PlantEntry[] = [];
  for (const [key, meta] of Object.entries(raw)) {
    if (!meta || typeof meta !== "object") continue;
    const m = meta as PlantIndexMeta;
    const eic = typeof m.plant_eic === "string" && m.plant_eic ? m.plant_eic : key;
    const plant_name = typeof m.plant_name === "string" && m.plant_name ? m.plant_name : eic;
    const last_seen = typeof m.last_seen === "string" ? m.last_seen : undefined;
    plants.push({ eic, plant_name, last_seen });
  }
  const seen = new Set<string>();
  const deduped = plants.filter((p) => {
    if (seen.has(p.eic)) return false;
    seen.add(p.eic);
    return true;
  });
  deduped.sort((a, b) => a.plant_name.localeCompare(b.plant_name, "de"));
  return deduped;
}

export default function PerPlantGenerationChart() {
  const t = useTranslations();
  const { locale } = useLocale();
  const searchParams = useSearchParams();

  const [indexDoc, setIndexDoc] = useState<PlantIndexDoc | null>(null);
  const [indexLoading, setIndexLoading] = useState(true);
  const [indexError, setIndexError] = useState<string | null>(null);


  const [allPoints, setAllPoints] = useState<HourlyMwPoint[]>([]);
  const [, setSeriesUpdatedAt] = useState<string | undefined>(undefined);
  const [blobDisplayTitle, setBlobDisplayTitle] = useState<string | null>(null);
  const [tsLoading, setTsLoading] = useState(false);
  const [tsError, setTsError] = useState<string | null>(null);

  // Client-side time range; default to "all" to show complete history
  const urlEicFromQuery = searchParams.get("eic")?.trim() || null;
  const zone = coercePlantZone(searchParams.get("zone"));
  const isDe = zone === PLANT_DEFAULT_ZONE;
  const zoneQuery = plantZoneQuery(zone);
  const router = useRouter();
  const [plantZones, setPlantZones] = useState<PlantZone[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadPlantZones().then((z) => { if (!cancelled) setPlantZones(z); });
    return () => { cancelled = true; };
  }, []);
  const urlPreset = coerceRangePreset(searchParams.get("preset"));
  const urlFromIso = searchParams.get("from");
  const urlToIso = searchParams.get("to");

  const {
    presetId,
    setPresetId,
    applyPreset,
    setCustomStartStr,
    setCustomEndStr,
    startMs,
    endMs,
    filteredPoints,
  } = useTimeRangeFilter(allPoints, "30d");

  // Load the per-plant index of the selected country
  useEffect(() => {
    let cancelled = false;
    setIndexLoading(true);
    setIndexDoc(null);
    void fetchPlantIndex({ zone }).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setIndexDoc(res.doc);
        setIndexError(null);
      } else {
        setIndexError(dataLoadFailedMessage(res.error));
      }
      setIndexLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [zone]);

  const plantList = useMemo(
    () => (indexDoc ? buildPlantList(indexDoc) : []),
    [indexDoc],
  );

  // The selected unit lives in the URL (?eic=…), so the list and each profile have their own address.
  const selectedEic = urlEicFromQuery;
  const selectedName = useMemo(
    () => plantList.find((p) => p.eic === selectedEic)?.plant_name ?? "",
    [plantList, selectedEic],
  );

  useEffect(() => {
    if (!urlPreset) return;
    if (urlPreset === "custom") {
      setPresetId("custom");
      const a = urlFromIso ? Date.parse(urlFromIso) : NaN;
      const b = urlToIso ? Date.parse(urlToIso) : NaN;
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        setCustomStartStr(toDatetimeLocalValue(lo));
        setCustomEndStr(toDatetimeLocalValue(hi));
      } else {
        const end = Date.now();
        const start = end - 30 * MS_DAY;
        setCustomStartStr(toDatetimeLocalValue(start));
        setCustomEndStr(toDatetimeLocalValue(end));
      }
      return;
    }
    applyPreset(urlPreset);
  }, [
    urlPreset,
    urlFromIso,
    urlToIso,
    applyPreset,
    setPresetId,
    setCustomStartStr,
    setCustomEndStr,
  ]);

  const indexLastFetchEnd =
    indexDoc?.details &&
    typeof indexDoc.details.last_fetch_end === "string" &&
    indexDoc.details.last_fetch_end.trim()
      ? indexDoc.details.last_fetch_end.trim()
      : undefined;

  const plantMetaDoc = usePlantMeta(zone);
  const selectedMeta = selectedName ? metaForPlant(plantMetaDoc, selectedName) : null;
  const redispatchNames = useMemo(() => [selectedName, selectedMeta?.site ?? ""], [selectedName, selectedMeta?.site]);
  const redispatch = usePlantRedispatch(selectedEic && isDe ? redispatchNames : []);
  const rd = redispatchSums(redispatch);

  // Fetch full time series (no from/to = entire stored history)
  useEffect(() => {
    if (!selectedEic) return;
    let cancelled = false;
    setTsLoading(true);
    setTsError(null);
    setAllPoints([]);
    setSeriesUpdatedAt(undefined);
    setBlobDisplayTitle(null);

    const path = plantBlobPath(zone, `generation/per_plant/${selectedEic}.json`);
    void fetchEntsoeBlobs([path]).then((entries) => {
      if (cancelled) return;
      const entry = entries[0];
      if (!entry?.ok) {
        setTsError(
          dataLoadFailedMessage(
            typeof entry?.json?.error === "string" ? entry.json.error : null,
          ),
        );
        setTsLoading(false);
        return;
      }
      const doc = entry.json as EntsoeScalarSeriesDoc;
      setBlobDisplayTitle(entsoeBlobTitle(doc));
      const hourly = aggregateToHourlyMw(seriesPointsFromDoc(doc));
      setAllPoints(hourly);
      setSeriesUpdatedAt(typeof doc.updatedAt === "string" ? doc.updatedAt : undefined);
      setTsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedEic, zone]);

  const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(toBcp47(locale), { day: "2-digit", month: "2-digit" });

  const localizedBlobTitle = useMemo(
    () => (blobDisplayTitle ? localizeBlobTitle(blobDisplayTitle, locale) : null),
    [blobDisplayTitle, locale],
  );

  const displayName = selectedName ? plantLabel(zone, selectedName, selectedMeta?.site) : "";
  const heading = displayName || (isDe ? localizedBlobTitle : null) || t("figures.perPlantGenerationHeading", { name: selectedName });
  // Map link for the selected unit: MaStR location found by site name, opened with the unit picked.
  const [mapLink, setMapLink] = useState<{ eic: string; href: string } | null>(null);
  const mapLabel = displayName || selectedName;
  const mapNominal = selectedMeta?.nominal ?? null;
  useEffect(() => {
    if (!selectedEic || !mapLabel || !isDe) return;
    let cancelled = false;
    void (async () => {
      // Precomputed location first (same list the map uses to link back), live MaStR search as fallback.
      const known = (await loadPlantCoords())[selectedEic];
      const hit = known
        ? { lat: known.lat, lon: known.lon, name: known.mastr }
        : pickPlantMapHit(mapLabel, mapNominal, await searchMastrPlants(plantMapQuery(mapLabel), { maxResults: 20 }));
      if (cancelled || !hit) return;
      setMapLink({ eic: selectedEic, href: `${buildMapFlyToUrl({ lat: hit.lat, lon: hit.lon, zoom: 14, q: hit.name })}&pick=1` });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedEic, mapLabel, mapNominal, isDe]);
  const plantMapHref = mapLink?.eic === selectedEic ? mapLink.href : "/map";
  const allStats = useMemo(() => plantSeriesStats(allPoints), [allPoints]);
  const rangeStats = useMemo(() => plantSeriesStats(filteredPoints), [filteredPoints]);
  const rdSpans = useMemo(() => {
    const list = (redispatch ?? [])
      .map((e) => ({ s: Date.parse(e.begin), e: Date.parse(e.end ?? e.begin), dir: parseRedispatchDirection(e.direction) }))
      .filter((r) => Number.isFinite(r.s) && Number.isFinite(r.e));
    return {
      down: list.filter((r) => r.dir === "decrease").map(({ s, e }) => ({ s, e })),
      up: list.filter((r) => r.dir === "increase").map(({ s, e }) => ({ s, e })),
    };
  }, [redispatch]);

  const rangeChoice = presetId === "7d" ? "7d" : presetId === "30d" ? "30d" : presetId === "custom" ? "year" : null;
  const chooseRange = (r: "7d" | "30d" | "year") => {
    if (r !== "year") { applyPreset(r); return; }
    const end = endMs;
    setPresetId("custom");
    setCustomStartStr(toDatetimeLocalValue(end - 365 * MS_DAY));
    setCustomEndStr(toDatetimeLocalValue(end));
  };

  const downloadCsv = () => {
    const rows = ["time_utc,mw", ...filteredPoints.map((p) => `${new Date(p.t).toISOString()},${p.mw.toFixed(1)}`)];
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${heading.replace(/[^\p{L}\p{N}]+/gu, "_")}_${fmtDay(startMs)}-${fmtDay(endMs)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pill = "pm-pill";
  const zoneOptions = useMemo(() => {
    const codes = new Set([PLANT_DEFAULT_ZONE, zone, ...plantZones.map((z) => z.zone)]);
    return [...codes]
      .map((code) => ({ zone: code, label: plantZoneLabel(code, locale) }))
      .sort((a, b) => a.label.localeCompare(b.label, toBcp47(locale)));
  }, [plantZones, zone, locale]);

  if (!selectedEic) {
    const win = plantMetaDoc?.window;
    return (
      <>
        <header className="pm-plant-head">
          <PlantCrumbs />
          <div className="pm-plant-titlerow">
            <div className="pm-plant-title">
              <h1>{t("common.navPowerPlants")}</h1>
              <label className="pm-sort">
                <span className="sr-only">{t("statistics.biddingZone")}</span>
                <select
                  value={zone}
                  onChange={(e) => router.push(e.target.value === PLANT_DEFAULT_ZONE ? "?" : `?zone=${encodeURIComponent(e.target.value)}`)}
                >
                  {zoneOptions.map((z) => (
                    <option key={z.zone} value={z.zone}>{z.label}</option>
                  ))}
                </select>
              </label>
              {plantList.length ? <span className={pill}>{t("figures.plantUnits", { count: String(plantList.length) })}</span> : null}
              {win ? <span className={pill}>{fmtDay(win[0])}–{fmtDay(win[1])}</span> : null}
              <span className="pm-pill pm-pill-outline">{t("figures.plantLag")}</span>
            </div>
            <Link href="/map" className="pm-btn">{t("figures.plantMap")}</Link>
          </div>
        </header>
        {indexLoading ? (
          <p className="text-sm text-[var(--fg-muted)]">{t("figures.perPlantLoadingList")}</p>
        ) : indexError ? (
          <div className={CHART_ERROR_BANNER_CLASS}>
            <strong className="font-medium">{t("figures.perPlantListUnavailable")}</strong>{" "}
            <span className="opacity-90">{indexError}</span>
          </div>
        ) : plantList.length === 0 ? (
          <div className="space-y-2 px-1 text-sm text-[var(--fg-muted)]">
            <p>{t("figures.perPlantNoPlantsLater")}</p>
            {indexLastFetchEnd ? (
              <p className="text-xs text-[var(--fg-faint)]">
                {t("figures.perPlantLastKnownData")}{" "}
                <time dateTime={indexLastFetchEnd}>{formatDeLocalDateTimeMediumShort(indexLastFetchEnd)}</time>
              </p>
            ) : null}
          </div>
        ) : (
          <PlantList plants={plantList} meta={plantMetaDoc} zone={zone} />
        )}
      </>
    );
  }

  const unplanned = selectedMeta?.outages.filter((o) => o[2] === "U").length ?? 0;
  const kpi = (label: string, value: string, sub?: string | null) => (
    <div className="pm-card pm-kpicard">
      <span>{label}</span>
      <strong>{value}</strong>
      {sub ? <span>{sub}</span> : null}
    </div>
  );

  return (
    <>
      <StatPageVisitRecorder href={`/statistics/generation/per-plant?eic=${encodeURIComponent(selectedEic)}${zoneQuery}`} label={heading} />
      <header className="pm-plant-head">
        <PlantCrumbs name={heading} listHref={isDe ? "?" : `?zone=${encodeURIComponent(zone)}`} />
        <div className="pm-plant-titlerow">
          <div className="pm-plant-id">
            <h1>{heading}</h1>
            <div className="pm-plant-title">
              {selectedMeta ? <span className={pill}>{t(FUEL_LABEL[plantFuel(selectedMeta.type)])}</span> : null}
              {selectedMeta?.nominal ? <span className={pill}>{formatDecimal(selectedMeta.nominal, 0, locale)} MW</span> : null}
              {selectedMeta?.site && plantSiteLabel(selectedMeta.site) && !heading.includes(plantSiteLabel(selectedMeta.site)) ? (
                <span className={pill}>{plantSiteLabel(selectedMeta.site)}</span>
              ) : null}
              <span className="pm-pill pm-pill-outline">
                {allStats ? `${t("figures.plantDataUntil", { date: fmtDay(allStats.lastMs) })} · ` : ""}{t("figures.plantLag")}
              </span>
            </div>
          </div>
          <div className="pm-plant-actions">
            {isDe ? <Link href={plantMapHref} className="pm-btn">{t("figures.plantMap")}</Link> : <span className={pill}>{plantZoneLabel(zone, locale)}</span>}
            <button type="button" className="pm-btn" onClick={downloadCsv} disabled={!filteredPoints.length}>CSV</button>
            <span className="pm-btn pm-btn-icon">
              <FavoriteButton compact href={`/statistics/generation/per-plant?eic=${encodeURIComponent(selectedEic)}${zoneQuery}`} label={heading} />
            </span>
          </div>
        </div>
      </header>

      {rangeStats ? (
        <section className="pm-kpicards" aria-label={t("statistics.sumAria")}>
          {kpi(t("figures.plantEnergyIn", { range: `${fmtDay(rangeStats.firstMs)}–${fmtDay(rangeStats.lastMs)}` }), `${formatDecimal(rangeStats.energyMwh / 1000, 0, locale)} GWh`)}
          {kpi(
            t("figures.plantMean"),
            `${formatDecimal(rangeStats.meanMw, 0, locale)} MW`,
            selectedMeta?.nominal ? `${formatDecimal((rangeStats.meanMw / selectedMeta.nominal) * 100, 0, locale)} %` : null,
          )}
          {kpi(
            t("figures.plantIdle"),
            `${formatDecimal(rangeStats.idleShare * 100, 0, locale)} %`,
            `${formatDecimal(rangeStats.idleShare * rangeStats.count, 0, locale)} / ${rangeStats.count} h`,
          )}
          {isDe
            ? kpi(
                t("figures.plantCurtailedIn", { range: `${fmtDay(endMs - 30 * MS_DAY)}–${fmtDay(endMs)}` }),
                redispatch ? `${formatDecimal(rd.curtailedMwh / 1000, 1, locale)} GWh` : "…",
                redispatch ? t("figures.plantMeasures", { count: String(rd.count) }) : null,
              )
            : null}
          {selectedMeta
            ? kpi(t("figures.plantOutages180"), String(selectedMeta.outages.length), unplanned ? `${unplanned} ${t("figures.plantUnplanned").toLowerCase()}` : null)
            : null}
        </section>
      ) : null}

      <section className="pm-card pm-pchart-card" aria-labelledby="pchart-h">
        <div className="pm-pchart-head">
          <h2 id="pchart-h">
            {new Date(startMs).getFullYear() !== new Date(endMs).getFullYear()
              ? `${new Date(startMs).toLocaleDateString(toBcp47(locale))}–${new Date(endMs).toLocaleDateString(toBcp47(locale))}`
              : `${fmtDay(startMs)}–${fmtDay(endMs)}`}
          </h2>
          <div role="group" aria-label={t("explorer.timeRange")} className="pm-seg">
            {(["7d", "30d", "year"] as const).map((r) => (
              <button key={r} type="button" aria-pressed={rangeChoice === r} onClick={() => chooseRange(r)}>
                {r === "7d" ? t("figures.plantRange7") : r === "30d" ? t("figures.plantRange30") : t("figures.plantRangeYear")}
              </button>
            ))}
          </div>
        </div>
        <div className="pm-plant-legend" aria-hidden>
          <span><i className="line" />{t("figures.plantGeneration")}</span>
          {selectedMeta?.nominal ? <span><i className="dash" />{t("figures.plantNominal")}</span> : null}
          <span><i className="is-unplanned" />{t("figures.plantUnplannedOutage")}</span>
          <span><i className="is-planned" />{t("figures.plantPlannedMaint")}</span>
          {isDe ? <span><i className="is-down" />{t("figures.plantRdDown")}</span> : null}
          {isDe ? <span><i className="is-up" />{t("figures.plantRdUp")}</span> : null}
        </div>
        {tsLoading ? (
          <div className="flex h-[316px] items-center justify-center text-sm text-[var(--fg-muted)]">{t("charts.loadingSeries")}</div>
        ) : tsError ? (
          <div className={CHART_ERROR_BANNER_CLASS}>
            <strong className="font-medium">{t("charts.cannotDisplay")}</strong>{" "}
            <span className="opacity-90">{tsError}</span>
          </div>
        ) : allPoints.length === 0 ? (
          <div className="flex h-[316px] flex-col items-center justify-center gap-1 text-center text-sm text-[var(--fg-muted)]">
            <p>{t("figures.perPlantNoMeasurements")}</p>
            <p className="text-xs text-[var(--fg-faint)]">{t("figures.perPlantPublicationDelay")}</p>
          </div>
        ) : (
          <PlantProfileChart
            points={allPoints}
            startMs={startMs}
            endMs={endMs}
            nominal={selectedMeta?.nominal ?? null}
            outages={selectedMeta?.outages ?? []}
            curtailed={isDe ? rdSpans.down : null}
            raised={isDe ? rdSpans.up : null}
            lastDataMs={allStats?.lastMs ?? null}
            name={heading}
          />
        )}
      </section>

      <div className="pm-plist-row2">
        <PlantOutageList meta={selectedMeta} limit={4} />
        {isDe ? <PlantRedispatch events={redispatch} limit={4} /> : null}
      </div>

      <section className="pm-card pm-sources" aria-labelledby="src-h">
        <h2 id="src-h">{t("figures.plantSourcesTitle")}</h2>
        <span>{t("figures.plantSrcEntsoe")}</span>
        {isDe ? <span>{t("figures.plantSrcRd")}</span> : null}
      </section>
    </>
  );
}

function PlantCrumbs({ name, listHref = "?" }: { name?: string; listHref?: string }) {
  const t = useTranslations();
  const { locale } = useLocale();
  return (
    <nav aria-label={t("statistics.breadcrumb")} className="pm-crumbs">
      <Link href="/statistics">{t("common.navData")}</Link>
      <span aria-hidden>›</span>
      <Link href={sectionHubHref("erzeugung")}>{localizedSectionLabel("erzeugung", sectionLabel("erzeugung"), locale)}</Link>
      <span aria-hidden>›</span>
      {name ? <Link href={listHref}>{t("common.navPowerPlants")}</Link> : <span>{t("common.navPowerPlants")}</span>}
      {name ? (
        <>
          <span aria-hidden>›</span>
          <span>{name}</span>
        </>
      ) : null}
    </nav>
  );
}
