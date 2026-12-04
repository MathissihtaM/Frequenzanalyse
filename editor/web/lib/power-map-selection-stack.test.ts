import assert from "node:assert/strict";
import { test } from "node:test";

import {
  closeSelectionDetails,
  initialSelectionDetails,
  removeCanonicalSelection,
  replaceSelectionDetails,
  revealSelectionDetails,
  uniqueCanonicalSelections,
} from "./power-map-selection-stack.ts";

type Selection = { id: string | null; name: string; technology: string; location: [number, number]; layer: string };
const id = (selection: Selection) => selection.id;
const solar: Selection = { id: "g_solar", name: "ALDI Logistik", technology: "solar", location: [7.23312, 50.77741], layer: "gen_small" };
const storage: Selection = { ...solar, id: "g_storage", technology: "storage" };

test("one canonical entity in several layers or tile fragments creates only one detail card", () => {
  const result = uniqueCanonicalSelections([solar, { ...solar, layer: "plants" }, { ...solar }, storage], id);
  assert.deepEqual(result, [solar, storage]);
  assert.equal(result[0], solar, "keep rendered order and the first feature's data");
});

test("colocated generators remain distinct even when name, coordinates and technology match", () => {
  const otherUnit = { ...solar, id: "g_another_solar" };
  assert.deepEqual(uniqueCanonicalSelections([solar, otherUnit, storage], id), [solar, otherUnit, storage]);
});

test("closing one card preserves all others and promotes the next card when needed", () => {
  const third = { ...solar, id: "g_third" };
  const stack = [solar, storage, third];
  assert.deepEqual(removeCanonicalSelection(stack, "g_storage", id), [solar, third]);
  const next = removeCanonicalSelection(stack, "g_solar", id);
  assert.equal(next[0], storage);
  assert.deepEqual(removeCanonicalSelection(next, "g_storage", id), [third]);
  assert.deepEqual(removeCanonicalSelection([third], "g_third", id), []);
  assert.deepEqual(stack, [solar, storage, third], "closing does not mutate the old selection");
});

test("canonical stack excludes anonymous legacy features without collapsing named canonical entities", () => {
  assert.deepEqual(uniqueCanonicalSelections([{ ...solar, id: null }, solar, storage], id), [solar, storage]);
});

test("a crowded click exposes only five initial details while retaining every candidate", () => {
  const candidates = Array.from({ length: 10_000 }, (_, index) => ({ ...solar, id: `g_${index}` }));
  const state = replaceSelectionDetails(initialSelectionDetails<Selection>(), candidates, id);
  const mounted = state.selections.slice(0, state.visibleCount);
  assert.equal(mounted.length, 5);
  assert.deepEqual(mounted.map(id), ["g_0", "g_1", "g_2", "g_3", "g_4"]);
  assert.equal(state.selections.length, 10_000, "hidden candidates remain available for explicit expansion");
  assert.equal(candidates.length, 10_000);
});

test("each expansion reveals five more details and stops at the final partial page", () => {
  const candidates = Array.from({ length: 12 }, (_, index) => ({ ...solar, id: `g_${index}` }));
  const first = replaceSelectionDetails(initialSelectionDetails<Selection>(), candidates, id);
  const second = revealSelectionDetails(first);
  const last = revealSelectionDetails(second);
  assert.equal(first.visibleCount, 5);
  assert.equal(second.visibleCount, 10);
  assert.equal(last.visibleCount, 12);
  assert.equal(revealSelectionDetails(last), last, "no redundant state update at the end");
  assert.equal(second.selections, first.selections);
});

test("same canonical candidates keep opened pages across fresh objects and draw-order changes", () => {
  const candidates = Array.from({ length: 12 }, (_, index) => ({ ...solar, id: `g_${index}` }));
  const opened = revealSelectionDetails(replaceSelectionDetails(initialSelectionDetails<Selection>(), candidates, id));
  const refreshed = replaceSelectionDetails(opened, candidates.map((value) => ({ ...value, name: "updated" })).reverse(), id);
  assert.equal(refreshed.visibleCount, 10);
  assert.equal(refreshed.selections[0].id, "g_11", "use current rendered order without reloading all details");
  assert.equal(opened.selections[0].name, solar.name);
});

test("a genuinely changed selection resets before rendering even if its first candidates match", () => {
  const candidates = Array.from({ length: 12 }, (_, index) => ({ ...solar, id: `g_${index}` }));
  const opened = revealSelectionDetails(replaceSelectionDetails(initialSelectionDetails<Selection>(), candidates, id));
  const changed = replaceSelectionDetails(opened, [...candidates.slice(0, -1), { ...solar, id: "g_new" }], id);
  assert.equal(changed.visibleCount, 5);
  assert.equal(replaceSelectionDetails(changed, [], id).selections.length, 0);
  assert.equal(opened.visibleCount, 10, "replace does not mutate the old page");
});

test("closing a visible detail fills its place without collapsing explicitly opened pages", () => {
  const candidates = Array.from({ length: 12 }, (_, index) => ({ ...solar, id: `g_${index}` }));
  const opened = revealSelectionDetails(replaceSelectionDetails(initialSelectionDetails<Selection>(), candidates, id));
  const closed = closeSelectionDetails(opened, "g_0", id);
  assert.equal(closed.visibleCount, 10);
  assert.equal(closed.selections.length, 11);
  assert.equal(closed.selections.slice(0, closed.visibleCount).at(-1)?.id, "g_10");
  assert.equal(closeSelectionDetails(closed, "g_missing", id), closed);
  assert.equal(opened.selections.length, 12);
});
