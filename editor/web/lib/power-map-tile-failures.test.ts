import assert from "node:assert/strict";
import { test } from "node:test";

import { retireAbortedTileFailure } from "./power-map-tile-failures.ts";

test("retiring an offscreen tile removes only its exact failure, preserving a current hole", () => {
  const failures = new Map([
    ["power", new Set(["old-offscreen", "current-hole"])],
    ["power-world", new Set(["other-source-hole"])],
  ]);
  assert.equal(retireAbortedTileFailure(failures, {
    type: "sourcedataabort", sourceId: "power", tile: { aborted: true, tileID: { key: "old-offscreen" } },
  }), true);
  assert.deepEqual([...failures.get("power")!], ["current-hole"]);
  assert.deepEqual([...failures.get("power-world")!], ["other-source-hole"]);
});

test("a retired final tile permits viewport recovery without clearing source-level failures", () => {
  const sourceFailures = new Set(["power"]);
  const tiles = new Map([["power", new Set(["123"])]]);
  assert.equal(retireAbortedTileFailure(tiles, {
    type: "sourcedataabort", sourceId: "power", tile: { aborted: true, tileID: { key: 123 } },
  }), true);
  assert.equal(tiles.size, 0);
  assert.equal(sourceFailures.has("power"), true);
});

test("idle, source-loaded state and an unconfirmed abort never hide a tile hole", () => {
  for (const event of [
    { type: "idle" },
    { type: "sourcedata", sourceId: "power", tile: { aborted: true, tileID: { key: "hole" } } },
    { type: "sourcedataabort", sourceId: "power", tile: { aborted: false, tileID: { key: "hole" } } },
    { type: "sourcedataabort", sourceId: "power", tile: { tileID: { key: "hole" } } },
    { type: "sourcedataabort", sourceId: "power", tile: { aborted: true } },
    { type: "sourcedataabort", sourceId: "power", tile: { aborted: true, tileID: { key: "unrelated" } } },
  ]) {
    const failures = new Map([["power", new Set(["hole"])]]);
    assert.equal(retireAbortedTileFailure(failures, event), false);
    assert.deepEqual([...failures.get("power")!], ["hole"]);
  }
});
