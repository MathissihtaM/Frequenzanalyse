import assert from "node:assert/strict";
import test from "node:test";

import deMastr from "./locales/de/mastr.json";
import enExplorer from "./locales/en/explorer.json";
import enMap from "./locales/en/map.json";
import enMastr from "./locales/en/mastr.json";
import frExplorer from "./locales/fr/explorer.json";
import frFigures from "./locales/fr/figures.json";
import frMap from "./locales/fr/map.json";
import frMastr from "./locales/fr/mastr.json";
import {
  computeWithMessages,
  getMessagesForLocale,
  loadMessagesForLocale,
  messagesByLocale,
  preloadMessages,
  setActiveMessagesLocale,
  subscribeMessages,
  type TranslationKey,
} from "./messages.generated";
import { translate } from "./translate";

type Catalogue = Record<string, string>;
const differing = (en: Catalogue, fr: Catalogue, skip: string[] = []) =>
  Object.keys(en).find((leaf) => !skip.includes(leaf) && en[leaf] !== fr[leaf])!;
const mapLeaf = differing(enMap, frMap, ["railFlows"]);
const mastrLeaf = differing(enMastr, frMastr);
const explorerLeaf = differing(enExplorer, frExplorer);
const mapKey = `map.${mapLeaf}` as TranslationKey;
const mastrKey = `mastr.${mastrLeaf}` as TranslationKey;
const explorerKey = `explorer.${explorerLeaf}` as TranslationKey;
const nextPart = () => new Promise<void>((resolve) => { const stop = subscribeMessages(() => { stop(); resolve(); }); });

async function asBrowser(run: () => Promise<void>) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  try {
    await run();
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("browser starts with English core and loads other languages per part, on use", async () => {
  await asBrowser(async () => {
    assert.deepEqual(Object.keys(messagesByLocale), ["en"]);
    assert.equal(messagesByLocale.en.mastr, undefined);
    assert.notEqual(translate("common.loading", "en"), "common.loading");
    // Navigation titles stay in the shared core; page copy waits for its module.
    assert.ok(Object.keys(messagesByLocale.en.statisticsPages).every((leaf) => leaf.endsWith(".title")));
    assert.equal(translate(mapKey, "en"), mapKey);
    assert.equal(getMessagesForLocale("__proto__"), getMessagesForLocale("de"));
    assert.deepEqual(Object.keys(getMessagesForLocale("de")), []);

    await import("./ns/map");
    assert.equal(translate(mapKey, "en"), enMap[mapLeaf as keyof typeof enMap]);

    // Selecting a language loads its core and every part registered so far.
    const french = await loadMessagesForLocale("fr");
    assert.equal(await loadMessagesForLocale("fr"), french);
    assert.equal(getMessagesForLocale("fr"), french);
    assert.equal(translate(mapKey, "fr"), frMap[mapLeaf as keyof typeof frMap]);
    assert.notEqual(translate("common.loading", "fr"), translate("common.loading", "en"));
    assert.equal(french.mastr, undefined);

    // A module that is only evaluated (e.g. a prefetched route) downloads nothing more.
    setActiveMessagesLocale("fr");
    await import("./ns/mastr");
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(messagesByLocale.fr?.mastr, undefined);

    // First use in the shown language loads the part; English stands in, never the raw key.
    const mastrLoaded = nextPart();
    assert.equal(translate(mastrKey, "fr"), enMastr[mastrLeaf as keyof typeof enMastr]);
    await mastrLoaded;
    assert.equal(translate(mastrKey, "fr"), frMastr[mastrLeaf as keyof typeof frMastr]);

    // Pressing a link loads every registered part before the next route renders.
    await import("./ns/figures");
    const figuresLoaded = nextPart();
    preloadMessages();
    await figuresLoaded;
    assert.deepEqual(messagesByLocale.fr?.figures, frFigures);

    // Off-render computations (metadata, JSON-LD) wait for what they read.
    await import("./ns/explorer");
    assert.equal(await computeWithMessages("fr", () => translate(explorerKey, "fr")), frExplorer[explorerLeaf as keyof typeof frExplorer]);
    setActiveMessagesLocale("en");
  });
});

test("server and build callers resolve complete catalogues synchronously", () => {
  assert.equal(translate(mastrKey, "de"), deMastr[mastrLeaf as keyof typeof deMastr]);
  assert.ok(Object.keys(getMessagesForLocale("de").statisticsPages).some((leaf) => leaf.endsWith(".description")));
  assert.equal(translate(mastrKey, "en"), enMastr[mastrLeaf as keyof typeof enMastr]);
});
