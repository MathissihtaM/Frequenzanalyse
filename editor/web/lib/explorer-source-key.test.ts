import assert from "node:assert/strict";
import test from "node:test";

import { explorerSourceKey, uniqueExplorerSources } from "@/lib/explorer-source-key";

test("uniqueExplorerSources keeps same catalogId in different zones", () => {
  const sources = uniqueExplorerSources([
    { catalogId: "gen.B16", zone: "AT", pipeline: [] },
    { catalogId: "gen.B16", zone: "FR", pipeline: [] },
  ]);
  assert.equal(sources.length, 2);
  assert.equal(sources[0]?.zone, "AT");
  assert.equal(sources[1]?.zone, "FR");
  assert.notEqual(
    explorerSourceKey(sources[0]!.catalogId, sources[0]!.zone),
    explorerSourceKey(sources[1]!.catalogId, sources[1]!.zone),
  );
});

test("uniqueExplorerSources dedupes identical catalogId and zone", () => {
  const sources = uniqueExplorerSources([
    { catalogId: "AT.gen.B16", zone: "AT", pipeline: [] },
    { catalogId: "AT.gen.B16", zone: "AT", pipeline: [] },
  ]);
  assert.equal(sources.length, 1);
});
