import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("./out/", import.meta.url)));
const port = Number(process.env.ANALYTICS_PORT || 8766);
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

createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const path = resolve(root, `.${pathname}`);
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
}).listen(port, "127.0.0.1", () => {
  console.log(`Analytics läuft unter http://127.0.0.1:${port}/analytics/`);
  console.log("Mit Strg+C beenden.");
}).on("error", (error) => {
  console.error(error.code === "EADDRINUSE"
    ? `Port ${port} ist bereits belegt. Läuft Analytics schon in einem anderen Fenster?`
    : error);
  process.exitCode = 1;
});
