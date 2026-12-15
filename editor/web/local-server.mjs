import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { migrateSavedEvaluation } from "./lib/retired-operators.mjs";

const root = resolve(fileURLToPath(new URL("./out/", import.meta.url)));
const evaluationsFile = fileURLToPath(new URL("./saved-evaluations.json", import.meta.url));
const port = Number(process.env.ANALYTICS_PORT || 8766);
const portExplicit = Boolean(process.env.ANALYTICS_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("ANALYTICS_PORT muss zwischen 1 und 65535 liegen");
let activePort = port;
const mime = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

function sendJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(value));
}

function readEvaluations() {
  const items = JSON.parse(readFileSync(evaluationsFile, "utf8"));
  if (!Array.isArray(items)) throw new Error("saved-evaluations.json muss eine Liste enthalten");
  const clean = items.map(migrateSavedEvaluation);
  if (JSON.stringify(clean) !== JSON.stringify(items)) writeFileSync(evaluationsFile, JSON.stringify(clean, null, 2) + "\n", "utf8");
  return clean;
}

export const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/api/local-evaluations") {
    if (request.method === "GET") {
      try { sendJson(response, 200, readEvaluations()); }
      catch { sendJson(response, 500, { error: "Auswertungen konnten nicht gelesen werden" }); }
      return;
    }
    if (request.method !== "POST" || request.headers["content-type"] !== "application/json") {
      sendJson(response, 405, { error: "Nur POST mit JSON erlaubt" });
      return;
    }
    const origin = request.headers.origin;
    if (origin && origin !== `http://127.0.0.1:${activePort}` && origin !== `http://localhost:${activePort}`) {
      sendJson(response, 403, { error: "Ungültiger Ursprung" });
      return;
    }
    try {
      let raw = "";
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 2_000_000) throw new Error("Anfrage zu groß");
      }
      const { action, item, id } = JSON.parse(raw);
      const items = readEvaluations();
      if (action === "save" && item && /^local-[\w-]+$/.test(item.id)
          && typeof item.name === "string" && item.name.length <= 200
          && typeof item.config === "object" && item.config !== null) {
        const index = items.findIndex((entry) => entry.id === item.id);
        if (index >= 0) items[index] = migrateSavedEvaluation(item);
        else items.push(migrateSavedEvaluation(item));
      } else if (action === "delete" && typeof id === "string" && /^local-[\w-]+$/.test(id)) {
        const index = items.findIndex((entry) => entry.id === id);
        if (index >= 0) items.splice(index, 1);
      } else {
        sendJson(response, 400, { error: "Ungültige Auswertung" });
        return;
      }
      writeFileSync(evaluationsFile, JSON.stringify(items, null, 2) + "\n", "utf8");
      sendJson(response, 200, { ok: true });
    } catch (error) {
      sendJson(response, 500, { error: String(error) });
    }
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const path = resolve(root, `.${decodedPath}`);
  if (path !== root && !path.startsWith(root + sep)) {
    response.writeHead(403).end();
    return;
  }
  let file = path;
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    const size = statSync(file).size;
    const extension = file.slice(file.lastIndexOf("."));
    response.writeHead(200, {
      "Content-Type": mime[extension] ?? "application/octet-stream",
      "Content-Length": size,
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Nicht gefunden");
  }
});

let usedFallbackPort = false;
server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && !portExplicit && !usedFallbackPort) {
    usedFallbackPort = true;
    console.warn(`Port ${port} ist belegt. Suche einen freien lokalen Port ...`);
    server.listen(0, "127.0.0.1");
    return;
  }
  console.error(error.code === "EADDRINUSE"
    ? `Port ${port} ist belegt. ANALYTICS_PORT anders setzen oder den anderen Server beenden.`
    : error);
  process.exitCode = 1;
});
server.on("listening", () => {
  const address = server.address();
  if (!address || typeof address === "string") return;
  activePort = address.port;
  const url = `http://127.0.0.1:${address.port}/analytics/`;
  console.log(`Analytics läuft unter ${url}`);
  console.log("Mit Strg+C beenden.");
  if (process.platform === "win32" && process.env.ANALYTICS_NO_BROWSER !== "1") {
    const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      stdio: "ignore", windowsHide: true,
    });
    browser.on("error", () => console.warn(`Browser konnte nicht automatisch geöffnet werden. Adresse: ${url}`));
    browser.on("exit", code => {
      if (code) console.warn(`Browser konnte nicht automatisch geöffnet werden. Adresse: ${url}`);
    });
    browser.unref();
  }
});
server.listen(port, "127.0.0.1");
