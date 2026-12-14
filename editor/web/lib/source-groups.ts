import type { CatalogEntry } from "./data-catalog-types";

export const SOURCE_TABS = [
  { id: "examples", label: "Berechnete Beispieldaten" },
  { id: "measurement", label: "Messdaten" },
  { id: "market", label: "Markt & Erzeugung" },
  { id: "region", label: "Regionen" },
  { id: "europe", label: "Europa" },
  { id: "operation", label: "Regelbetrieb" },
  { id: "tenders", label: "Ausschreibungen" },
  { id: "platforms", label: "IGCC · PICASSO · MARI" },
] as const;
export type SourceTab = typeof SOURCE_TABS[number]["id"];

/** Use stable source identities; labels can be translated independently. */
export function sourceGroup(entry: CatalogEntry): { tab: SourceTab; path: string[] } {
  const { id, group = "Weitere Quellen", label } = entry;
  if (id.startsWith("ex-")) return { tab: "examples", path: [group.replace("Berechnete Beispieldaten · ", ""), label.split(" · ").at(-1) ?? "Weitere Daten"] };
  if (id.startsWith("ep-")) {
    const parts = label.split(" · ");
    return { tab: "platforms", path: [parts[0]!, parts[1] ?? "Weitere Gebiete"] };
  }
  if (id.startsWith("rm-")) {
    const parts = label.split(" · ");
    const product = parts[0]!.replace(" CAPACITY", " · Regelleistung").replace(" ENERGY", " · Regelarbeit");
    const kind = ({ DEMANDS: "Bedarf", RESULTS: "Ergebnisse", MAXIMUM_EXCHANGE_LIMIT: "Austauschgrenzen" } as Record<string, string>)[parts[1]!] ?? parts[1] ?? "Weitere Daten";
    return { tab: "tenders", path: [product, kind] };
  }
  if (id.startsWith("rl-")) return { tab: "operation", path: [label.split(" · ")[0]!] };
  if (group.startsWith("Kontinentaleuropa")) return { tab: "europe", path: [group] };
  if (/Region|Messort|Großkraftwerke/.test(group)) return { tab: "region", path: [group] };
  if (["Messdaten", "Leistungsharmonische"].includes(group)) return { tab: "measurement", path: [group] };
  if (group === "Regelenergie") return { tab: "operation", path: ["Saldo und Ausgleichsenergie"] };
  return { tab: "market", path: [group] };
}

export type SourceGroupNode = { label: string; count: number; entries: CatalogEntry[]; children: SourceGroupNode[] };
export function groupSources(entries: readonly CatalogEntry[], locale = "de", depth = 0): SourceGroupNode[] {
  const groups = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    const label = sourceGroup(entry).path[depth] ?? "Weitere Quellen";
    groups.set(label, [...(groups.get(label) ?? []), entry]);
  }
  const compare = new Intl.Collator(locale, { numeric: true, sensitivity: "base" }).compare;
  return [...groups].sort(([a], [b]) => compare(a, b)).map(([label, members]) => {
    const nested = members.some(entry => sourceGroup(entry).path.length > depth + 1);
    return { label, count: members.length, entries: nested ? [] : [...members].sort((a, b) => compare(a.label, b.label) || compare(a.unit, b.unit) || compare(a.id, b.id)), children: nested ? groupSources(members, locale, depth + 1) : [] };
  });
}
