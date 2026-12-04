import assert from "node:assert/strict";
import { test } from "node:test";

import { getPsrColor, psrForBlobPath, withCanonicalGenerationColors } from "./generation-source-colors";

test("psrForBlobPath maps generation blobs to PSR codes", () => {
  assert.equal(psrForBlobPath("generation/actual/B16.json"), "B16");
  assert.equal(psrForBlobPath("zones/FR/generation/actual/B14.json"), "B14");
  assert.equal(psrForBlobPath("generation/forecast/wind_offshore_intraday.json"), "B18");
  assert.equal(psrForBlobPath("generation/installed_power/fossil_brown_coal___lignite.json"), "B02");
  assert.equal(psrForBlobPath("generation/consumption/hydro_pumped_storage.json"), "B10");
  assert.equal(psrForBlobPath("market/prices/day_ahead.json"), null);
});

test("withCanonicalGenerationColors keeps types consistent and shades repeats", () => {
  const out = withCanonicalGenerationColors([
    { path: "generation/forecast/solar_day_ahead.json", color: "#000000" },
    { path: "generation/forecast/solar_intraday.json", color: "#000000" },
    { path: "market/prices/day_ahead.json", color: "#123456" },
  ]);
  assert.equal(out[0]!.color, getPsrColor("B16"));
  assert.notEqual(out[1]!.color, out[0]!.color);
  assert.equal(out[2]!.color, "#123456");
});
