import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeExplorationConfig, encodeExplorationConfig } from "./explorer-share-link";
import { getDefaultExplorationById } from "./explorer-defaults";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");

test("shared configurations round-trip including UTF-8 labels and all display options", () => {
  const config = structuredClone(getDefaultExplorationById("pv-frequenz")!.config);
  config.diurnalShowPoints = true;
  config.series[0]!.displayName = "Électricité · Börse";
  const decoded = decodeExplorationConfig(encodeExplorationConfig(config));
  assert.ok(decoded);
  assert.deepEqual(decoded.series, config.series);
  assert.equal(decoded.chartType, config.chartType);
  assert.equal(decoded.presetId, config.presetId);
  assert.equal(decoded.diurnalShowPoints, true);
});

test("older valid links receive defaults for missing optional fields", () => {
  const config = structuredClone(getDefaultExplorationById("pv-frequenz")!.config);
  const source = config.series[0]!.sources[0]!;
  const decoded = decodeExplorationConfig(encode({ series: [{ variableName: "price", sources: [{ catalogId: source.catalogId }] }] }));
  assert.ok(decoded);
  assert.equal(decoded.chartType, "line");
  assert.equal(decoded.plotMode, "time");
  assert.equal(decoded.diurnalShowPoints, false);
  assert.equal(decoded.presetId, "30d");
  assert.equal(decoded.series[0]!.displayName, "price");
  assert.deepEqual(decoded.series[0]!.sources[0]!.pipeline, []);
});

test("legacy single-source links remain readable", () => {
  const decoded = decodeExplorationConfig(encode({ series: [{ variableName: "solar", catalogId: "gen.B16" }] }));
  assert.ok(decoded);
  assert.equal(decoded.series[0]!.sources[0]!.catalogId, "gen.B16");
});

test("malformed nested shared payloads show an invalid-link state instead of crashing the app", () => {
  for (const payload of [
    { series: [null] },
    { series: [{ variableName: "price" }] },
    { series: [{ variableName: "price", sources: [null] }] },
    { series: [{ variableName: "price", sources: [{ catalogId: "mkt.da", pipeline: [null] }] }] },
    { series: [{ variableName: "price", sources: [{ catalogId: "mkt.da", pipeline: "invalid" }] }] },
  ]) assert.equal(decodeExplorationConfig(encode(payload)), null);
  assert.equal(decodeExplorationConfig("invalid"), null);
});
