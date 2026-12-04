import assert from "node:assert/strict";
import test from "node:test";

import { maxLookaheadMsForPaths } from "@/lib/entsoe-lookahead";
import { MS_HOUR } from "@/lib/time-units";

test("explicit neighbor price paths use the same future window as the local price", () => {
  const catalog = new Map([["market/prices/day_ahead.json", 96]]);
  assert.equal(maxLookaheadMsForPaths(["zones/AT/market/prices/day_ahead.json"], catalog), 96 * MS_HOUR);
  assert.equal(maxLookaheadMsForPaths(["zones/AT/market/prices/day_ahead.json"], new Map()), 48 * MS_HOUR);
});

test("actual neighbor data has no future display window", () => {
  assert.equal(maxLookaheadMsForPaths(["zones/AT/generation/actual/B16.json"], new Map()), 0);
});
