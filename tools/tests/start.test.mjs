import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const windows = process.platform === "win32";
const base = join(root, ".comparison-cache", "start-tests");
mkdirSync(base, { recursive: true });

function fixture(t, { gui = true, runtime = true, folderName = "Projekt mit Leerzeichen " } = {}) {
  const project = mkdtempSync(join(base, folderName));
  assert.ok(resolve(project).startsWith(resolve(base) + sep));
  const copy = path => {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    copyFileSync(join(root, path), join(project, path));
  };
  for (const path of ["Analytics-starten.cmd", "runtime/start.cmd", "runtime/node-finden.cmd", "runtime/start.mjs"]) copy(path);
  if (runtime) {
    const node = join(project, "runtime/node-v-test-win-x64/node.exe");
    mkdirSync(dirname(node), { recursive: true });
    copyFileSync(process.execPath, node);
  }
  copy("editor/web/local-server.mjs");
  copy("editor/web/lib/retired-operators.mjs");
  const server = join(project, "editor/web/local-server.mjs");
  writeFileSync(server, `console.log("TEST_SERVER_PID=" + process.pid);\n` + readFileSync(server, "utf8"));
  writeFileSync(join(project, "editor/web/saved-evaluations.json"), "[]");
  if (gui) {
    mkdirSync(join(project, "editor/web/out/analytics"), { recursive: true });
    writeFileSync(join(project, "editor/web/out/analytics/index.html"), "Test Analytics");
  }
  t.after(() => rmSync(project, { recursive: true, force: true }));
  return project;
}

function launch(t, project, port, { emptyPath = false, delayedExpansion = false, fromProject = false, errorLevelShadow = false, extensionsOff = false } = {}) {
  const launcher = fromProject ? "Analytics-starten.cmd" : join(project, "Analytics-starten.cmd");
  const child = spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", ...(delayedExpansion ? ["/v:on"] : []), ...(extensionsOff ? ["/e:off"] : []), "/c", `""${launcher}""`], {
    cwd: fromProject ? project : base, windowsHide: true, windowsVerbatimArguments: true,
    env: { ...process.env, ...(emptyPath ? { PATH: "" } : {}), ...(errorLevelShadow ? { ERRORLEVEL: "0" } : {}), PROCESSOR_ARCHITECTURE: "AMD64", PROCESSOR_ARCHITEW6432: "", ANALYTICS_NO_BROWSER: "1", ANALYTICS_PORT: String(port), ANALYTICS_START_LOG: join(project, "start-diagnose.log") },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";
  const capture = data => { output += data.toString(); };
  child.stdout.on("data", capture); child.stderr.on("data", capture);
  const ended = once(child, "close");
  // An error's PAUSE can consume this input; normal startup stays foreground.
  child.stdin.end("\r\n");
  child.stdin.on("error", () => {});
  t.after(async () => {
    const pid = Number(output.match(/TEST_SERVER_PID=(\d+)/)?.[1]);
    if (pid) { try { process.kill(pid); } catch {} }
    if (child.exitCode === null) child.kill();
    await ended;
  });
  return { child, ended, output: () => output };
}

async function reserve() {
  const server = createServer();
  const listening = once(server, "listening");
  server.listen(0, "127.0.0.1");
  await listening;
  return server;
}
const close = server => new Promise((ok, reject) => server.close(error => error ? reject(error) : ok()));
async function waitReady(run) {
  await new Promise((ok, reject) => {
    const check = () => { if (run.output().includes("Analytics läuft unter")) ok(); };
    run.child.stdout.on("data", check);
    run.child.once("close", () => reject(new Error(run.output())));
    check();
  });
}

