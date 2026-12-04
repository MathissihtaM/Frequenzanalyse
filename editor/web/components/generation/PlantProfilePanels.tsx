"use client";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useState } from "react";

import { formatDecimal } from "@/lib/i18n/format";
import { toBcp47 } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import type { TranslationKey } from "@/lib/i18n/messages.generated";
import {
  plantFuel,
  plantMetaKey,
  type PlantFuel,
  type PlantMeta,
  type PlantMetaDoc,
} from "@/lib/plant-names";
import { PLANT_DEFAULT_ZONE, plantMetaUrl } from "@/lib/plant-zones";
import { fetchRedispatchEvents, parseRedispatchDirection, type RedispatchEvent } from "@/lib/redispatch-events";

export const FUEL_LABEL: Record<PlantFuel, TranslationKey> = {
  lignite: "figures.fuelLignite",
  hardCoal: "figures.fuelHardCoal",
  gas: "figures.fuelGas",
  pumped: "figures.fuelPumped",
  nuclear: "figures.fuelNuclear",
  oil: "figures.fuelOil",
  coalGas: "figures.fuelCoalGas",
  hydro: "figures.fuelHydro",
  waste: "figures.fuelWaste",
  other: "figures.fuelOther",
};

const metaPromises = new Map<string, Promise<PlantMetaDoc | null>>();
function loadPlantMeta(zone: string): Promise<PlantMetaDoc | null> {
  let p = metaPromises.get(zone);
  if (!p) {
    p = fetch(plantMetaUrl(zone)).then((r) => (r.ok ? (r.json() as Promise<PlantMetaDoc>) : null)).catch(() => null);
    metaPromises.set(zone, p);
  }
  return p;
}

/** Fuel type, nominal power and recent outages per unit (build-time snapshot of the ENTSO-E outage register). */
export function usePlantMeta(zone: string = PLANT_DEFAULT_ZONE): PlantMetaDoc | null {
  const [state, setState] = useState<{ zone: string; doc: PlantMetaDoc | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadPlantMeta(zone).then((doc) => { if (!cancelled) setState({ zone, doc }); });
    return () => { cancelled = true; };
  }, [zone]);
  return state?.zone === zone ? state.doc : null;
}

export function metaForPlant(doc: PlantMetaDoc | null, name: string): PlantMeta | null {
  return doc?.plants[plantMetaKey(name)] ?? null;
}

const chip = "rounded-full bg-[var(--bg-pill)] px-2.5 py-0.5 text-xs text-[var(--fg-default)]";

export function PlantMetaChips({ meta }: { meta: PlantMeta | null }) {
  const t = useTranslations();
  const { locale } = useLocale();
  if (!meta) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className={chip}>{t(FUEL_LABEL[plantFuel(meta.type)])}</span>
      {meta.nominal ? <span className={chip}>{formatDecimal(meta.nominal, 0, locale)} MW</span> : null}
      {meta.site && meta.site !== meta.name ? <span className={chip}>{meta.site}</span> : null}
    </div>
  );
}

function rangeLabel(startMs: number, endMs: number, locale: Parameters<typeof toBcp47>[0]): string {
  const b = toBcp47(locale);
  const d = (ms: number) => new Date(ms).toLocaleDateString(b, { weekday: "short", day: "2-digit", month: "2-digit" });
  const h = (ms: number) => new Date(ms).toLocaleTimeString(b, { hour: "2-digit", minute: "2-digit" });
  const sameDay = new Date(startMs).toDateString() === new Date(endMs).toDateString();
  return sameDay ? `${d(startMs)}, ${h(startMs)}–${h(endMs)}` : `${d(startMs)}, ${h(startMs)} – ${d(endMs)}, ${h(endMs)}`;
}

const listRow = "pm-plist-row";

