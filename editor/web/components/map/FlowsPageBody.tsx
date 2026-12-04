"use client";
import "@/lib/i18n/ns/map";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { BorderFlowsMapLoader } from "@/figures/BorderFlowsMapLoader";
import type { BorderFlowsSnapshot } from "@/figures/BorderFlowsPanel";
import { formatDecimal, formatNumber } from "@/lib/i18n/format";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { getLocalizedPresetName } from "@/lib/i18n/map-labels-localize";
import { THEMATIC_MAP_PRESETS_EXTENDED } from "@/lib/thematic-maps/presets";
import { DEFAULT_ZONE, isSyncZone, zoneLabel, type SyncZoneCode } from "@/lib/zone-labels";
import { useZone } from "@/lib/zone/zone-context";

/** SE_2 → SE2, IT_NORD → IT-Nord, DE_LU → DE-LU */
const flowCode = (z: string) =>
  z.replace(/_(\d+)$/, "$1").replace(/_([A-Z]{3,})$/, (_m, w: string) => `-${w[0]}${w.slice(1).toLowerCase()}`).replace(/_/g, "-");

const gw = (mw: number, locale: SupportedLocale) => {
  const v = Math.abs(mw) / 1000;
  return v > 0 && v < 0.05 ? `<${formatNumber(0.1, { minimumFractionDigits: 1 }, locale)}` : formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale);
};

/** Large switch between the three map kinds (grid, prices and flows, installations). */
export function MapModeCards({ active }: { active: "grid" | "flows" | "plants" }) {
  const t = useTranslations();
  const cards = [
    { id: "grid", href: "/map", title: t("common.navGrid"), badge: t("map.badgeWorld"), sub: t("map.cardGridSub") },
    { id: "flows", href: "/europe-flows", title: t("map.cardFlowsTitle"), badge: t("map.badgeEurope"), sub: t("map.cardFlowsSub") },
    { id: "plants", href: "/maps/templates", title: t("common.navPlants"), badge: t("common.coverageDe"), sub: t("map.cardPlantsSub"), de: true },
  ] as const;
  return (
    <nav aria-label={t("common.navMaps")} className="pm-mapcards">
      {cards.map((c) => (
        <Link key={c.id} href={c.href} aria-current={active === c.id ? "page" : undefined}>
          <span className="pm-mapcards-top">
            <strong>{c.title}</strong>
            <span className={"de" in c ? "pm-badge pm-badge-de" : "pm-badge"}>{c.badge}</span>
          </span>
          <span className="pm-mapcards-sub">{c.sub}</span>
        </Link>
      ))}
    </nav>
  );
}