test("Windows launcher works with spaces, a foreign cwd and no system Node; test port is released", { skip: !windows, timeout: 20000 }, async t => {
  const project = fixture(t);
  const reserved = await reserve(); const port = reserved.address().port; await close(reserved);
  const run = launch(t, project, port, { emptyPath: true });
  await waitReady(run);
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/analytics/`)).text(), "Test Analytics");
  const pid = Number(run.output().match(/TEST_SERVER_PID=(\d+)/)[1]);
  process.kill(pid, "SIGINT");
  await run.ended;
  const rebound = createServer(); const listening = once(rebound, "listening"); rebound.listen(port, "127.0.0.1"); await listening; await close(rebound);
});

test("missing GUI gives a user-facing error without invoking npm", { skip: !windows, timeout: 20000 }, async t => {
  const run = launch(t, fixture(t, { gui: false }), 8766, { emptyPath: true });
  const [code] = await run.ended;
  assert.equal(code, 1); assert.match(run.output(), /Benutzeroberflaeche fehlt/);
  assert.doesNotMatch(run.output(), /TEST_SERVER_PID|Installiere|npm ci/);
});

test("missing runtime explains how to restore the complete application", { skip: !windows, timeout: 20000 }, async t => {
  const run = launch(t, fixture(t, { runtime: false }), 8766, { emptyPath: true });
  const [code] = await run.ended;
  assert.equal(code, 1); assert.match(run.output(), /Laufzeit fehlt/);
  assert.doesNotMatch(run.output(), /TEST_SERVER_PID/);
});

test("explicit occupied port reports a conflict and leaves the existing listener alone", { skip: !windows, timeout: 20000 }, async t => {
  const occupied = await reserve(); t.after(() => close(occupied));
  const run = launch(t, fixture(t), occupied.address().port);
  const [code] = await run.ended;
  assert.equal(code, 1); assert.match(run.output(), /ist belegt/);
  assert.doesNotMatch(run.output(), /Analytics läuft unter/); assert.ok(occupied.listening);
});

for (const [folderName, delayedExpansion, fromProject = true] of [["Kopie & Auswertung (Test) ", false], ["100% Auswertung %ANALYTICS_PATH_TEST_UNSET% ", false], ["Auswertung ! Test ", true], ["Änderung für München ", false], ["100% Kopie & Auswertung (Test) ", false, false]]) {
  test(`copied launcher: ${folderName} (delayed expansion ${delayedExpansion})`, { skip: !windows, timeout: 20000 }, async t => {
    const project = fixture(t, { folderName });
    const reserved = await reserve(); const port = reserved.address().port; await close(reserved);
    const run = launch(t, project, port, { emptyPath: true, fromProject, delayedExpansion });
    await waitReady(run);
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/analytics/`)).text(), "Test Analytics");
    process.kill(Number(run.output().match(/TEST_SERVER_PID=(\d+)/)[1]), "SIGINT");
    await run.ended;
  });
}

test("startup failures are not hidden by an inherited ERRORLEVEL environment variable", { skip: !windows, timeout: 20000 }, async t => {
  const project = fixture(t, { gui: false });
  const run = launch(t, project, 8766, { errorLevelShadow: true });
  const [code] = await run.ended;
  assert.equal(code, 1);
  assert.match(run.output(), /Startprotokoll:/);
  const log = readFileSync(join(project, "start-diagnose.log"), "utf8");
  assert.match(log, /Benutzeroberflaeche fehlt/);
  assert.match(log, /Ende mit Code 1/);
});

test("an incomplete server cannot silently exit as a successful startup", { skip: !windows, timeout: 20000 }, async t => {
  const project = fixture(t);
  writeFileSync(join(project, "editor/web/local-server.mjs"), "// incomplete copied file\n");
  const run = launch(t, project, 8766);
  const [code] = await run.ended;
  assert.equal(code, 1); assert.match(run.output(), /unvollstaendig oder veraltet/);
  assert.match(readFileSync(join(project, "start-diagnose.log"), "utf8"), /unvollstaendig oder veraltet/);
});

test("launcher enables the CMD extensions it requires without changing global settings", { skip: !windows, timeout: 20000 }, async t => {
  const project = fixture(t);
  const reserved = await reserve(); const port = reserved.address().port; await close(reserved);
  const run = launch(t, project, port, { extensionsOff: true, fromProject: true, emptyPath: true });
  await waitReady(run);
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/analytics/`)).text(), "Test Analytics");
  process.kill(Number(run.output().match(/TEST_SERVER_PID=(\d+)/)[1]), "SIGINT");
  await run.ended;
});
