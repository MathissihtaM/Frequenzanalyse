import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const base = new URL("./", import.meta.url);
const dataDir = new URL("./public/lokal/", base);
const catalogs = ["zusatz-markt.json", "zusatz-region.json", "zusatz-messort.json", "zusatz-kontinentaleuropa.json", "zusatz-regelleistung.json", "zusatz-regelmarkt.json", "zusatz-plattformen.json", "zusatz-beispiele.json"];
const names = new Set([
  "freq", "abweichung", "spannung", "thd", "preis", "last", "solar", "offshore", "onshore",
  ...Array.from({ length: 51 }, (_, n) => `h${n}`),
]);

for (const catalog of catalogs) {
  for (const entry of JSON.parse(readFileSync(new URL(`./lib/${catalog}`, base), "utf8"))) {
    if (!entry.blobPath?.startsWith("lokal/")) throw new Error(`${catalog}: ungültiger Pfad für ${entry.id}`);
    names.add(entry.blobPath.slice("lokal/".length, -".json".length));
  }
}

let points = 0;
for (const name of names) {
  const document = JSON.parse(readFileSync(new URL(`${name}.json`, dataDir), "utf8"));
  if (!document.title || !document.unit || !document.data || typeof document.data !== "object") {
    throw new Error(`${name}.json: Zeitreihe oder Metadaten fehlen`);
  }
  const count = Object.keys(document.data).length;
  if (!count) throw new Error(`${name}.json: Zeitreihe ist leer`);
  points += count;
}
const files = readdirSync(dataDir).filter((name) => name.endsWith(".json"));
const extras = files.filter((name) => !names.has(name.slice(0, -5)));
if (extras.length) throw new Error(`Nicht katalogisierte Daten: ${extras.join(", ")}`);
const bytes = files.reduce((total, name) => total + readFileSync(join(fileURLToPath(dataDir), name)).length, 0);
console.log(`${files.length} lokale Datenreihen geprüft, ${points} Zeitstempelwerte, ${(bytes / 1048576).toFixed(1)} MiB.`);
console.log("Wind + PV / Last wird in der GUI aus Solar, Offshore, Onshore und Last berechnet.");