function FlowsAside({ snap }: { snap: BorderFlowsSnapshot | null }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { zone: ctxZone } = useZone();
  const zone = (snap?.focusZone ?? (isSyncZone(ctxZone) ? ctxZone : DEFAULT_ZONE)) as SyncZoneCode;

  const borders = useMemo(() => {
    if (!snap) return [];
    if (snap.mode === "zone") {
      const net = new Map<SyncZoneCode, number>();
      for (const f of snap.exportFlows) net.set(f.counterpart, (net.get(f.counterpart) ?? 0) + f.value);
      for (const f of snap.importFlows) net.set(f.counterpart, (net.get(f.counterpart) ?? 0) - f.value);
      return [...net.entries()].map(([other, v]) => ({ other, net: v }));
    }
    return snap.europeBorders
      .filter((b) => b.a === zone || b.b === zone)
      .map((b) => {
        const ab = b.netFlowAB ?? b.exportAB - b.importAB;
        return b.a === zone ? { other: b.b, net: ab } : { other: b.a, net: -ab };
      });
  }, [snap, zone]);
  const sortedBorders = [...borders].sort((x, y) => Math.abs(y.net) - Math.abs(x.net));
  const top = useMemo(() => (snap?.europeBorders ?? [])
    .map((b) => {
      const ab = b.netFlowAB ?? b.exportAB - b.importAB;
      return ab >= 0 ? { from: b.a, to: b.b, v: ab } : { from: b.b, to: b.a, v: -ab };
    })
    .sort((x, y) => y.v - x.v)
    .slice(0, 5), [snap]);

  const totals = snap?.zoneTotals[zone];
  const price = snap?.metric?.values[zone];
  const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString(toBcp47(locale), { hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <aside className="pm-flows-aside" aria-labelledby="flows-zone-h">
      <h2 id="flows-zone-h">{zoneLabel(zone, locale)}</h2>
      <dl>
        {snap?.metric && price != null ? (
          <>
            <dt>{snap.metric.label}{snap.metric.valueAt ? `, ${time(snap.metric.valueAt)}` : ""}</dt>
            <dd>{formatDecimal(price, 2, locale)} {snap.metric.unit}</dd>
          </>
        ) : null}
        {totals ? (
          <>
            <dt>{t("map.asideExport")}</dt><dd>{gw(totals.exportTotal, locale)} GW</dd>
            <dt>{t("map.asideImport")}</dt><dd>{gw(totals.importTotal, locale)} GW</dd>
            <dt>{t("map.asideNet")}</dt><dd>{totals.exportTotal >= totals.importTotal ? "" : "−"}{gw(totals.exportTotal - totals.importTotal, locale)} GW</dd>
          </>
        ) : null}
      </dl>
      {sortedBorders.length ? (
        <div className="pm-flows-block">
          <span>{t("map.asidePerBorder")}{snap?.flowsAt ? ` · ${time(snap.flowsAt)}` : ""}</span>
          <div className="pm-flows-grid3">
            {sortedBorders.map((b) => (
              <div key={b.other} className="contents">
                <span>{zoneLabel(b.other, locale)}</span>
                <span className="pm-flows-dir">{Math.abs(b.net) < 50 ? "–" : b.net > 0 ? "→" : "←"}</span>
                <strong>{gw(b.net, locale)}</strong>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {top.length ? (
        <div className="pm-flows-block">
          <span>{t("map.asideTopFlows")}</span>
          <div className="pm-flows-grid2">
            {top.map((f) => (
              <div key={`${f.from}-${f.to}`} className="contents">
                <span>{flowCode(f.from)} → {flowCode(f.to)}</span>
                <strong>{gw(f.v, locale)}</strong>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="pm-flows-links">
        <Link href="/statistics"><span>{t("map.asideData", { zone })}</span><span aria-hidden>›</span></Link>
        <Link href="/statistics/international/border-flows"><span>{t("map.asideAllFlows")}</span><span aria-hidden>›</span></Link>
      </div>
    </aside>
  );
}

/** European prices and flows, with zone details selected directly on the map. */
export default function FlowsPageBody() {
  const t = useTranslations();
  const { locale } = useLocale();
  const [snap, setSnap] = useState<BorderFlowsSnapshot | null>(null);
  const onSnapshot = useCallback((s: BorderFlowsSnapshot) => setSnap(s), []);
  const templates = THEMATIC_MAP_PRESETS_EXTENDED.filter((p) => !p.slug.startsWith("operator-")).slice(0, 6);

  return (
    <div className="pm-maps pm-flows-page">
      <header className="pm-maps-head">
        <h1>{t("map.cardFlowsTitle")} <span className="pm-badge">{t("map.badgeEurope")}</span></h1>
      </header>
      <div className="pm-flows-row">
        <section className="pm-flows-card" aria-label={t("map.cardFlowsTitle")}>
          <BorderFlowsMapLoader layout="embedded" onSnapshot={onSnapshot} />
        </section>
        <FlowsAside snap={snap} />
      </div>
      <section className="pm-mastr" aria-labelledby="mastr-h">
        <div className="pm-mastr-head">
          <h2 id="mastr-h">{t("map.mastrTitle")} <span className="pm-badge pm-badge-de">{t("common.coverageDe")}</span></h2>
          <Link href="/maps/create">{t("map.mastrCreate")}</Link>
        </div>
        <div className="pm-mastr-grid">
          {templates.map((p) => (
            <Link key={p.slug} href={`/maps/templates/${p.slug}`}>
              <strong>{getLocalizedPresetName(p.slug, locale)}</strong>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
