/** Convert compatible power or spot-price units to the explicitly labelled axis. */
export function chartPowerUnitScale(source: unknown, target: string): number {
  const watts: Record<string, number> = { W: 1, kW: 1e3, MW: 1e6, GW: 1e9 };
  const from = typeof source === "string" ? watts[source.trim()] : undefined;
  const to = watts[target.trim()];
  if (from && to) return from / to;
  const priceUnits: Record<string, number> = { "EUR/MWh": 1, "€/MWh": 1, "ct/kWh": 10 };
  const priceFrom = typeof source === "string" ? priceUnits[source.trim()] : undefined;
  const priceTo = priceUnits[target.trim()];
  return priceFrom && priceTo ? priceFrom / priceTo : 1;
}
