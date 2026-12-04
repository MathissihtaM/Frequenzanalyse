import assert from "node:assert/strict";
import { test } from "node:test";

import { plantDisplayName, plantSeriesStats, readablePlantName } from "./plant-names";

test("readablePlantName cleans registry styles", () => {
  assert.equal(readablePlantName("WALSUM_10"), "Walsum 10");
  assert.equal(readablePlantName("DEFARGE____1_____"), "Farge 1");
  assert.equal(readablePlantName("KW Boxberg Block Q"), "Boxberg, Block Q");
  assert.equal(readablePlantName("Niederaußem K (BoA 1)"), "Niederaußem K (BoA 1)");
  assert.equal(readablePlantName("BEXBACH_A_GESAMT"), "Bexbach A Gesamt");
  assert.equal(readablePlantName("11WD7LUNE2S--7-2"), "11WD7LUNE2S--7-2");
  assert.equal(readablePlantName("Datteln 4"), "Datteln 4");
});

test("plantSeriesStats integrates energy and idle share", () => {
  const H = 3_600_000;
  const stats = plantSeriesStats([{ t: 0, mw: 100 }, { t: H, mw: 0 }, { t: 2 * H, mw: 200 }]);
  assert.ok(stats);
  assert.equal(stats.meanMw, 100);
  assert.equal(stats.maxMw, 200);
  assert.equal(stats.energyMwh, 300);
  assert.equal(stats.idleShare, 1 / 3);
  assert.equal(plantSeriesStats([]), null);
});

test("plantDisplayName adds block and site", () => {
  assert.equal(plantDisplayName("Neurath F"), "Neurath, Block F");
  assert.equal(plantDisplayName("Block 3", "KW Mehrum (KWM)"), "Mehrum, Block 3");
  assert.equal(plantDisplayName("Kraftwerk Rostock"), "Rostock");
  assert.equal(plantDisplayName("PSW Goldisthal PSS A"), "PSW Goldisthal PSS A");
  assert.equal(plantDisplayName("Franken I"), "Franken I");
  assert.equal(plantDisplayName("KW Boxberg Block Q"), "Boxberg, Block Q");
  assert.equal(plantDisplayName("Datteln 4"), "Datteln 4");
});
