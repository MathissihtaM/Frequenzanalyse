import test from "node:test";
import assert from "node:assert/strict";
import { sourceDefaultRange } from "./source-default-range";

test("delayed and annual publications start with a visible data window", () => {
  assert.equal(sourceDefaultRange(["market/prices/rebap.json", "market/prices/rebap_over.json"]), "90d");
  assert.equal(sourceDefaultRange(["market/market_premium_monthly.json", "market/market_premium_annual.json"]), "all");
  assert.equal(sourceDefaultRange(["market/prices/day_ahead.json"]), undefined);
  assert.equal(sourceDefaultRange(["market/prices/rebap.json", "market/prices/day_ahead.json"]), undefined);
});
