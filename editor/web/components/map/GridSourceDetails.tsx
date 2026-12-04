"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Geometry } from "geojson";
import { useLocale } from "@/lib/i18n/locale-context";
import { fetchGridEntity, getGridDataBaseUrl, gridFeatureHasDetailDocument, type GridEntity, type GridRenderGroup, type GridSourceCredit } from "@/lib/grid-data";
import { getGridFirestoreProjectId } from "@/lib/grid-firestore-details";
import { fetchGridNetworkGeometry, hasGridNetworkGeometryTransport } from "@/lib/grid-network-geometry";
import { gridCompactSources, gridTechnicalRows } from "@/lib/grid-detail-display";
import { formatPowerKw, formatNumber } from "@/lib/i18n/format";
import { lineLengthMeters } from "@/lib/line-length";
import { loadOsmPlantWikidataCache, lookupGridPlantPhoto, type LoadedPlantPhotoCache } from "@/lib/osm-plant-wikidata-cache";
import { gridJaoFeatureEligible } from "@/lib/grid-jao-details";
import GridJaoDetails from "./GridJaoDetails";

type RenderGridPhoto = (properties: Record<string, unknown>) => ReactNode;
type GridSourceDetailsProps = { canonicalId: string; releaseId?: string; renderPhoto?: RenderGridPhoto; tileProperties?: Record<string, unknown>; sourceRegistry?: readonly GridSourceCredit[];
  onGeometryResolved?: (canonicalId: string, geometry: Geometry) => void };

export function GenerationGroupDetails({ entity, group, releaseId, renderPhoto, sourceRegistry = [] }: {
  entity: GridEntity; group: GridRenderGroup; releaseId?: string; renderPhoto?: RenderGridPhoto; sourceRegistry?: readonly GridSourceCredit[];
}) {
  const { locale } = useLocale();
  const de = locale === "de";
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(group.offset);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState<{ offset: number; group?: GridRenderGroup; error?: boolean } | null>(null);
  useEffect(() => {
    if (!open || offset === group.offset) return;
    const controller = new AbortController();
    void fetchGridEntity(entity.canonical_id, controller.signal, releaseId, { offset, limit: group.limit }).then(
      (next) => { if (!controller.signal.aborted) setPage({ offset, group: next.render_group, error: !next.render_group }); },
      () => { if (!controller.signal.aborted) setPage({ offset, error: true }); },
    );
    return () => controller.abort();
  }, [open, offset, group.offset, group.limit, entity.canonical_id, releaseId]);
  const current = offset === group.offset ? group : page?.offset === offset ? page.group : undefined;
  return <details className="mt-3 text-xs" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-neutral-600 pgm-dark:text-[var(--fg-subtle)]">{group.member_count} {de ? "zusammengefasste Einheiten" : "grouped units"}</summary>
    {open && <>
      {!current && <p role={page?.error ? "alert" : "status"} className="mt-2 text-[11px]">{page?.error ? (de ? "Einheiten konnten nicht geladen werden." : "Could not load units.") : (de ? "Lädt …" : "Loading …")}</p>}
      {current && <>
        <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto text-[11px]">
          {current.members.map((member) => <li key={member.canonical_id}>
            <button type="button" className="w-full break-words text-left underline" aria-expanded={selected === member.canonical_id}
              onClick={() => setSelected(selected === member.canonical_id ? null : member.canonical_id)}>
              {member.name || member.canonical_id} · {formatPowerKw(member.power_kw, locale)}
            </button>
            {selected === member.canonical_id && <GridSourceDetails key={member.canonical_id} canonicalId={member.canonical_id} releaseId={releaseId} renderPhoto={renderPhoto} sourceRegistry={sourceRegistry}
              tileProperties={{ canonical_id: member.canonical_id, entity_type: "generator", power: member.power_kw, energy_type: member.energy_type, source_ids: member.source_ids }} />}
          </li>)}
        </ul>
        {(current.offset > 0 || current.has_more) && <nav className="mt-2 flex items-center justify-between gap-2 text-[11px]" aria-label={de ? "Kraftwerksblöcke" : "Generating units"}>
          <button type="button" disabled={offset === 0} className="underline disabled:opacity-40" onClick={() => { setSelected(null); setOffset(Math.max(0, offset - group.limit)); }}>{de ? "Zurück" : "Previous"}</button>
          <span>{current.offset + 1}–{current.offset + current.members.length} / {current.member_count}</span>
          <button type="button" disabled={!current.has_more} className="underline disabled:opacity-40" onClick={() => { setSelected(null); setOffset(offset + group.limit); }}>{de ? "Weiter" : "Next"}</button>
        </nav>}
      </>}
    </>}
  </details>;
}

