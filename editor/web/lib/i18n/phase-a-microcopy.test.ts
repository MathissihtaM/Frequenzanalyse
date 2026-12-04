import assert from "node:assert/strict";
import test from "node:test";

import { getMessagesForLocale } from "./messages.generated.ts";

const messagesDe = getMessagesForLocale("de");
const messagesEn = getMessagesForLocale("en");

/** Phase A (A1–A12) — siehe docs/AUTH_SPEICHER_MICROCOPY_PHASE_A.md */
const PHASE_A_EXPECTED: Record<
  string,
  { de: string; en: string }
> = {
  "dashboard.customizeDashboard": {
    de: "Eigenes Dashboard einrichten",
    en: "Set up your own dashboard",
  },
  "dashboard.freeWithAccount": {
    de: "Mit kostenlosem Account Widgets anordnen, Favoriten und gespeicherte Auswertungen ablegen.",
    en: "With a free account, arrange widgets, save favourites and saved analyses.",
  },
  "dashboard.continueAsGuest": {
    de: "Ohne Account weiter live-Daten ansehen.",
    en: "Continue viewing live data without an account.",
  },
  "dashboard.signInTooltip": {
    de: "Kostenloser Account: Dashboard anpassen, Favoriten und Auswertungen speichern.",
    en: "Free account: customise dashboard, save favourites and analyses.",
  },
  "dashboard.modalSubtitle": {
    de: "Statistikseiten aus der Navigation oder eine gespeicherte Analytics-Auswertung. Bereits hinzugefügte Seiten sind ausgeblendet.",
    en: "Statistics pages from the navigation or a saved Analytics analysis. Pages already added are hidden.",
  },
  "favorites.signInToSave": {
    de: "Anmelden, um diese Seite als Favorit zu speichern",
    en: "Sign in to save this page as a favourite",
  },
  "explorer.signInToSaveTooltip": {
    de: "Anmelden, um diese Auswertung dauerhaft zu speichern",
    en: "Sign in to save this analysis permanently",
  },
  "explorer.evaluationNamePlaceholder": {
    de: "z. B. PV vs. Day-Ahead · 7 Tage",
    en: "e.g. PV vs. day-ahead · 7 days",
  },
  "explorer.evaluationNameHint": {
    de: "Wird in Mein Account und beim Hinzufügen zum Dashboard angezeigt.",
    en: "Shown in My Account and when adding to the dashboard.",
  },
  "explorer.nameRequired": {
    de: "Bitte einen Namen eingeben.",
    en: "Please enter a name.",
  },
  "explorer.saveFailed": {
    de: "Speichern fehlgeschlagen. Bitte erneut versuchen.",
    en: "Saving failed. Please try again.",
  },
  "explorer.sharedLinkInvalid": {
    de: "Dieser Link ist ungültig. Bitte die Person um einen neuen Link.",
    en: "This link is invalid. Please ask the sender for a new link.",
  },
};

function lookup(messages: Record<string, unknown>, dottedKey: string): unknown {
  const [ns, ...rest] = dottedKey.split(".");
  let cur: unknown = messages[ns!];
  for (const part of rest) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

for (const [key, expected] of Object.entries(PHASE_A_EXPECTED)) {
  test(`Phase A DE: ${key}`, () => {
    const value = lookup(messagesDe as Record<string, unknown>, key);
    assert.equal(typeof value, "string", `missing DE key ${key}`);
    assert.equal(value, expected.de);
  });

  test(`Phase A EN: ${key}`, () => {
    const value = lookup(messagesEn as Record<string, unknown>, key);
    assert.equal(typeof value, "string", `missing EN key ${key}`);
    assert.equal(value, expected.en);
  });
}

test("Phase A: sharedLinkInvalid does not claim expiry (DE)", () => {
  const value = lookup(messagesDe as Record<string, unknown>, "explorer.sharedLinkInvalid") as string;
  assert.match(value.toLowerCase(), /ungültig/);
  assert.doesNotMatch(value.toLowerCase(), /abgelaufen/);
});

test("Phase A: sharedLinkInvalid does not claim expiry (EN)", () => {
  const value = lookup(messagesEn as Record<string, unknown>, "explorer.sharedLinkInvalid") as string;
  assert.match(value.toLowerCase(), /invalid/);
  assert.doesNotMatch(value.toLowerCase(), /expired/);
});
