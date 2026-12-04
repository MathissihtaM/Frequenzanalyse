import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { canUsePvOverview, loadPvOverview } from "./pv-overview";
import { groupHexPoints, hexAreaKm2AtLat } from "./hexbin-geojson";
import { getPresetBySlug } from "./presets";
import { normalizeHexbinDensityConfig } from "./hexbin-density";

const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });

test("only an unfiltered PV density map with the matching grid can use the overview", () => {
  const pv = normalizeHexbinDensityConfig(getPresetBySlug("pv-power")!);
  assert.ok(canUsePvOverview(pv));
  assert.ok(!canUsePvOverview({ ...pv, energyType: "wind" }));
  assert.ok(!canUsePvOverview({ ...pv, hexRadiusPx: 22 }));
  assert.ok(!canUsePvOverview({ ...pv, filterGroups: [{ logic: "and", constraints: [] }] }));
});

test("no strong archive version or missing overview falls back to points", async () => {
  const paths: string[] = [];
  globalThis.fetch = async (url, opts) => {
    paths.push(String(url));
    if (opts?.method === "HEAD") return new Response(null, { headers: { etag: '"0123456789abcdef0123456789abcdef"' } });
    return new Response(null, { status: 404 });
  };
  assert.equal(await loadPvOverview(), null);
  assert.match(paths[1], /mastr-pv-overview-v1-0123456789abcdef0123456789abcdef/);
  globalThis.fetch = async () => new Response(null, { headers: { etag: 'W/"old"' } });
  assert.equal(await loadPvOverview(), null);
});

test("ground area follows MapLibre's 512 px Mercator world and latitude", () => {
  const expected = 1.5 * Math.sqrt(3) * (40075.01668557849 / 512) ** 2;
  assert.ok(Math.abs(hexAreaKm2AtLat(0, 0, 1) - expected) < 1e-8);
  assert.ok(Math.abs(hexAreaKm2AtLat(60, 0, 1) - expected / 4) < 1e-8);
});

test("points near the sloping edge are assigned to the containing polygon", () => {
  const [cell] = groupHexPoints([{ x: 0.42 * Math.sqrt(3), y: 0.585 }], 1);
  assert.equal(cell.x, Math.sqrt(3) / 2);
  assert.equal(cell.y, 1.5);
});
