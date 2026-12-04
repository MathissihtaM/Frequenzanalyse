import assert from "node:assert/strict";
import test from "node:test";

import {
  favoriteStatParams,
  shouldTrackGuestSaveIntent,
} from "./favorite-analytics-params.ts";

test("U-PARAM-01: stat_section from third path segment", () => {
  assert.deepEqual(favoriteStatParams("/statistics/generation/solar"), {
    stat_path: "/statistics/generation/solar",
    stat_section: "generation",
  });
});

test("U-PARAM-02: root statistics href has no stat_section", () => {
  const params = favoriteStatParams("/statistics");
  assert.equal(params.stat_path, "/statistics");
  assert.equal(params.stat_section, undefined);
});

test("U-PARAM-03: feed-in section uses raw path segment", () => {
  assert.equal(favoriteStatParams("/statistics/feed-in/netz").stat_section, "feed-in");
});

test("C-INT-02: burst click tracks intent only once per modal cycle", () => {
  let intentSent = false;
  const tracked: boolean[] = [];

  const click = () => {
    const track = shouldTrackGuestSaveIntent(intentSent);
    tracked.push(track);
    if (track) intentSent = true;
  };

  click();
  click();

  assert.deepEqual(tracked, [true, false]);
});

test("C-INT-04: new modal cycle tracks intent again after close reset", () => {
  let intentSent = false;
  const tracked: boolean[] = [];

  const click = () => {
    const track = shouldTrackGuestSaveIntent(intentSent);
    tracked.push(track);
    if (track) intentSent = true;
  };

  click();
  intentSent = false;
  click();

  assert.deepEqual(tracked, [true, true]);
});

test("C-INT-06: logged-in path never uses guest intent guard", () => {
  assert.equal(shouldTrackGuestSaveIntent(false), true);
  assert.equal(shouldTrackGuestSaveIntent(true), false);
});
