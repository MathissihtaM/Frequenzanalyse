import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import manifest from "./messages/split-manifest.generated.json";
// Plain ESM helper shared with scripts/add-i18n-namespace-imports.mjs.
import { scanNamespaceUsage } from "../../scripts/i18n-namespace-usage.mjs";

type Usage = { file: string; needed: string[]; imported: string[] };

test("modules using split message namespaces import their registration", () => {
  const usage = scanNamespaceUsage(path.join(__dirname, "../.."), manifest) as Usage[];
  assert.ok(usage.length > 50, "scanner found the translated modules");
  const missing = usage
    .map(({ file, needed, imported }) => ({ file, missing: needed.filter((ns) => !imported.includes(ns)) }))
    .filter(({ missing }) => missing.length)
    .map(({ file, missing }) => `${file}: ${missing.join(", ")}`);
  assert.deepEqual(missing, [], "run: node scripts/add-i18n-namespace-imports.mjs");
});
