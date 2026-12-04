import assert from "node:assert/strict";
import { test } from "node:test";

import { createPowerMapInstallGate } from "./power-map-install.ts";

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((complete, fail) => {
    resolve = () => complete();
    reject = fail;
  });
  return { promise, resolve, reject };
}

function installAfterHeader(
  gate: ReturnType<typeof createPowerMapInstallGate>,
  header: Promise<void>,
  label: string,
  installed: string[],
) {
  const attempt = gate.begin();
  if (!attempt) return null;
  const done = (async () => {
    try {
      await header;
      if (attempt.isCurrent()) installed.push(label);
    } finally {
      attempt.finish();
    }
  })();
  return { attempt, done };
}

test("initial style.load and restore cannot start duplicate pending installations", async () => {
  const gate = createPowerMapInstallGate();
  const header = deferred();
  const installed: string[] = [];
  const initial = installAfterHeader(gate, header.promise, "initial", installed);
  assert.ok(initial);
  assert.equal(installAfterHeader(gate, header.promise, "restore", installed), null);

  header.resolve();
  await initial.done;
  assert.deepEqual(installed, ["initial"]);
  assert.equal(initial.attempt.isCurrent(), true);
  const next = gate.begin();
  assert.ok(next, "completion releases the in-flight slot");
  next.finish();
});

test("style replacement rejects an old header response without releasing the new install", async () => {
  const gate = createPowerMapInstallGate();
  const oldHeader = deferred();
  const newHeader = deferred();
  const installed: string[] = [];
  const oldStyle = installAfterHeader(gate, oldHeader.promise, "old", installed);
  assert.ok(oldStyle);

  gate.invalidate();
  assert.equal(oldStyle.attempt.isCurrent(), false);
  const replacement = installAfterHeader(gate, newHeader.promise, "replacement", installed);
  assert.ok(replacement);
  assert.equal(replacement.attempt.isCurrent(), true);

  oldHeader.resolve();
  await oldStyle.done;
  assert.deepEqual(installed, []);
  assert.equal(gate.begin(), null, "old finish cannot release the replacement's slot");

  newHeader.resolve();
  await replacement.done;
  assert.deepEqual(installed, ["replacement"]);
  const next = gate.begin();
  assert.ok(next);
  next.finish();
});

test("unmount rejects pending completion and permanently blocks future installs", async () => {
  const gate = createPowerMapInstallGate();
  const header = deferred();
  const installed: string[] = [];
  const pending = installAfterHeader(gate, header.promise, "removed map", installed);
  assert.ok(pending);

  gate.dispose();
  gate.dispose();
  assert.equal(pending.attempt.isCurrent(), false);
  assert.equal(gate.begin(), null);
  header.resolve();
  await pending.done;
  assert.deepEqual(installed, []);
  gate.invalidate();
  assert.equal(gate.begin(), null, "invalidate cannot revive a disposed map");
});

test("a failed header request releases the slot for a retry", async () => {
  const gate = createPowerMapInstallGate();
  const header = deferred();
  const installed: string[] = [];
  const failed = installAfterHeader(gate, header.promise, "failed", installed);
  assert.ok(failed);

  header.reject(new Error("header unavailable"));
  await assert.rejects(failed.done, /header unavailable/);
  assert.deepEqual(installed, []);
  const retry = gate.begin();
  assert.ok(retry);
  assert.equal(retry.isCurrent(), true);
  retry.finish();
});

test("finish is idempotent and cannot release a later attempt in the same generation", () => {
  const gate = createPowerMapInstallGate();
  const first = gate.begin();
  assert.ok(first);
  first.finish();
  first.finish();
  const second = gate.begin();
  assert.ok(second);
  first.finish();
  assert.equal(gate.begin(), null);
  second.finish();
  const third = gate.begin();
  assert.ok(third);
  third.finish();
});

test("finished attempts retain generation validity until invalidation or disposal", () => {
  const gate = createPowerMapInstallGate();
  const first = gate.begin();
  assert.ok(first);
  first.finish();
  assert.equal(first.isCurrent(), true);
  gate.invalidate();
  assert.equal(first.isCurrent(), false);

  const replacement = gate.begin();
  assert.ok(replacement);
  replacement.finish();
  assert.equal(replacement.isCurrent(), true);
  gate.dispose();
  assert.equal(replacement.isCurrent(), false);
});
