/**
 * ENTSO-E Transparency: deutsche Titel/Beschreibungen und MoP-Bezüge.
 * Quelle: shared/entsoe-series-metadata.json (MoP DDD, REST-API Guide).
 */

import metadata from "../../shared/entsoe-series-metadata.json";
import { getPsrLabelDe } from "@/lib/generation-source-colors";

export type EntsoeSeriesMeta = {
  regArticle: string;
  nameEn: string;
  titleDe: string;
  descriptionDe: string;
};

type TemplateRow = EntsoeSeriesMeta & { match: string };

const SERIES = metadata.series as Record<string, Omit<EntsoeSeriesMeta, never>>;
const TEMPLATES = metadata.templates as TemplateRow[];

const NEIGHBOR_LABELS: Record<string, string> = {
  AT: "Österreich",
  BE: "Belgien",
  CH: "Schweiz",
  CZ: "Tschechien",
  DK_1: "Dänemark (DK1)",
  DK_2: "Dänemark (DK2)",
  FR: "Frankreich",
  NL: "Niederlande",
  NO_2: "Norwegen (NO2)",
  PL: "Polen",
  SE_4: "Schweden (SE4)",
};

function neighborFromBlob(blobPath: string): { code: string; label: string } | null {
  const m = blobPath.match(
    /(?:^|\/)(?:export_to_|import_from_|day_ahead_|intraday_|ntc_day_ahead_|ntc_week_ahead_|ntc_month_ahead_|ntc_year_ahead_)([A-Z0-9_]+)\.json$/,
  );
  if (m) {
    const code = m[1]!;
    return { code, label: NEIGHBOR_LABELS[code] ?? code };
  }
  const base = blobPath.split("/").pop()?.replace(".json", "") ?? "";
  if (NEIGHBOR_LABELS[base]) return { code: base, label: NEIGHBOR_LABELS[base]! };
  return null;
}

function psrFromBlob(blobPath: string): { code: string; label: string } | null {
  const m = blobPath.match(/\/(B\d{2})\.json$/);
  if (!m) return null;
  const code = m[1]!;
  return { code, label: getPsrLabelDe(code) };
}

function formatTemplate(
  template: string,
  ctx: { neighbor?: string; neighborCode?: string; psr?: string; psrLabel?: string },
): string {
  return template
    .replaceAll("{neighbor}", ctx.neighbor ?? "")
    .replaceAll("{neighborCode}", ctx.neighborCode ?? "")
    .replaceAll("{psr}", ctx.psr ?? "")
    .replaceAll("{psrLabel}", ctx.psrLabel ?? "");
}

function matchTemplate(blobPath: string): TemplateRow | undefined {
  for (const tpl of TEMPLATES) {
    const re = new RegExp(
      "^" + tpl.match.replace(/\./g, "\\.").replace(/\*/g, ".*").replace(/\?/g, ".") + "$",
    );
    if (re.test(blobPath)) return tpl;
  }
  return undefined;
}

/** Lookup für Blob-Pfad (relativ unter `data/`). */
export function lookupEntsoeSeriesMeta(blobPath: string): EntsoeSeriesMeta | undefined {
  const key = blobPath.replace(/^\/+/, "").replace(/^data\//, "");
  const exact = SERIES[key];
  if (exact) return exact;

  const tpl = matchTemplate(key);
  if (!tpl) return undefined;

  const nb = neighborFromBlob(key);
  const psr = psrFromBlob(key);
  return {
    regArticle: tpl.regArticle,
    nameEn: tpl.nameEn,
    titleDe: formatTemplate(tpl.titleDe, {
      neighbor: nb?.label,
      neighborCode: nb?.code,
      psr: psr?.code,
      psrLabel: psr?.label,
    }),
    descriptionDe: formatTemplate(tpl.descriptionDe, {
      neighbor: nb?.label,
      neighborCode: nb?.code,
      psr: psr?.code,
      psrLabel: psr?.label,
    }),
  };
}

export function entsoeSeriesDescription(blobPath: string): string | undefined {
  return lookupEntsoeSeriesMeta(blobPath)?.descriptionDe;
}

export function entsoeSeriesTitle(blobPath: string): string | undefined {
  return lookupEntsoeSeriesMeta(blobPath)?.titleDe;
}

/** Kurztext für Statistikseiten — optional mit Zusatzkontext. */
export function entsoeStatPageDescription(primaryBlob: string, extra?: string): string {
  const base = entsoeSeriesDescription(primaryBlob);
  if (!base) return extra ?? "ENTSO-E-Zeitreihe für DE-LU.";
  return extra ? `${base} ${extra}` : base;
}
