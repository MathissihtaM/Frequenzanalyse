/** Discovery rules affect navigation, never the underlying data or saved charts. */
export const STATISTICS_GLANCE_HREFS = [
  "/statistics/market/day-ahead-price",
  "/statistics/consumption/actual-load",
  "/statistics/generation/wind",
  "/statistics/generation/solar",
  "/statistics/generation/renewables-share-daily-average",
  "/statistics/market/net-position",
] as const;

/** These combined charts are essential entry points, not specialist comparisons. */
export const STATISTICS_CORE_COMBINED_HREFS: ReadonlySet<string> = new Set([
  "/statistics/generation/wind",
  "/statistics/generation/renewables-share-daily-average",
]);

/** These comparisons remain useful behind the collapsed specialist section. */
export const STATISTICS_DISCOVERY_COMBINED_HREFS: ReadonlySet<string> = new Set([
  ...STATISTICS_CORE_COMBINED_HREFS,
  "/statistics/market/voaa",
  "/statistics/grid/afrr-mfrr-optimization",
  "/statistics/grid/mol-deviations",
  "/statistics/grid/mfrr-satisfied",
  "/statistics/grid/nrv-difference",
  "/statistics/grid/nrv-saldo-comparison",
]);

/** Retain the old routes for bookmarks, but offer one entry per statistic. */
export const STATISTICS_CANONICAL_HREFS: Readonly<Record<string, string>> = {
  "/statistics/market/electricity-price": "/statistics/market/day-ahead-price",
  "/statistics/market/spot-price-ct-kwh": "/statistics/market/day-ahead-price",
  "/statistics/grid/redispatch-events": "/statistics/grid/redispatch-volume",
};

// Old names, common questions and industry abbreviations remain searchable.
export const STATISTICS_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  "/statistics/market/day-ahead-price": ["Strompreis", "Börsenpreis", "Boersenpreis", "Spotmarktpreis", "Strompreisindex", "ct/kWh", "electricity price", "spot price"],
  "/statistics/consumption/actual-load": ["Stromverbrauch", "Ist-Last", "Last", "Verbrauch", "actual load", "electricity consumption", "demand"],
  "/statistics/consumption/grid-load": ["Netzlast", "grid load", "Stromverbrauch"],
  "/statistics/consumption/residual-load": ["Residuallast", "Restlast", "residual load"],
  "/statistics/market/net-position": ["Netto-Position", "Nettoposition", "Handelssaldo", "Import", "Export", "net position", "trade balance"],
  "/statistics/grid/nrv-saldo": ["NRV", "Regelenergie", "Regelenergiesaldo", "Netzregelverbund", "balancing"],
  "/statistics/grid/control-area-balances": ["RZ-Saldi", "Regelzonen", "control area"],
  "/statistics/grid/redispatch-volume": ["Redispatch-Ereignisse", "Redispatch-Volumen", "Redispatch-Arbeit", "Engpassmanagement", "redispatch energy"],
  "/statistics/market/rebap": ["Ausgleichsenergiepreis", "reBAP", "imbalance price"],
  "/statistics/generation/psr-b12": ["Speicherwasser", "Sonstige Speicher", "reservoir", "hydro storage"],
  "/statistics/generation/installed-capacity": ["Installierte Kapazität", "Kraftwerksleistung", "installed capacity"],
  "/statistics/market/voaa": ["VoAA", "Wert vermiedener Aktivierung", "value of avoided activation", "Regelenergie"],
  "/statistics/market/gcc-ampel": ["GCC", "Ampel", "Regelenergie", "traffic light"],
  "/statistics/grid/mol-deviations": ["MOL", "Merit Order", "Regelenergie"],
  "/statistics/grid/afrr-mfrr-optimization": ["SRL", "MRL", "aFRR", "mFRR", "Regelenergie"],
  "/statistics/grid/mfrr-satisfied": ["mFRR", "MRL", "Regelenergie"],
  "/statistics/grid/activated-balancing-energy": ["aFRR", "mFRR", "SRL", "MRL", "Regelenergie"],
  "/statistics/international/ntc-week-ahead": ["NTC", "Grenzkapazität", "Übertragungskapazität", "Woche", "week ahead"],
  "/statistics/international/ntc-month-ahead": ["NTC", "Grenzkapazität", "Übertragungskapazität", "Monat", "month ahead"],
  "/statistics/international/ntc-year-ahead": ["NTC", "Grenzkapazität", "Übertragungskapazität", "Jahr", "year ahead"],
  "/statistics/international/scheduled-imports": ["Import", "Handelsprogramm", "scheduled imports"],
  "/statistics/international/scheduled-exports": ["Export", "Handelsprogramm", "scheduled exports"],
};

export function normalizeStatisticsSearch(text: string): string {
  return text.toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ß/g, "ss").trim();
}
