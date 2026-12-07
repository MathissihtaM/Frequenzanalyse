import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { containsRetiredOperator, stripRetiredOperators, migrateSavedEvaluation } from "./retired-operators.mjs";
import { getOperatorById, OPERATOR_LIST } from "./operator-registry";
import { decodeExplorationConfig, encodeExplorationConfig } from "./explorer-share-link";
import { normalizeLocalExploration } from "./local-exploration-names";
import { defaultExplorationsForZone } from "./explorer-defaults";

const retired = {operatorId:"quarter_hour_slope",params:{}};
test("removed operator is unavailable; valid source and result operations survive migration", () => {
  assert.equal(getOperatorById(retired.operatorId),undefined);
  assert.ok(!OPERATOR_LIST.some(op => op.id === retired.operatorId));
  const config=structuredClone(defaultExplorationsForZone("DE_LU")[0]!.config);
  const diff={operatorId:"diff",params:{}};
  config.series[0]!.sources[0]!.pipeline=[retired,diff];
  config.series[0]!.resultPipeline=[diff,retired];
  const migrated=stripRetiredOperators(config);
  assert.deepEqual(migrated.series[0]!.sources[0]!.pipeline,[diff]);
  assert.deepEqual(migrated.series[0]!.resultPipeline,[diff]);
  assert.equal(config.series[0]!.sources[0]!.pipeline.length,2,"migration must not mutate the input");
  assert.equal(containsRetiredOperator(normalizeLocalExploration(config)),false);
  assert.equal(containsRetiredOperator(decodeExplorationConfig(encodeExplorationConfig(config))),false);
});

test("legacy saved analyses lose obsolete correlation claims and retain their identity", () => {
  const item={id:"local-existing",name:"Meine Auswertung · r = 0,75440",folder:"Eigene/Tests",config:{series:[{sources:[{pipeline:[retired]}]}]}};
  const migrated=migrateSavedEvaluation(item);
  assert.equal(migrated.id,item.id);assert.equal(migrated.folder,item.folder);
  assert.ok(!migrated.name.includes("r ="));assert.match(migrated.name,/Operator entfernt/);
  assert.equal(containsRetiredOperator(migrated),false);
  assert.deepEqual(migrateSavedEvaluation(migrated),migrated,"migration is idempotent");
});

test("every selectable template and repository example is free of removed operators", () => {
  const templates=defaultExplorationsForZone("DE_LU");
  assert.ok(templates.length>=5);
  assert.equal(containsRetiredOperator(templates),false);
  for (const template of templates) {
    assert.ok(!template.name.includes("r ="));
    for (const variable of template.config.series) for (const source of variable.sources)
      for (const step of source.pipeline) assert.ok(getOperatorById(step.operatorId),step.operatorId);
  }
  const saved=JSON.parse(readFileSync(new URL("../saved-evaluations.json",import.meta.url),"utf8"));
  assert.equal(containsRetiredOperator(saved),false);
});
