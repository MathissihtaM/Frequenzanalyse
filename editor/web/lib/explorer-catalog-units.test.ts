import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTSOE_CATALOG } from "./entsoe-catalog";

test("analytics uses the published units for reserve prices, market premiums and negative-price duration", () => {
  const expected: Record<string, string> = {
    "market/balancing/reserve_prices_fcr.json": "EUR/MW/h",
    "market/balancing/activated_balancing_energy_prices.json": "EUR/MWh",
    "market/market_premium_monthly.json": "ct/kWh",
    "market/market_premium_annual.json": "ct/kWh",
    "market/prices/negative_hours_1h.json": "h",
    "market/prices/negative_hours_3h.json": "h",
    "market/prices/negative_hours_4h.json": "h",
    "market/prices/negative_hours_6h.json": "h",
  };
  for (const [blobPath, unit] of Object.entries(expected)) {
    assert.equal(ENTSOE_CATALOG.find((entry) => entry.blobPath === blobPath)?.unit, unit, blobPath);
  }
});
