import test from "node:test";
import assert from "node:assert/strict";
import zones from "../figures/data/europe_zones_110m.json";
import type { Feature } from "geojson";
import { flowZoneLandAnchor, flowRectangleInsideZone } from "./border-flow-zone-anchor";
import { pointInFeatureLonLat } from "../figures/border-flow-geometry";
import { SYNC_ZONE_CODES } from "./zone-registry.generated";
import anchors from "./border-flow-zone-anchors.json";

test("every displayed zone gets an anchor on its own land, including islands and small zones", () => {
  assert.equal(zones.features.length, SYNC_ZONE_CODES.length);
  for (const feature of zones.features) {
    const anchor = flowZoneLandAnchor(feature as Feature);
    assert.ok(pointInFeatureLonLat(anchor[0], anchor[1], feature as Feature), `${feature.properties.zone}: anchor outside its zone`);
    const actual = anchors[feature.properties.zone as keyof typeof anchors];
    assert.ok(pointInFeatureLonLat(actual[0], actual[1], feature as Feature), `${feature.properties.zone}: generated anchor outside its zone`);
  }
});

test("containment rejects an unsampled coastal gap or hole inside the bar envelope", () => {
  const feature: Feature = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [
    [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
    [[4.6, 4.6], [4.9, 4.6], [4.9, 4.9], [4.6, 4.9], [4.6, 4.6]],
  ] } };
  assert.ok(flowRectangleInsideZone(1, 1, 3, 3, feature));
  assert.equal(flowRectangleInsideZone(3, 3, 7, 7, feature), false);
});