export function PlantOutageList({ meta, limit = 5 }: { meta: PlantMeta | null; limit?: number }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [all, setAll] = useState(false);
  if (!meta) return null;
  const rows = all ? meta.outages : meta.outages.slice(0, limit);
  return (
    <section className="pm-card pm-plist" aria-labelledby="out-h">
      <div className="pm-plist-head">
        <h2 id="out-h">{t("figures.plantOutages")}</h2>
        {meta.outages.length > limit ? (
          <button type="button" onClick={() => setAll((v) => !v)}>
            {all ? "−" : t("figures.plantAllCount", { count: String(meta.outages.length) })}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="pm-plist-sub">{t("figures.plantNone")}</p> : (
        <div>
          {rows.map(([start, end, kind, avail]) => (
            <div key={`${start}-${end}-${kind}`} className={listRow}>
              <span className="pm-plist-when">{rangeLabel(start, end, locale)}</span>
              <span className="text-right">{avail != null ? t("figures.plantAvail", { mw: formatDecimal(avail, 0, locale) }) : ""}</span>
              <span className={kind === "U" ? "pm-plist-sub is-unplanned" : "pm-plist-sub"}>
                {kind === "U" ? t("figures.plantUnplannedOutage") : t("figures.plantPlannedMaint")}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Redispatch measures of the last 30 days whose plant name matches one of `names`; null while loading. */
export function usePlantRedispatch(names: string[]): RedispatchEvent[] | null {
  const [state, setState] = useState<{ key: string; events: RedispatchEvent[] } | null>(null);
  const keys = useMemo(() => [...new Set(names.filter(Boolean).map(plantMetaKey))].filter((k) => k.length >= 3), [names]);
  const keyStr = keys.join("|");
  useEffect(() => {
    if (!keyStr) return;
    let cancelled = false;
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 86_400_000);
    void fetchRedispatchEvents({ from: from.toISOString(), to: to.toISOString() })
      .then((res) => {
        if (cancelled) return;
        const wanted = keyStr.split("|").filter(Boolean);
        const all = res.ok ? res.events : [];
        setState({
          key: keyStr,
          events: all.filter((e) => {
            const k = plantMetaKey(e.plant);
            return wanted.some((w) => k === w || (k.length >= 5 && (k.includes(w) || w.includes(k))));
          }).sort((a, b) => b.begin.localeCompare(a.begin)),
        });
      })
      .catch(() => { if (!cancelled) setState({ key: keyStr, events: [] }); });
    return () => { cancelled = true; };
  }, [keyStr]);
  return state && state.key === keyStr ? state.events : null;
}

export function redispatchSums(events: RedispatchEvent[] | null) {
  const list = events ?? [];
  const sum = (dir: "decrease" | "increase") =>
    list.filter((e) => parseRedispatchDirection(e.direction) === dir).reduce((s, e) => s + (e.energyMwh ?? 0), 0);
  return { curtailedMwh: sum("decrease"), raisedMwh: sum("increase"), count: list.length };
}

export function PlantRedispatch({ events, limit = 5 }: { events: RedispatchEvent[] | null; limit?: number }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const [all, setAll] = useState(false);
  const rows = all ? events ?? [] : (events ?? []).slice(0, limit);
  return (
    <section className="pm-card pm-plist" aria-labelledby="rd-h">
      <div className="pm-plist-head">
        <h2 id="rd-h">{t("figures.plantRedispatch")}</h2>
        {events && events.length > limit ? (
          <button type="button" onClick={() => setAll((v) => !v)}>
            {all ? "−" : t("figures.plantAllCount", { count: String(events.length) })}
          </button>
        ) : null}
      </div>
      {events == null ? <p className="pm-plist-sub">{t("common.loading")}</p> : events.length === 0 ? (
        <p className="pm-plist-sub">{t("figures.plantNone")}</p>
      ) : (
        <div>
          {rows.map((e) => (
            <div key={`${e.begin}-${e.end}-${e.direction}-${e.energyMwh}`} className={listRow}>
              <span className="pm-plist-when">{rangeLabel(Date.parse(e.begin), Date.parse(e.end ?? e.begin), locale)}</span>
              <strong className="text-right">{e.energyMwh != null ? `${formatDecimal(e.energyMwh, 0, locale)} MWh` : ""}</strong>
              <span className="pm-plist-sub">
                {parseRedispatchDirection(e.direction) === "decrease" ? t("figures.plantCurtailedShort") : t("figures.plantRaisedShort")}
                {e.meanMw != null ? ` · Ø ${formatDecimal(e.meanMw, 0, locale)}` : ""}
                {e.maxMw != null ? ` · max ${formatDecimal(e.maxMw, 0, locale)} MW` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