export function CompactDetails({ entity, error, pending, calculatedRouteLength, releaseId, renderPhoto, tileProperties = {}, sourceRegistry = [] }: GridSourceDetailsProps & {
  entity?: GridEntity; error?: boolean; pending?: boolean; calculatedRouteLength?: number | null;
}) {
  const { locale } = useLocale();
  const [photoCache, setPhotoCache] = useState<LoadedPlantPhotoCache | null>(null);
  useEffect(() => {
    if (!entity || !["plant", "generator"].includes(entity.entity_type)) return;
    let active = true;
    void loadOsmPlantWikidataCache().then((cache) => { if (active) setPhotoCache(cache); });
    return () => { active = false; };
  }, [entity]);
  const properties = { ...tileProperties, ...entity?.properties, ...entity?.admission?.display_properties };
  const rows = gridTechnicalRows(properties, locale);
  const routeLength = useMemo(() => calculatedRouteLength !== undefined ? calculatedRouteLength
    : entity?.detail_content?.complete === false ? null : lineLengthMeters(entity?.geometry), [entity, calculatedRouteLength]);
  if (routeLength !== null) rows.push({ key: "route_length", label: locale === "de" ? "Trassenlänge (ca.)" : "Route length (approx.)",
    value: `${formatNumber(routeLength >= 1000 ? routeLength / 1000 : routeLength, { maximumFractionDigits: routeLength >= 1000 ? 2 : routeLength < 10 ? 1 : 0 }, locale)} ${routeLength >= 1000 ? "km" : "m"}` });
  const sources = gridCompactSources(entity, tileProperties, sourceRegistry);
  const photo = entity && photoCache ? lookupGridPlantPhoto(photoCache, entity) : null;
  return <section className="mt-3" aria-label={locale === "de" ? "Technische Daten" : "Technical data"}>
    {rows.length > 0 && <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
      {rows.map((row) => <Fragment key={row.key}>
        <dt className="max-w-[11rem] shrink-0 leading-snug text-neutral-600 pgm-dark:text-[var(--fg-muted)]">{row.label}</dt>
        <dd className="m-0 min-w-0 break-words leading-snug text-neutral-900 pgm-dark:text-[var(--fg-strong)]">{row.value}</dd>
      </Fragment>)}
    </dl>}
    {!rows.length && pending && <p role="status" className="text-[11px] text-neutral-500">{locale === "de" ? "Technische Daten werden geladen …" : "Loading technical data …"}</p>}
    {error && <p role="status" className="mt-2 text-[10px] text-neutral-500">{locale === "de" ? "Weitere technische Daten sind derzeit nicht verfügbar." : "Additional technical data is currently unavailable."}</p>}
    {photo && renderPhoto?.({ ...photo })}
    {entity?.render_group && <GenerationGroupDetails entity={entity} group={entity.render_group} releaseId={releaseId} renderPhoto={renderPhoto} sourceRegistry={sourceRegistry} />}
    {sources.length > 0 && <footer className="mt-3 border-t border-neutral-200 pt-2 text-[10px] leading-relaxed text-neutral-500 pgm-dark:border-[var(--border-default)] pgm-dark:text-[var(--fg-muted)]">
      {sources.length > 0 && <span>{locale === "de" ? sources.length === 1 ? "Quelle: " : "Quellen: " : sources.length === 1 ? "Source: " : "Sources: "}
        {sources.map((source, index) => <Fragment key={source.key}>{index > 0 ? " · " : ""}{source.href
          ? <a href={source.href} title={source.title} target="_blank" rel="noopener noreferrer" className="underline">{source.label}</a>
          : <span title={source.title}>{source.label}</span>}</Fragment>)}
      </span>}
    </footer>}
  </section>;
}

