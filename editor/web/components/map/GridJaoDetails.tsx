"use client";

import { Fragment, useEffect, useState } from "react";
import { useLocale } from "@/lib/i18n/locale-context";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { fetchGridJaoDetails, gridJaoSourceUrl, type GridJaoDetails as JaoDetails, type GridJaoProfile } from "@/lib/grid-jao-details";

type Row = { label: string; value: string };
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : null;
function numeric(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return null;
  const number = Number(value.trim().replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

export function gridJaoRows(profile: GridJaoProfile, locale: SupportedLocale): { ratings: Row[]; electrical: Row[]; pst: Row[] } {
  const de = locale === "de", properties = profile.properties;
  const ratings: Row[] = [], electrical: Row[] = [], pst: Row[] = [];
  const format = (value: number) => new Intl.NumberFormat(toBcp47(locale), { maximumFractionDigits: 6 }).format(value);
  const addNumber = (rows: Row[], labelDe: string, labelEn: string, value: unknown, unit: string, factor = 1, signed = false) => {
    const number = numeric(value);
    if (number !== null && (signed || number >= 0)) rows.push({ label: de ? labelDe : labelEn,
      value: `${format(number * factor)}${unit ? ` ${unit}` : ""}${rows === ratings && number > 30000 ? (de ? " · Quellwert prüfen" : " · Check source value") : ""}` });
  };
  const addText = (rows: Row[], labelDe: string, labelEn: string, value: unknown) => {
    const item = text(value); if (item) rows.push({ label: de ? labelDe : labelEn, value: item });
  };
  const modes: Record<string, [string, string]> = { fixed: ["Fest", "Fixed"], seasonal: ["Saisonal", "Seasonal"], dlr: ["Dynamisch (DLR)", "Dynamic (DLR)"],
    range: ["Temperaturabhängiger Bereich", "Temperature-dependent range"] };
  if (profile.rating_modes?.length) ratings.push({ label: de ? "Rating-Angaben" : "Rating information",
    value: profile.rating_modes.map(mode => modes[mode.toLowerCase()]?.[de ? 0 : 1] ?? mode).join(" · ") });
  addNumber(ratings, "Fester Stromgrenzwert", "Fixed current limit", properties.current_fixed_a, "A");
  addNumber(ratings, "Stromgrenzwert min.", "Minimum current limit", properties.current_min_a, "A");
  addNumber(ratings, "Stromgrenzwert max.", "Maximum current limit", properties.current_max_a, "A");
  const periods = Array.isArray(profile.seasonal_context?.periods) ? profile.seasonal_context.periods : [];
  for (let n = 1; n <= 6; n++) {
    const metadata = periods.find(period => object(period) && period.period === n);
    const description = object(metadata) ? [text(metadata.label), text(metadata.description)].filter(Boolean).join(" · ") : "";
    const labelDe = `Periode ${n}${description ? ` (${description})` : ""}`, labelEn = `Period ${n}${description ? ` (${description})` : ""}`;
    addNumber(ratings, labelDe, labelEn, properties[`current_period_${n}_a`], "A");
  }
  addNumber(ratings, "DLR min. (Modell)", "DLR minimum (model)", properties.dlr_min_a, "A");
  addNumber(ratings, "DLR max. (Modell)", "DLR maximum (model)", properties.dlr_max_a, "A");
  addNumber(electrical, "Spannung", "Voltage", properties.voltage_v, "kV", 0.001);
  addNumber(electrical, "Sekundärspannung", "Secondary voltage", properties.secondary_voltage_v, "kV", 0.001);
  addNumber(electrical, "Widerstand R", "Resistance R", properties.resistance_ohm, "Ω", 1, true);
  addNumber(electrical, "Reaktanz X", "Reactance X", properties.reactance_ohm, "Ω", 1, true);
  addNumber(electrical, "Suszeptanz B", "Susceptance B", properties.susceptance_us, "µS", 1, true);
  addNumber(electrical, "Leitwert G", "Conductance G", properties.conductance_us, "µS", 1, true);
  addNumber(electrical, "JAO-Modelllänge", "JAO model length", properties.length_m, "km", 0.001);
  addNumber(electrical, "Nennscheinleistung", "Rated apparent power", properties.nominal_power_mva ?? properties.rated_power_mva, "MVA");
  addText(electrical, "Von", "From", properties.endpoint_from_name);
  addText(electrical, "Nach", "To", properties.endpoint_to_name);
  if (profile.pst) {
    const rawTaps = typeof profile.pst.taps_raw === "number" && Number.isFinite(profile.pst.taps_raw) ? String(profile.pst.taps_raw) : profile.pst.taps_raw;
    addText(pst, "Tapbereich (RAO, Original)", "Tap range (RAO, original)", rawTaps);
    addNumber(pst, "Tap min.", "Minimum tap", profile.pst.tap_min, "", 1, true);
    addNumber(pst, "Tap max.", "Maximum tap", profile.pst.tap_max, "", 1, true);
    addNumber(pst, "Phasenwinkel θ (Modellwert)", "Phase angle θ (model value)", profile.pst.theta_deg, "°", 1, true);
    const symmetry = profile.pst.symmetry === "symmetrical" ? (de ? "Symmetrisch" : "Symmetrical")
      : profile.pst.symmetry === "asymmetrical" ? (de ? "Asymmetrisch" : "Asymmetrical") : profile.pst.symmetry;
    addText(pst, "Symmetrie", "Symmetry", symmetry);
    addNumber(pst, "Phasenregelung (Original)", "Phase regulation (original)", profile.pst.phase_regulation_percent, "%", 1, true);
    addNumber(pst, "Winkelregelung (Original)", "Angle regulation (original)", profile.pst.angle_regulation_percent, "%", 1, true);
  }
  return { ratings, electrical, pst };
}

function Rows({ rows }: { rows: Row[] }) {
  return <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
    {rows.map((row, index) => <Fragment key={`${row.label}:${index}`}>
      <dt className="min-w-0 break-words text-neutral-600 pgm-dark:text-[var(--fg-subtle)]">{row.label}</dt>
      <dd className="m-0 min-w-0 break-words text-neutral-900 pgm-dark:text-[var(--fg-strong)]">{row.value}</dd>
    </Fragment>)}
  </dl>;
}

function OriginalData({ profile, locale }: { profile: GridJaoProfile; locale: SupportedLocale }) {
  const raw = profile.raw, de = locale === "de";
  if (!raw) return null;
  const headers = Array.isArray(raw.headers) ? raw.headers : [], values = Array.isArray(raw.values) ? raw.values : [];
  const groups = Array.isArray(raw.header_groups) ? raw.header_groups : [];
  return <details className="mt-3 text-[11px]">
    <summary className="cursor-pointer underline">{de ? "JAO-Originaldaten und Herkunft" : "JAO original data and provenance"}</summary>
    <p className="mt-2 break-words">{[text(profile.operator), text(profile.eic), text(profile.country)].filter(Boolean).join(" · ")}</p>
    <p className="mt-1 break-words">{[text(raw.member), text(raw.sheet), typeof raw.row === "number" ? `${de ? "Zeile" : "Row"} ${raw.row}` : null].filter(Boolean).join(" · ")}</p>
    {text(profile.comment) && <p className="mt-2 whitespace-pre-wrap break-words">{profile.comment}</p>}
    {text(profile.seasonal_context?.description) && <p className="mt-2 whitespace-pre-wrap break-words">{String(profile.seasonal_context?.description)}</p>}
    <div className="mt-2 max-h-72 overflow-auto">
      {values.length ? <table className="w-full text-left"><tbody>{values.map((value, index) => <tr key={index} className="align-top">
        <th className="max-w-[12rem] break-words py-1 pr-3 font-normal">{[text(groups[index]), text(headers[index])].filter(Boolean).join(" · ") || `${de ? "Spalte" : "Column"} ${index + 1}`}</th>
        <td className="whitespace-pre-wrap break-words py-1">{value == null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value)}</td>
      </tr>)}</tbody></table> : <pre className="whitespace-pre-wrap break-words">{JSON.stringify(raw, null, 2)}</pre>}
    </div>
  </details>;
}

function RelatedObservations({ profile, locale }: { profile: GridJaoProfile; locale: SupportedLocale }) {
  const observations = profile.related_observations, de = locale === "de";
  if (!observations?.length) return null;
  const roles: Record<string, string> = { remedial_action: de ? "Entlastungsmaßnahme" : "Remedial action",
    historical_model_change: de ? "Historische Modelländerung" : "Historical model change" };
  return <details className="mt-3 text-[11px]">
    <summary className="cursor-pointer underline">{de ? "Maßnahmen und Modelländerungen" : "Remedial actions and model changes"} ({observations.length})</summary>
    <p className="mt-2 text-[10px]">{de ? "Hinweise aus dem veröffentlichten Modell; kein Nachweis einer aktuell aktivierten Maßnahme." : "Notes from the published model; not evidence of an action currently being activated."}</p>
    <ul className="mt-2 space-y-3">{observations.map((observation, index) => <li key={text(observation.observation_id) ?? index}>
      {text(observation.name) && <p className="break-words font-semibold">{String(observation.name)}</p>}
      {text(observation.role) && <p className="break-words text-[10px]">{roles[String(observation.role)] ?? String(observation.role)}</p>}
      {text(observation.description) && <p className="mt-1 whitespace-pre-wrap break-words">{String(observation.description)}</p>}
      {object(observation.raw) && <details className="mt-1"><summary className="cursor-pointer">{de ? "Original" : "Original record"}</summary>
        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(observation.raw, null, 2)}</pre>
      </details>}
    </li>)}</ul>
  </details>;
}

