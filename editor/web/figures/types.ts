/**
 * ISO-3166-1 alpha-3 der deutschen Nachbarstaaten (ohne ausschließlich marine Grenze;
 * in der Karte: Dänemark, Polen, Tschechien, Österreich, Schweiz, Frankreich, Luxemburg, Belgien, Niederlande).
 */
export type NeighborIso3 =
  | "DNK"
  | "POL"
  | "CZE"
  | "AUT"
  | "CHE"
  | "FRA"
  | "LUX"
  | "BEL"
  | "NLD";

export const NEIGHBOR_ISO3_LIST: NeighborIso3[] = [
  "DNK",
  "POL",
  "CZE",
  "AUT",
  "CHE",
  "FRA",
  "LUX",
  "BEL",
  "NLD",
];

export const NEIGHBOR_NAME_DE: Record<NeighborIso3, string> = {
  DNK: "Dänemark",
  POL: "Polen",
  CZE: "Tschechien",
  AUT: "Österreich",
  CHE: "Schweiz",
  FRA: "Frankreich",
  LUX: "Luxemburg",
  BEL: "Belgien",
  NLD: "Niederlande",
};

/** Eine gerichtete Größe von Deutschland zum Nachbarland (z. B. physikalischer Flow, Anteil …). */
export type GermanyNeighborFlow = {
  neighbor: NeighborIso3;
  /** Relative Größe; die Linienstärke skaliert über die Wurzel hieraus. */
  value: number;
};

/** `GermanyNeighborFlowsMap` wählt pro `neighbor` die Richtung mit dem größeren `value` (bei Gleichstand Export). */
export type GermanyNeighborFlowsMapProps = {
  /** Physikalischer Fluss DE-LU → Nachbar */
  exportFlows: GermanyNeighborFlow[];
  /** Physikalischer Fluss Nachbar → DE-LU */
  importFlows: GermanyNeighborFlow[];
  /** `fill`: SVG skaliert in einen höhenbegrenzten Elterncontainer (Fullscreen). */
  layout?: "default" | "fill";
  className?: string;
  /** Nach Wurzel-Normalisierung: minimaler und maximaler Strich in SVG-Pixeln */
  strokeRangePx?: readonly [number, number];
  /** Klick auf die Fläche eines ENTSO-Daten-Nachbarn: Detail-Seite Grenzfluss. */
  onNeighborClick?: (neighbor: NeighborIso3) => void;
  /** Klick auf die „Summe“-Balken in der Mitte: Gesamt-Zeitreihe. */
  onCenterSumClick?: () => void;
};
