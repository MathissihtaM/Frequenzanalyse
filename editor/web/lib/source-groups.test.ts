import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTSOE_CATALOG } from "./entsoe-catalog";
import { SOURCE_TABS, groupSources, sourceGroup, type SourceGroupNode } from "./source-groups";

const flatten = (nodes: SourceGroupNode[]): string[] => nodes.flatMap(node => [...node.entries.map(e => e.id), ...flatten(node.children)]);
test("every source remains reachable exactly once in the grouped browser", () => {
  const actual = SOURCE_TABS.flatMap(tab => flatten(groupSources(ENTSOE_CATALOG.filter(e => sourceGroup(e).tab === tab.id))));
  assert.deepEqual(actual.sort(), ENTSOE_CATALOG.map(e => e.id).sort());
  assert.equal(new Set(actual).size, ENTSOE_CATALOG.length);
});

test("large reserve catalogs have product and area subgroups independent of catalog order", () => {
  const entries = ENTSOE_CATALOG.filter(e => e.id.startsWith("ep-") || e.id.startsWith("rm-"));
  for (const entry of entries) assert.equal(sourceGroup(entry).path.length, 2, entry.id);
  for (const tab of ["platforms", "tenders"] as const) {
    const members = entries.filter(e => sourceGroup(e).tab === tab);
    assert.deepEqual(groupSources(members), groupSources([...members].reverse()));
    const tree = groupSources(members);
    assert.equal(tree.reduce((total, node) => total + node.count, 0), members.length);
  }
});