export function GridJaoProfiles({ details, locale, entityType }: { details: JaoDetails; locale: SupportedLocale; entityType?: string }) {
  const de = locale === "de";
  return <section className="mt-3 border-t border-neutral-200 pt-3 pgm-dark:border-[var(--border-default)]" aria-label={de ? "JAO-Netzmodelldaten" : "JAO grid model data"}>
    <h4 className="text-xs font-semibold">JAO · {details.index.model_reference}</h4>
    <p className="mt-1 text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-muted)]">{de ? "Veröffentlichte Modellwerte; keine aktuellen Betriebswerte." : "Published model values; not current operating measurements."}</p>
    {details.profiles.map(profile => {
      const rows = gridJaoRows(profile, locale), isPst = profile.pst?.is_pst === true;
      const relation = details.index.relations?.[details.canonical_id]?.[profile.canonical_id];
      const branchSegment = relation?.role === "model_branch_segment";
      const url = gridJaoSourceUrl(profile.source?.url) ?? gridJaoSourceUrl(profile.evidence?.source_url) ?? gridJaoSourceUrl(details.index.source_url);
      return <details key={profile.canonical_id} className="mt-3 border-l-2 border-neutral-200 pl-2 pgm-dark:border-[var(--border-default)]">
        <summary className="cursor-pointer break-words text-xs font-semibold">{profile.name}{isPst ? " · PST" : ""}
          {branchSegment && <span className="mt-1 block text-[10px] font-normal text-neutral-500 pgm-dark:text-[var(--fg-muted)]">
            {de ? "JAO-Modellzweig zum ausgewählten Leitungsabschnitt" : "JAO model branch linked to the selected line section"}
          </span>}
        </summary>
        <p className="mt-1 text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-muted)]">
          {profile.entity_type === "transformer"
            ? [isPst ? (de ? "Phasenschiebertransformator (PST)" : "Phase-shifting transformer (PST)") : (de ? "Transformator" : "Transformer"),
              relation?.role === "station_device" || (!relation && entityType === "substation") ? (de ? "Gerät am zugeordneten Stationsstandort" : "Device at the linked substation") : null].filter(Boolean).join(" · ")
            : relation?.role === "station_connection" ? (de ? "Angeschlossener JAO-Modellzweig: Parameter der gesamten Verbindung." : "Connected JAO model branch: parameters of the entire connection.")
              : branchSegment ? (de ? "Die Karte zeigt einen Abschnitt dieser Verbindung. R, X, B/G, Modelllänge und Stromgrenzwerte gelten für den gesamten JAO-Modellzweig. Bei gemeinsam genutzter Geometrie ist damit kein einzelner Stromkreis identifiziert." : "The map shows a section of this connection. R, X, B/G, model length and current limits refer to the entire JAO model branch. This association does not identify an individual circuit on shared geometry.")
              : de ? "Parameter des gesamten JAO-Modellzweigs, nicht des einzelnen Kartensegments." : "Parameters of the complete JAO model branch, not the individual map segment."}
        </p>
        {(profile.operator || profile.eic) && <p className="mt-1 break-words text-[10px]">{[profile.operator, profile.eic].filter(Boolean).join(" · ")}</p>}
        {rows.ratings.length > 0 && <div className="mt-3"><h6 className="mb-2 text-[11px] font-semibold">{branchSegment
          ? (de ? "Belastbarkeit des JAO-Modellzweigs" : "Current ratings of the JAO model branch") : (de ? "Belastbarkeit" : "Current ratings")}</h6><Rows rows={rows.ratings} /></div>}
        {rows.electrical.length > 0 && <div className="mt-3"><h6 className="mb-2 text-[11px] font-semibold">{branchSegment
          ? (de ? "Elektrische Parameter des JAO-Modellzweigs" : "Electrical parameters of the JAO model branch") : (de ? "Elektrische Parameter" : "Electrical parameters")}</h6><Rows rows={rows.electrical} /></div>}
        {profile.properties.parameter_basis === "primary_side_neutral_tap" && <p className="mt-2 text-[10px]">{de ? "Parameter bezogen auf die Primärseite bei neutraler Tapstellung." : "Parameters refer to the primary side at the neutral tap position."}</p>}
        {profile.properties.length_basis === "tso_share_until_border" && <p className="mt-2 text-[10px]">{de ? "Modelllänge: TSO-Anteil bis zur Grenze." : "Model length: TSO share up to the border."}</p>}
        {rows.pst.length > 0 && <div className="mt-3"><h6 className="mb-2 text-[11px] font-semibold">{de ? "Stufenschalter und Phasenregelung" : "Tap changer and phase regulation"}</h6><Rows rows={rows.pst} /></div>}
        <RelatedObservations profile={profile} locale={locale} />
        <OriginalData profile={profile} locale={locale} />
        {url && <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[10px] underline">{de ? "Quelle: JAO" : "Source: JAO"}</a>}
      </details>;
    })}
  </section>;
}

type Result = { canonicalId: string; releaseId?: string; details?: JaoDetails | null; error?: boolean };
export function requestGridJaoDetails(canonicalId: string, releaseId: string | undefined, receive: (result: Result) => void,
  load = fetchGridJaoDetails, offset = 0) {
  const controller = new AbortController();
  void load(canonicalId, releaseId, controller.signal, { offset }).then(
    details => { if (!controller.signal.aborted) receive({ canonicalId, releaseId, details }); },
    () => { if (!controller.signal.aborted) receive({ canonicalId, releaseId, error: true }); },
  );
  return () => controller.abort();
}

export default function GridJaoDetails({ canonicalId, releaseId, entityType }: { canonicalId: string; releaseId?: string; entityType?: string }) {
  const { locale } = useLocale();
  const [result, setResult] = useState<Result | null>(null), [retry, setRetry] = useState(0);
  const [page, setPage] = useState<{ canonicalId: string; releaseId?: string; offset: number } | null>(null);
  const offset = page?.canonicalId === canonicalId && page.releaseId === releaseId ? page.offset : 0;
  useEffect(() => requestGridJaoDetails(canonicalId, releaseId, incoming => setResult(previous => {
    const sameSelection = previous?.canonicalId === canonicalId && previous.releaseId === releaseId;
    if (sameSelection && previous.details && incoming.error) return { ...previous, error: true };
    if (sameSelection && previous.details && incoming.details && offset > 0) {
      const profiles = new Map([...previous.details.profiles, ...incoming.details.profiles].map(profile => [profile.canonical_id, profile]));
      return { ...incoming, details: { ...incoming.details, offset: 0, profiles: [...profiles.values()] } };
    }
    return incoming;
  }), fetchGridJaoDetails, offset), [canonicalId, releaseId, retry, offset]);
  const current = result?.canonicalId === canonicalId && result?.releaseId === releaseId ? result : null;
  return <>{current?.details && <GridJaoProfiles details={current.details} locale={locale} entityType={entityType} />}
    {current?.details && current.details.profiles.length < current.details.total_profiles && !current.error && <button type="button"
      className="mt-2 text-[11px] underline disabled:opacity-50" disabled={offset >= current.details.profiles.length}
      onClick={() => setPage({ canonicalId, releaseId, offset: current.details!.profiles.length })}>
      {locale === "de" ? "Weitere JAO-Profile" : "More JAO profiles"} ({current.details.profiles.length}/{current.details.total_profiles})
    </button>}
    {current?.error && <p role="status" className="mt-3 text-[10px] text-neutral-500">
    {locale === "de" ? "JAO-Zusatzdaten derzeit nicht verfügbar." : "JAO supplementary data is currently unavailable."}{" "}
    <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>{locale === "de" ? "Erneut versuchen" : "Retry"}</button>
  </p>}</>;
}
