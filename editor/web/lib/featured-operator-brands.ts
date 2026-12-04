/**
 * Kuratierte Top-Anlagenbetreiber für /map/operators.
 *
 * Auswahl nach öffentlich zugänglichen Branchenrankings (Stand 2024/2025), u. a.:
 * - Statista: Größte Kraftwerksbetreiber nach Nettonennleistung in Deutschland 2025
 *   (EnBW #1, LEAG #2)
 * - BNetzA / Bundeskartellamt Monitoringbericht: „Big Five“ konventionelle Erzeugung
 *   (RWE, Uniper, Vattenfall, EnBW, LEAG)
 * - Clean Energy Wire: Überblick größter deutscher Energieversorger
 * - Branchenberichte zu führenden Wind-/Solar-Betreibern (wpd, Enerparc, PNE, juwi, …)
 *
 * Anzeige-Zahlen (Anlagen, MW) kommen live aus dem Marktstammdatenregister (≥ 100 kW).
 */
export type FeaturedOperatorBrand = {
  /** Anzeigename in der Liste */
  label: string;
  /** Suchbegriff für MaStR-Abfrage */
  query: string;
};

export const FEATURED_OPERATOR_BRANDS: readonly FeaturedOperatorBrand[] = [
  { label: "EnBW", query: "EnBW" },
  { label: "LEAG", query: "LEAG" },
  { label: "RWE", query: "RWE" },
  { label: "Uniper", query: "Uniper" },
  { label: "Vattenfall", query: "Vattenfall" },
  { label: "E.ON", query: "E.ON" },
  { label: "Ørsted", query: "Ørsted" },
  { label: "STEAG", query: "STEAG" },
  { label: "MIBRAG", query: "MIBRAG" },
  { label: "Statkraft", query: "Statkraft" },
  { label: "wpd", query: "wpd" },
  { label: "BayWa r.e.", query: "BayWa" },
  { label: "PNE", query: "PNE" },
  { label: "Encavis", query: "Encavis" },
  { label: "Enerparc", query: "Enerparc" },
  { label: "juwi", query: "juwi" },
  { label: "Prokon", query: "Prokon" },
  { label: "ABO Wind", query: "ABO" },
  { label: "Energiekontor", query: "Energiekontor" },
  { label: "Alterric", query: "Alterric" },
  { label: "Mainova", query: "Mainova" },
  { label: "MVV Energie", query: "MVV" },
  { label: "SWS", query: "SWS" },
  { label: "Stadtwerke München", query: "Stadtwerke München" },
] as const;
