/**
 * Gemeinsamer Typ für manuelle und generierte Analytics-Datenquellen
 * (`lib/entsoe-catalog.ts`, `lib/entsoe-catalog.generated.ts`).
 */
export type CatalogEntry = {
  id: string;
  /** ENTSO-E bidding zone, e.g. DE_LU, AT, FR */
  zone: string;
  blobPath: string;
  label: string;
  shortLabel: string;
  unit: string;
  category: "erzeugung" | "last" | "markt" | "international" | "netz";
  /** Optionale Untergruppe innerhalb eines Kategorie-Tabs für Abschnittsüberschriften im UI. */
  group?: string;
};

/**
 * Vorgefertigte Variable-Konfiguration (Preset), die mit einem Klick im Explorer-Modal
 * geladen werden kann. Entspricht einer vorausgefüllten ExplorerSeriesConfig ohne Farbe.
 */
export type ExplorerPreset = {
  id: string;
  /** Anzeigename der Preset-Karte */
  label: string;
  /** Kurzbeschreibung, was die Variable darstellt */
  description: string;
  /** Katalog-IDs der Quellen (1–8) */
  catalogIds: string[];
  /** mathjs-Formel; leer = Summe aller Quellen */
  sourceFormula?: string;
  /** Comparison shortcuts create distinct chart variables instead of adding unlike values. */
  seriesGroups?: { catalogIds: string[]; variableName: string }[];
  /** Vorgeschlagener Variablenname */
  variableName: string;
};
