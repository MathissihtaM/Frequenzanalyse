import assert from "node:assert/strict";
import { test } from "node:test";

import { waitForPowerSourceRender } from "./power-map-readiness.ts";

class TestMap {
  sourcePresent = true;
  sourceLoaded = true;
  repaints = 0;
  removals = 0;
  listeners = new Set<() => void>();

  getSource(id: string) {
    assert.equal(id, "power");
    return this.sourcePresent ? {} : undefined;
  }

  isSourceLoaded(id: string) {
    assert.equal(id, "power");
    return this.sourceLoaded;
  }

  on(type: "render", listener: () => void) {
    assert.equal(type, "render");
    this.listeners.add(listener);
  }

  off(type: "render", listener: () => void) {
    assert.equal(type, "render");
    this.removals++;
    this.listeners.delete(listener);
  }

  triggerRepaint() {
    this.repaints++;
  }

  render() {
    for (const listener of [...this.listeners]) listener();
  }
}

test("waits for a rendered loaded primary source, without a global idle event", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let readyCalls = 0;
  const cleanup = waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  assert.equal(map.repaints, 1);
  assert.equal(readyCalls, 0, "source state alone does not mean it has rendered");
  map.render();
  assert.equal(readyCalls, 1);
  assert.equal(map.listeners.size, 0);
  t.mock.timers.tick(6_000);
  map.render();
  cleanup();
  assert.equal(readyCalls, 1);
  assert.equal(map.removals, 1);
});

test("missing and loading primary sources wait for a later render", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  map.sourcePresent = false;
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  map.render();
  assert.equal(readyCalls, 0);
  map.sourcePresent = true;
  map.sourceLoaded = false;
  map.render();
  assert.equal(readyCalls, 0);
  map.sourceLoaded = true;
  map.render();
  assert.equal(readyCalls, 1);
});

test("power errors block normal readiness but not the six-second fallback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => true,
    onReady: () => readyCalls++,
  });

  map.render();
  t.mock.timers.tick(5_999);
  assert.equal(readyCalls, 0);
  t.mock.timers.tick(1);
  assert.equal(readyCalls, 1);
  assert.equal(map.listeners.size, 0);
});

test("a recovered power error can settle on the next render", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let powerError = true;
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => powerError,
    onReady: () => readyCalls++,
  });

  map.render();
  assert.equal(readyCalls, 0);
  powerError = false;
  map.render();
  assert.equal(readyCalls, 1);
});

test("the configurable fallback does not require a source or render event", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  map.sourcePresent = false;
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
    fallbackMs: 25,
  });

  t.mock.timers.tick(24);
  assert.equal(readyCalls, 0);
  t.mock.timers.tick(1);
  assert.equal(readyCalls, 1);
  assert.equal(map.listeners.size, 0);
});

test("an obsolete generation cancels listeners and fallback on render", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let current = true;
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => current,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  current = false;
  map.render();
  t.mock.timers.tick(6_000);
  assert.equal(readyCalls, 0);
  assert.equal(map.listeners.size, 0);
  assert.equal(map.removals, 1);
});

test("an obsolete generation never settles through the fallback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let current = true;
  let readyCalls = 0;
  waitForPowerSourceRender(map, {
    isCurrent: () => current,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  current = false;
  t.mock.timers.tick(6_000);
  assert.equal(readyCalls, 0);
  assert.equal(map.listeners.size, 0);
});

test("generation validity is checked again immediately before readiness", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const map = new TestMap();
  let current = true;
  let readyCalls = 0;
  map.isSourceLoaded = () => {
    current = false;
    return true;
  };
  waitForPowerSourceRender(map, {
    isCurrent: () => current,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  map.render();
  t.mock.timers.tick(6_000);
  assert.equal(readyCalls, 0);
  assert.equal(map.listeners.size, 0);
});

test("explicit cleanup is idempotent and prevents all later readiness", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const clearTimer = t.mock.method(globalThis, "clearTimeout");
  const map = new TestMap();
  let readyCalls = 0;
  const cleanup = waitForPowerSourceRender(map, {
    isCurrent: () => true,
    hasPowerError: () => false,
    onReady: () => readyCalls++,
  });

  cleanup();
  cleanup();
  map.render();
  t.mock.timers.tick(6_000);
  assert.equal(readyCalls, 0);
  assert.equal(map.listeners.size, 0);
  assert.equal(map.removals, 1);
  assert.equal(clearTimer.mock.callCount(), 1);
});
