/** Portable startup checks and per-user diagnostics, before loading the server. */
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { format } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const logFile = process.env.ANALYTICS_START_LOG || join(tmpdir(), "Frequenzanalyse-start.log");
let logging = true;
const original = { log: console.log.bind(console), warn: console.warn.bind(console), error: console.error.bind(console) };

function record(message) {
  if (!logging) return;
  try { appendFileSync(logFile, `${new Date().toISOString()} [${process.pid}] ${message}\n`, "utf8"); }
  catch { logging = false; original.warn("Das Startprotokoll konnte nicht geschrieben werden:", logFile); }
}
for (const level of ["log", "warn", "error"]) {
  console[level] = (...args) => { original[level](...args); record(format(...args)); };
}
process.on("uncaughtExceptionMonitor", error => record(error.stack || String(error)));
process.on("exit", code => record(`Node beendet mit Code ${code}`));
record(`Projekt: ${root}`);
record(`Node: ${process.version}; Architektur: ${process.arch}; Laufzeit: ${process.execPath}`);
console.log(`Startprotokoll: ${logFile}`);

try {
  const required = [
    ["editor/web/local-server.mjs", "Anwendungsdateien fehlen."],
    ["editor/web/lib/retired-operators.mjs", "Die Anwendung wurde unvollstaendig kopiert."],
    ["editor/web/out/analytics/index.html", "Die fertige Benutzeroberflaeche fehlt."],
  ];
  for (const [path, message] of required) {
    if (!existsSync(join(root, path))) throw new Error(`${message} Fehlt: ${path}. Bitte den vollstaendigen Projektordner verwenden.`);
  }
  const { server } = await import(pathToFileURL(join(root, "editor/web/local-server.mjs")).href);
  if (!server || typeof server.on !== "function") throw new Error("Die Serverdatei ist unvollstaendig oder veraltet. Bitte den Projektordner vollstaendig aktualisieren.");
  let listening = server.listening;
  server.on("listening", () => { listening = true; });
  // An incomplete server module must not look like a successful startup.
  process.once("beforeExit", () => {
    if (!listening && !process.exitCode) {
      console.error("Der Server wurde beendet, ohne eine lokale Adresse zu oeffnen.");
      process.exitCode = 1;
    }
  });
} catch (error) {
  console.error("Analytics konnte nicht gestartet werden:", error.stack || String(error));
  process.exitCode = 1;
}
