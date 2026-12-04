import assert from "node:assert/strict";
import test from "node:test";

import { defaultLayout, moveItem, parseLayout, resolveLayout } from "./dashboard-layout";

test("default layout puts overview cards first, widgets at half width", () => {
  const l = defaultLayout(["a"]);
  assert.equal(l[0]!.ref, "ov:price");
  assert.equal(l[2]!.ref, "ov:ramps");
  assert.ok(!l.some(item => item.ref === "ov:loadTrade"));
  const withBalance = [...l, { ref: "ov:loadTrade", w: 6 as const }];
  assert.deepEqual(resolveLayout(parseLayout(withBalance), ["a"]), withBalance);
  assert.deepEqual(l[l.length - 1], { ref: "w:a", w: 6 });
});

test("parse drops junk, duplicates and unknown cards; bad widths fall back", () => {
  assert.equal(parseLayout("x"), undefined);
  assert.deepEqual(parseLayout([{ ref: "ov:price", w: 4 }, { ref: "ov:price", w: 6 }, { ref: "ov:nope", w: 4 }, { ref: "w:z", w: 5 }, null]), [
    { ref: "ov:price", w: 4 },
    { ref: "w:z", w: 6 },
  ]);
});

test("resolve removes deleted widgets and appends new ones", () => {
  const stored = [{ ref: "w:gone", w: 4 as const }, { ref: "ov:mix", w: 12 as const }, { ref: "w:keep", w: 8 as const }];
  assert.deepEqual(resolveLayout(stored, ["keep", "new"]), [
    { ref: "ov:mix", w: 12 },
    { ref: "w:keep", w: 8 },
    { ref: "w:new", w: 6 },
  ]);
});

test("moveItem reorders and ignores out-of-range moves", () => {
  assert.deepEqual(moveItem([1, 2, 3], 0, 2), [2, 3, 1]);
  assert.deepEqual(moveItem([1, 2, 3], 0, 5), [1, 2, 3]);
});
