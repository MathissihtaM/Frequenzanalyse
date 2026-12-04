import assert from "node:assert/strict";
import test from "node:test";
import { PMTiles } from "pmtiles";
import type { LngLatBounds } from "maplibre-gl";
import { PvDetailArchive } from "./pv-detail-archive";

test("opening and zooming share the first detail read, including while it is in flight", async t => {
  const archive = new PvDetailArchive("https://example.test/tiles.pmtiles");
  t.mock.method(archive, "getHeader", async () => ({ minLon: 6, maxLon: 15, minLat: 47, maxLat: 55 }));
  const bounds = { getWest: () => 10, getEast: () => 10.1, getNorth: () => 51.1, getSouth: () => 51 } as LngLatBounds;
  let finish!: (value: { data: ArrayBuffer }) => void;
  const response = new Promise<{ data: ArrayBuffer }>(resolve => { finish = resolve; });
  const read = t.mock.method(PMTiles.prototype, "getZxy", () => response);
  const controller = new AbortController();
  const warm = archive.warm(bounds, controller.signal);
  await Promise.resolve();
  const [z, x, y] = [6, 33, 21] as const;
  assert.deepEqual(read.mock.calls[0].arguments.slice(0, 3), [z, x, y]);
  const pending = archive.getZxy(z, x, y);
  finish({ data: new Uint8Array([17]).buffer });
  await warm;
  const first = await pending;
  structuredClone(first!.data, { transfer: [first!.data] });
  assert.equal(new Uint8Array((await archive.getZxy(z, x, y))!.data)[0], 17);
  assert.equal(read.mock.callCount(), 1);
  controller.abort();
  await archive.getZxy(z, x, y);
  assert.equal(read.mock.callCount(), 2);
});