/** Ordinary network details remain entirely in the tile/registry path: no billed missing-document reads. */
export default function GridSourceDetails(props: GridSourceDetailsProps) {
  let details: ReactNode;
  if (["line", "cable"].includes(String(props.tileProperties?.entity_type)) && hasGridNetworkGeometryTransport(props.releaseId)) {
    details = <GridNetworkGeometryDetails key={`${props.releaseId ?? ""}:${props.canonicalId}`} {...props} />;
  } else if (getGridFirestoreProjectId() && props.tileProperties && !gridFeatureHasDetailDocument(props.tileProperties)) {
    details = <CompactDetails {...props} />;
  } else {
    details = <GridDocumentDetails key={`${props.releaseId ?? ""}:${props.canonicalId}`} {...props} />;
  }
  return <>{details}{gridJaoFeatureEligible(props.tileProperties) && <GridJaoDetails key={`${props.releaseId ?? ""}:${props.canonicalId}`} canonicalId={props.canonicalId}
    releaseId={props.releaseId} entityType={String(props.tileProperties?.entity_type)} />}</>;
}

type NetworkDetailsResult = { canonicalId: string; releaseId?: string; calculatedRouteLength: number | null; entity?: GridEntity; error?: boolean };

/** One selection subscription; cancelling it cannot update a later selection. */
export function requestGridNetworkDetails(canonicalId: string, releaseId: string | undefined, receive: (value: NetworkDetailsResult) => void,
  { fetchGeometry = fetchGridNetworkGeometry, fetchEntity = fetchGridEntity,
    firestore = Boolean(getGridFirestoreProjectId()), backend = Boolean(getGridDataBaseUrl()), onGeometryResolved }:
  { fetchGeometry?: typeof fetchGridNetworkGeometry; fetchEntity?: typeof fetchGridEntity; firestore?: boolean; backend?: boolean;
    onGeometryResolved?: GridSourceDetailsProps["onGeometryResolved"] } = {}) {
  const controller = new AbortController();
  void (async () => {
    let failed = false;
    try {
      const network = await fetchGeometry(canonicalId, releaseId, controller.signal);
      if (controller.signal.aborted) return;
      if (network) {
        onGeometryResolved?.(canonicalId, network.geometry);
        // The reader checked the entire canonical route. Keep its scalar length,
        // not another large geometry copy or a fabricated source-detail entity.
        receive({ canonicalId, releaseId, calculatedRouteLength: network.length_m });
        return;
      }
    } catch { if (controller.signal.aborted) return; failed = true; }
    if (!firestore && backend) {
      try {
        const entity = await fetchEntity(canonicalId, controller.signal, releaseId, undefined, { complete: true });
        if (!controller.signal.aborted && entity.geometry && entity.detail_content?.complete !== false) onGeometryResolved?.(canonicalId, entity.geometry);
        if (!controller.signal.aborted) receive({ canonicalId, releaseId, entity,
          calculatedRouteLength: entity.detail_content?.complete === false ? null : lineLengthMeters(entity.geometry) });
        return;
      } catch { if (controller.signal.aborted) return; failed = true; }
    }
    if (!controller.signal.aborted) receive({ canonicalId, releaseId, calculatedRouteLength: null, error: failed });
  })();
  return () => controller.abort();
}

function GridNetworkGeometryDetails(props: GridSourceDetailsProps) {
  const [result, setResult] = useState<NetworkDetailsResult | null>(null);
  useEffect(() => requestGridNetworkDetails(props.canonicalId, props.releaseId, setResult,
    { onGeometryResolved: props.onGeometryResolved }), [props.canonicalId, props.releaseId, props.onGeometryResolved]);
  const current = result?.canonicalId === props.canonicalId && result?.releaseId === props.releaseId ? result : null;
  return <CompactDetails {...props} entity={current?.entity} calculatedRouteLength={current?.calculatedRouteLength}
    error={current?.error} pending={!current} />;
}

function GridDocumentDetails(props: GridSourceDetailsProps) {
  const { canonicalId, onGeometryResolved } = props;
  const [result, setResult] = useState<{ entity?: GridEntity; error?: boolean } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetchGridEntity(props.canonicalId, controller.signal, props.releaseId).then(
      (entity) => { if (!controller.signal.aborted) setResult({ entity }); },
      () => { if (!controller.signal.aborted) setResult({ error: true }); },
    );
    return () => controller.abort();
  }, [props.canonicalId, props.releaseId]);
  useEffect(() => {
    const entity = result?.entity;
    if (entity?.geometry && entity.detail_content?.complete !== false) onGeometryResolved?.(canonicalId, entity.geometry);
  }, [result, canonicalId, onGeometryResolved]);
  return <CompactDetails {...props} entity={result?.entity} error={result?.error} pending={!result} />;
}
