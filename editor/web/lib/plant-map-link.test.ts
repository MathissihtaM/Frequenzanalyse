import assert from "node:assert/strict";
import test from "node:test";

import { nearbyPlantUnits, pickPlantMapHit, plantMapQueries, plantMapQuery } from "./plant-map-link";

const hit = (collectionId: string, name: string, bruttoKw: number, lat = 51, lon = 6) => ({ id: name, collectionId, energyType: "", name, lat, lon, bruttoKw });

test("plantMapQuery keeps the site part", () => {
  assert.equal(plantMapQuery("Neurath, Block F"), "Neurath");
  assert.equal(plantMapQuery("Niederaußem K (BoA 1)"), "Niederaußem K");
  assert.equal(plantMapQuery("Datteln 4"), "Datteln 4");
});

test("pickPlantMapHit prefers the matching block, skips PV and wind", () => {
  const hits = [hit("mastr_pv", "PV Neurath F", 2000), hit("mastr_combustion", "Neurath D", 647000, 1), hit("mastr_combustion", "Neurath F", 1110000, 2)];
  assert.equal(pickPlantMapHit("Neurath, Block F", 1060, hits)?.lat, 2);
});

test("pickPlantMapHit falls back to the closest power", () => {
  const hits = [hit("mastr_wind", "Datteln Wind", 5500), hit("mastr_combustion", "Datteln 4", 1100000, 3), hit("mastr_combustion", "BHKW Datteln", 999, 4)];
  assert.equal(pickPlantMapHit("Datteln 4", 1052, hits)?.lat, 3);
  assert.equal(pickPlantMapHit("X", null, [hit("mastr_pv", "X", 1)]), null);
});

test("plantMapQueries strips plant-type prefixes", () => {
  assert.deepEqual(plantMapQueries("HKW Reuter West Block D").slice(0, 2), ["HKW Reuter West Block D", "Reuter West"]);
  assert.ok(plantMapQueries("HKW-Niehl-3").includes("Niehl"));
  assert.ok(plantMapQueries("Mehrum, Block 3", "KW Mehrum (KWM)").includes("Mehrum"));
});

test("nearbyPlantUnits puts the matching block first and drops far units", () => {
  const coords = {
    F: { name: "Neurath, Block F", lat: 51.038, lon: 6.612, mastr: "" },
    G: { name: "Neurath, Block G", lat: 51.038, lon: 6.612, mastr: "" },
    X: { name: "Lippendorf, Block S", lat: 51.18, lon: 12.37, mastr: "" },
  };
  const near = nearbyPlantUnits(coords, [6.63293, 51.03564], "Block G");
  assert.deepEqual(near.map((u) => u.eic), ["G", "F"]);
});
